import { Component, computed, effect, inject, linkedSignal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CardNameService } from '../../core/cards/card-name.service';
import { CurrentDeckService } from '../../core/deck/current-deck.service';
import { SavedDecksStore } from '../../core/saved-decks/saved-decks.store';
import { StorageService } from '../../core/storage/storage.service';
import {
  CalcCondition,
  CalcGroup,
  CalcState,
  DEFAULT_DECK_SIZE,
  MAX_DECK,
  MAX_DRAWN,
  MAX_GROUPS,
  calcStorageKey,
  defaultState,
  evaluate,
  newId,
  readCalcState,
} from '../../shared/calc/calc-state';
import { CondOp } from '../../shared/calc/hypergeometric';
import { countCards } from '../../shared/deck/deck-count';
import { toDeck } from '../../shared/deck/saved-deck.mapper';
import { CURRENT_DECK, DeckPicker } from '../common/deck-picker/deck-picker';
import { HitChart } from './components/hit-chart/hit-chart';
import { PageHeaderDirective } from '../../shared/ui/page-header/page-header.directive';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { LanguageService } from '../../core/i18n/language.service';


/**
 * Hypergeometric calculator: chance that an opening hand holds certain cards.
 * Groups (e.g. starters) are picked from the Main Deck or typed in; conditions are joined with AND inside a block,
 * blocks with OR. Groups and conditions are remembered per deck through StorageService.
 */
@Component({
  selector: 'app-calculator',
  imports: [TranslatePipe, PageHeaderDirective, MatButtonModule, MatIconModule, DeckPicker, HitChart],
  templateUrl: './calculator.page.html',
  styleUrl: './calculator.page.css',
})
export class CalculatorPage {
  protected readonly i18n = inject(LanguageService);
  private readonly cards = inject(CardNameService);
  private readonly current = inject(CurrentDeckService);
  private readonly saved = inject(SavedDecksStore);
  private readonly storage = inject(StorageService);

  protected readonly maxDrawn = MAX_DRAWN;
  protected readonly maxDeck = MAX_DECK;
  protected readonly maxGroups = MAX_GROUPS;
  protected readonly ops: { value: CondOp; label: string }[] = [
    { value: 'min', label: 'mindestens' },
    { value: 'max', label: 'höchstens' },
    { value: 'exact', label: 'genau' },
  ];

  protected readonly currentName = computed(() => this.current.deck()?.name.replace(/\.ydk$/i, '') ?? null);
  protected readonly deckSource = linkedSignal<string | null>(() => (this.current.deck() ? CURRENT_DECK : null));
  protected readonly deck = computed(() => {
    const s = this.deckSource();
    if (s === CURRENT_DECK) return this.current.deck();
    const d = s ? this.saved.get(s) : undefined;
    return d ? toDeck(d) : null;
  });
  protected readonly title = computed(() => this.deck()?.name.replace(/\.ydk$/i, '') ?? '');
  private readonly main = computed(() => this.deck()?.main ?? [], {
    equal: (a, b) => a.length === b.length && a.every((x, i) => x === b[i]),
  });

  /** Distinct Main Deck cards (alternate artworks merged by name); the id is what groups store. */
  protected readonly deckCards = computed(() =>
    countCards(this.main(), this.cards.nameOf).map((c) => ({ ...c, label: c.name ?? this.i18n.t('Unbekannt ({id})', { id: c.id }) })),
  );
  /** Main Deck with every passcode replaced by its entry's id, so group membership compares by name. */
  private readonly mainKeys = computed(() => {
    const byName = new Map(this.deckCards().map((c) => [c.name ?? 'id:' + c.id, c.id]));
    return this.main().map((id) => byName.get(this.cards.nameOf(id) || 'id:' + id) ?? id);
  });

  private readonly storageKey = computed(() => {
    const s = this.deckSource();
    const d = this.deck();
    if (!d) return calcStorageKey(null);
    return s === CURRENT_DECK ? calcStorageKey(d, this.current.savedId()) : calcStorageKey(d, s);
  });
  protected readonly state = linkedSignal<CalcState>(() => readCalcState(this.storage.read(this.storageKey())) ?? defaultState());
  protected readonly result = computed(() => evaluate(this.state(), this.mainKeys()));
  protected readonly placeholderDeckSize = computed(() => this.main().length || DEFAULT_DECK_SIZE);

  /** Group names for the condition selects; unnamed groups get a number. */
  protected readonly groupLabels = computed(() => this.state().groups.map((g, i) => g.name.trim() || this.i18n.t('Gruppe {n}', { n: i + 1 })));

  constructor() {
    void this.saved.load();
    effect(() => {
      const ids = this.main();
      if (ids.length) untracked(() => void this.cards.lookup(ids));
    });
  }

  protected pct(p: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(p);
  }

  private change(fn: (s: CalcState) => void): void {
    const next = structuredClone(this.state());
    fn(next);
    this.state.set(next);
    this.storage.write(this.storageKey(), next);
  }

  private static int(v: string, min: number, max: number): number | null {
    const n = Math.round(Number(v));
    return v.trim() === '' || !Number.isFinite(n) ? null : Math.min(max, Math.max(min, n));
  }

  protected setDrawn(v: string | number): void {
    const n = CalculatorPage.int(String(v), 1, MAX_DRAWN);
    if (n !== null) this.change((s) => (s.drawn = n));
  }

  protected setDeckSize(v: string): void {
    this.change((s) => (s.deckSize = CalculatorPage.int(v, 1, MAX_DECK)));
  }

  protected addGroup(): void {
    this.change((s) => {
      s.groups.push({ id: newId(), name: '', cards: [], manual: this.deck() ? null : 3, chartMin: 1 });
    });
  }

  protected removeGroup(id: string): void {
    this.change((s) => {
      s.groups = s.groups.filter((g) => g.id !== id);
      s.blocks = s.blocks.map((b) => b.filter((c) => c.groupId !== id)).filter((b) => b.length);
    });
  }

  protected renameGroup(gi: number, name: string): void {
    this.change((s) => (s.groups[gi].name = name.slice(0, 40)));
  }

  protected toggleCard(gi: number, id: string): void {
    this.change((s) => {
      const g: CalcGroup = s.groups[gi];
      g.cards = g.cards.includes(id) ? g.cards.filter((c) => c !== id) : [...g.cards, id];
    });
  }

  protected setManual(gi: number, v: string): void {
    this.change((s) => (s.groups[gi].manual = CalculatorPage.int(v, 0, MAX_DECK)));
  }

  protected setChartMin(gi: number, v: string): void {
    const n = CalculatorPage.int(v, 0, MAX_DRAWN);
    if (n !== null) this.change((s) => (s.groups[gi].chartMin = n));
  }

  protected addCondition(bi: number): void {
    const g = this.state().groups[0];
    if (!g) return;
    this.change((s) => {
      const c: CalcCondition = { groupId: g.id, op: 'min', count: 1 };
      if (bi >= s.blocks.length) s.blocks.push([c]);
      else s.blocks[bi].push(c);
    });
  }

  protected removeCondition(bi: number, ci: number): void {
    this.change((s) => {
      s.blocks[bi].splice(ci, 1);
      s.blocks = s.blocks.filter((b) => b.length);
    });
  }

  protected setCondition(bi: number, ci: number, patch: Partial<CalcCondition>): void {
    this.change((s) => Object.assign(s.blocks[bi][ci], patch));
  }

  protected setCount(bi: number, ci: number, v: string): void {
    const n = CalculatorPage.int(v, 0, MAX_DRAWN);
    if (n !== null) this.setCondition(bi, ci, { count: n });
  }

  protected opOf(v: string): CondOp {
    return v === 'max' || v === 'exact' ? v : 'min';
  }
}
