import { Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { CardNameService } from '../../core/cards/card-name.service';
import { CurrentDeckService } from '../../core/deck/current-deck.service';
import { SavedDecksStore } from '../../core/saved-decks/saved-decks.store';
import { CardKind, classifyCard, kindColorVar } from '../../shared/deck/card-type';
import { countCards } from '../../shared/deck/deck-count';
import { groupRows } from '../../shared/deck/deck-sort';
import { toDeck } from '../../shared/deck/saved-deck.mapper';
import { HAND_SIZE, shuffle, splitHand } from '../../shared/deck/test-hand';
import { CURRENT_DECK, DeckPicker } from '../common/deck-picker/deck-picker';
import { PageHeaderDirective } from '../../shared/ui/page-header/page-header.directive';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { openCardDetail } from '../common/card-detail/open-card-detail';
import { LanguageService } from '../../core/i18n/language.service';
import { previewPosition } from '../../shared/ui/card-preview/preview-position';

const NO_COLOR = 'var(--mat-sys-outline)';

interface Preview {
  url: string;
  top: number;
  left: number;
}

/**
 * Test hands: pick a deck, draw 5 random cards from its Main Deck, "+1" draws one more.
 * The rest of the Main Deck is listed on the left. Extra and Side Deck never reach the hand.
 */
@Component({
  selector: 'app-testing',
  imports: [RouterLink, PageHeaderDirective, TranslatePipe, MatButtonModule, MatIconModule, DeckPicker],
  templateUrl: './testing.page.html',
  styleUrl: './testing.page.css',
})
export class TestingPage {
  protected readonly i18n = inject(LanguageService);
  private readonly cards = inject(CardNameService);
  private readonly current = inject(CurrentDeckService);
  private readonly saved = inject(SavedDecksStore);
  private readonly dialog = inject(MatDialog);

  protected readonly currentName = computed(() => this.current.deck()?.name.replace(/\.ydk$/i, '') ?? null);
  /** 'current' (the Wants tab's deck) or a saved deck's id, like in the Preise tab. */
  protected readonly deckSource = linkedSignal<string | null>(() => (this.current.deck() ? CURRENT_DECK : null));
  protected readonly hasSaved = computed(() => this.saved.decks().length > 0);
  protected readonly fromSaved = computed(() => this.deckSource() !== CURRENT_DECK);
  protected readonly deck = computed(() => {
    const s = this.deckSource();
    if (s === CURRENT_DECK) return this.current.deck();
    const d = s ? this.saved.get(s) : undefined;
    return d ? toDeck(d) : null;
  });
  protected readonly title = computed(() => this.deck()?.name.replace(/\.ydk$/i, '') ?? '');
  /** Only the Main Deck is drawn from; compared by its cards so a reloaded store does not reshuffle. */
  private readonly main = computed(() => this.deck()?.main ?? [], {
    equal: (a, b) => a.length === b.length && a.every((x, i) => x === b[i]),
  });

  /** Shuffled Main Deck; a new deck or "Neue Hand" shuffles again. */
  private readonly shuffled = linkedSignal(() => shuffle(this.main()));
  protected readonly drawn = linkedSignal(() => (this.main(), HAND_SIZE));
  private readonly split = computed(() => splitHand(this.shuffled(), this.drawn()));

  protected readonly hand = computed(() =>
    this.split().hand.map((id) => {
      const info = this.cards.infoOf(id);
      return { id, name: info?.name ?? this.i18n.t('Unbekannte Karte ({id})', { id }), image: info?.imageUrl ?? info?.imageUrlSmall };
    }),
  );
  protected readonly restCount = computed(() => this.split().rest.length);
  /** Rest of the deck, grouped by type like "Typ" in the Wants tab. */
  protected readonly restGroups = computed(() =>
    groupRows(
      countCards(this.split().rest, this.cards.nameOf).map((c) => {
        const info = this.cards.infoOf(c.id);
        const kind: CardKind = classifyCard(info?.frameType).kind;
        return { ...c, kind, color: kindColorVar(kind) ?? NO_COLOR, thumb: info?.imageUrlSmall, image: info?.imageUrl };
      }),
      'type',
    ),
  );

  protected readonly preview = signal<Preview | null>(null);

  constructor() {
    void this.saved.load();
    effect(() => {
      const ids = this.main();
      if (ids.length) untracked(() => void this.cards.lookup(ids));
    });
  }

  /** Card details (text and stats) in a dialog. */
  protected detail(id: string): void {
    void openCardDetail(this.dialog, id);
  }

  protected newHand(): void {
    this.shuffled.set(shuffle(this.main()));
    this.drawn.set(HAND_SIZE);
  }

  protected drawOne(): void {
    if (this.restCount()) this.drawn.update((n) => n + 1);
  }

  /** Big image beside the thumbnail, kept inside the viewport. Mouse only; the row text says everything. */
  protected showPreview(url: string | undefined, el: EventTarget | null): void {
    if (!url || !(el instanceof HTMLElement)) return;
    const r = el.getBoundingClientRect();
    const { top, left } = previewPosition(r);
    this.preview.set({ url, top, left });
  }

  protected hidePreview(): void {
    this.preview.set(null);
  }
}
