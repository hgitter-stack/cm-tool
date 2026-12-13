import { Component, computed, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { CardNameService } from '../../../core/cards/card-name.service';
import { openCardDetail } from '../card-detail/open-card-detail';
import { StorageService } from '../../../core/storage/storage.service';
import { CARD_KINDS, CardKind, classifyCard, kindColorVar } from '../../../shared/deck/card-type';
import { countCards } from '../../../shared/deck/deck-count';
import { sectionDistribution } from '../../../shared/deck/deck-distribution';
import { DeckWarning, changeCount, isExtraDeckCard, moveCard, removeCard } from '../../../shared/deck/deck-edit';
import { DECK_ORDERS, DeckOrder, groupRows } from '../../../shared/deck/deck-sort';
import { DECK_SECTIONS, Deck, DeckSection } from '../../../shared/deck/deck.model';
import { DistributionBar } from '../../../shared/ui/distribution-bar/distribution-bar';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { CardFlags } from '../../../shared/ui/card-flags/card-flags';
import { previewPosition } from '../../../shared/ui/card-preview/preview-position';

const SECTION_LABELS: Record<DeckSection, string> = { main: 'Main Deck', extra: 'Extra Deck', side: 'Side Deck' };
const KIND_LABELS: Record<CardKind, string> = {
  normal: 'Normal', effect: 'Effekt', ritual: 'Ritual', pendulum: 'Pendel', fusion: 'Fusion', synchro: 'Synchro',
  xyz: 'Xyz', link: 'Link', spell: 'Zauber', trap: 'Falle', token: 'Spielmarke', skill: 'Skill', unknown: 'Unbekannt',
};
const NO_COLOR = 'var(--mat-sys-outline)';
const ORDER_KEY = 'cmDeckOrder';
const VIEW_KEY = 'cmDeckView';
export type DeckView = 'list' | 'grid';

/** An edited deck; `removed` names a card whose last copy left a section (for undo). */
export interface DeckEdit {
  deck: Deck;
  removed?: string;
}

interface Preview {
  url: string;
  top: number;
  left: number;
}

/**
 * One panel per non-empty deck section: distribution bar and card rows.
 * The big image on hover is a mouse-only extra; rows are not tab stops, everything they show is text.
 */
@Component({
  selector: 'div[app-deck-list]',
  imports: [TranslatePipe, CardFlags, MatCardModule, MatButtonModule, MatButtonToggleModule, MatIconModule, DistributionBar],
  templateUrl: './deck-list.html',
  styleUrl: './deck-list.css',
})
export class DeckList {
  private readonly cards = inject(CardNameService);
  private readonly storage = inject(StorageService);
  private readonly dialog = inject(MatDialog);
  readonly deck = input.required<Deck>();
  readonly include = input.required<Record<DeckSection, boolean>>();
  /** Copies owned per canonical passcode; null hides the indicator (empty collection). */
  readonly owned = input<ReadonlyMap<string, { needed: number; owned: number }> | null>(null);
  /** Edit mode: −/+, move and remove per row, empty sections stay visible. */
  readonly editing = input(false);
  readonly warnings = input<readonly DeckWarning[]>([]);
  readonly edited = output<DeckEdit>();

  protected readonly preview = signal<Preview | null>(null);
  /** Display order only; export, distribution and the deck itself keep the deck order. */
  protected readonly order = signal<DeckOrder>(this.readOrder());
  protected readonly orders: { value: DeckOrder; label: string }[] = [
    // short labels: the panel column can be narrow; "Sortierung" labels the group
    { value: 'deck', label: 'Deck' },
    { value: 'type', label: 'Typ' },
    { value: 'name', label: 'Name' },
  ];
  /** List rows or a grid of card images; display only, like the order. */
  protected readonly view = signal<DeckView>(this.storage.read(VIEW_KEY) === 'grid' ? 'grid' : 'list');
  protected readonly views: { value: DeckView; icon: string; label: string }[] = [
    { value: 'list', icon: 'view_list', label: 'Liste' },
    { value: 'grid', icon: 'grid_view', label: 'Raster' },
  ];
  protected readonly sections = computed(() =>
    DECK_SECTIONS.filter((s) => this.editing() || this.deck()[s].length).map((s) => {
      const ids = this.deck()[s];
      const dist = sectionDistribution(ids, this.cards.infoOf);
      const rows = countCards(ids, this.cards.nameOf);
      // copy-limit warnings name a card; show them in every section that holds it
      const keys = new Set(rows.map((c) => c.name ?? 'id:' + c.id));
      const overKeys = new Set(this.warnings().filter((w) => w.id && keys.has(this.keyOf(w.id))).map((w) => this.keyOf(w.id!)));
      return {
        warnings: this.warnings().filter((w) => w.section === s || (w.id && overKeys.has(this.keyOf(w.id)))).map((w) => w.text),
        moveTo: (s === 'side' ? null : 'side') as DeckSection | null,
        key: s,
        label: SECTION_LABELS[s],
        on: this.include()[s],
        total: ids.length,
        segments: CARD_KINDS.map((k) => ({ label: KIND_LABELS[k], count: dist.byKind[k] ?? 0, color: kindColorVar(k) ?? NO_COLOR })),
        groups: groupRows(rows.map((c) => {
          const info = this.cards.infoOf(c.id);
          const kind = classifyCard(info?.frameType).kind;
          const own = this.owned()?.get(this.cards.canonicalId(c.id));
          return {
            ...c,
            over: overKeys.has(c.name ?? 'id:' + c.id),
            // from Side back to where the card belongs
            backTo: (s === 'side' ? (isExtraDeckCard(info?.frameType) ? 'extra' : 'main') : null) as DeckSection | null,
            own: own && { have: Math.min(own.owned, own.needed), needed: own.needed },
            type: info?.type ?? KIND_LABELS[kind],
            color: kindColorVar(kind) ?? NO_COLOR,
            thumb: info?.imageUrlSmall,
            image: info?.imageUrl,
            kind,
            info,
          };
        }), this.order()),
      };
    }),
  );

  protected setOrder(o: DeckOrder): void {
    this.order.set(o);
    this.storage.write(ORDER_KEY, o);
  }

  protected setView(v: DeckView): void {
    this.view.set(v);
    this.storage.write(VIEW_KEY, v);
  }

  private readOrder(): DeckOrder {
    const v = this.storage.read(ORDER_KEY);
    return DECK_ORDERS.includes(v as DeckOrder) ? (v as DeckOrder) : 'deck';
  }

  /** Rows group alternate artworks by name, so edits act on any passcode with the row's name. */
  private keyOf(id: string): string {
    return this.cards.nameOf(id) ?? 'id:' + id;
  }

  private lastId(section: DeckSection, rowId: string): string | undefined {
    const key = this.keyOf(rowId);
    return [...this.deck()[section]].reverse().find((id) => this.keyOf(id) === key);
  }

  protected step(section: DeckSection, rowId: string, delta: 1 | -1): void {
    const id = delta > 0 ? rowId : this.lastId(section, rowId);
    if (!id) return;
    const deck = changeCount(this.deck(), section, id, delta);
    const gone = !deck[section].some((x) => this.keyOf(x) === this.keyOf(rowId));
    this.edited.emit({ deck, removed: gone ? this.label(rowId) : undefined });
  }

  protected remove(section: DeckSection, rowId: string): void {
    const key = this.keyOf(rowId);
    const ids = new Set(this.deck()[section].filter((id) => this.keyOf(id) === key));
    this.edited.emit({ deck: [...ids].reduce((d, id) => removeCard(d, section, id), this.deck()), removed: this.label(rowId) });
  }

  protected move(from: DeckSection, to: DeckSection, rowId: string): void {
    const id = this.lastId(from, rowId);
    if (id) this.edited.emit({ deck: moveCard(this.deck(), from, to, id) });
  }

  private label(id: string): string {
    return this.cards.nameOf(id) ?? id;
  }

  /** Places the big image beside the row, kept inside the viewport. */
  /** Card details (text and stats) in a dialog. */
  protected detail(id: string): void {
    void openCardDetail(this.dialog, id);
  }

  protected showPreview(url: string | undefined, row: EventTarget | null): void {
    if (!url || !(row instanceof HTMLElement)) return;
    const r = row.getBoundingClientRect();
    const { top, left } = previewPosition(r);
    this.preview.set({ url, top, left });
  }

  protected hidePreview(): void {
    this.preview.set(null);
  }
}
