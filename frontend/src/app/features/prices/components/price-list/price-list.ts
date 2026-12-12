import { MatDialog } from '@angular/material/dialog';
import { openCardDetail } from '../../../common/card-detail/open-card-detail';
import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CardNameService } from '../../../../core/cards/card-name.service';
import { PriceInfo } from '../../../../core/cards/price-source';
import { classifyCard, kindColorVar } from '../../../../shared/deck/card-type';
import { DECK_SECTIONS, Deck, DeckSection } from '../../../../shared/deck/deck.model';
import { MoneyPipe } from '../../../../shared/ui/money/money.pipe';
import { CardmarketFilters, NO_FILTERS, cardmarketSearchUrl, describeFilters } from '../../cardmarket-filters';
import { PriceSelection, Totals, countIds, toCents, unitPrice } from '../../price-selection';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../../core/i18n/language.service';
import { previewPosition } from '../../../../shared/ui/card-preview/preview-position';

export type PriceSort = 'deck' | 'price' | 'name';

const SECTION_LABELS: Record<DeckSection, string> = { main: 'Main Deck', extra: 'Extra Deck', side: 'Side Deck' };
const NO_COLOR = 'var(--mat-sys-outline)';
const USD = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD' });

/** One panel per non-empty section: per card a checkbox, a 0..copies stepper, unit price and line total. */
@Component({
  selector: 'div[app-price-list]',
  imports: [TranslatePipe, MatCardModule, MatCheckboxModule, MatButtonModule, MatIconModule, MatTooltipModule, MoneyPipe],
  templateUrl: './price-list.html',
  styleUrl: './price-list.css',
})
export class PriceList {
  protected readonly i18n = inject(LanguageService);
  private readonly dialog = inject(MatDialog);

  /** Card details (text and stats) in a dialog. */
  protected detail(id: string): void {
    void openCardDetail(this.dialog, id);
  }

  private readonly cards = inject(CardNameService);
  readonly deck = input.required<Deck>();
  readonly prices = input.required<ReadonlyMap<string, PriceInfo>>();
  readonly totals = input.required<Totals>();
  readonly sort = input<PriceSort>('deck');
  readonly selection = model.required<PriceSelection>();
  /** Only go into the Cardmarket links. */
  readonly filters = input<CardmarketFilters>(NO_FILTERS);
  /** Yiddish mode: unit prices become fields; a typed price goes out as euro. */
  readonly editable = input(false);
  readonly priceChange = output<{ id: string; eur: number }>();
  /** Euro per dollar for the JP-print check; null turns it off. */
  readonly usdEur = input<number | null>(null);
  protected readonly filterText = computed(() => describeFilters(this.filters(), (de, p) => this.i18n.t(de, p)));

  protected readonly preview = signal<{ url: string; top: number; left: number } | null>(null);
  protected readonly sections = computed(() =>
    DECK_SECTIONS.filter((s) => this.deck()[s].length).map((s) => {
      const rows = [...countIds(this.deck()[s])].map(([id, qty], order) => {
        const info = this.cards.infoOf(id);
        const p = this.prices().get(id);
        const { cents: unit, suspect } = unitPrice(p, this.usdEur());
        const ocg = info?.tcgReleased === false; // left out of everything, see computeTotals
        const n = ocg ? 0 : Math.min(this.selection()[s][id] ?? 0, qty);
        return {
          id, qty, n, order, unit, ocg, suspect,
          cmCents: toCents(p?.eur),
          usd: p?.usd != null ? USD.format(p.usd) : '',
          forbidden: info?.banTcg === 'Forbidden',
          name: info?.name ?? this.i18n.t('Unbekannt ({id})', { id }),
          url: info?.name && !ocg ? cardmarketSearchUrl(info.name, this.filters()) : null,
          line: unit === null ? null : unit * n,
          color: kindColorVar(classifyCard(info?.frameType).kind) ?? NO_COLOR,
          thumb: info?.imageUrlSmall,
          image: info?.imageUrl,
        };
      });
      const by = this.sort();
      if (by === 'price') rows.sort((a, b) => (b.unit ?? -1) - (a.unit ?? -1) || a.order - b.order);
      if (by === 'name') rows.sort((a, b) => a.name.localeCompare(b.name, 'en'));
      return { key: s, label: SECTION_LABELS[s], totals: this.totals().bySection[s], rows };
    }),
  );

  protected editPrice(id: string, value: string): void {
    const eur = Number(value.replace(',', '.'));
    if (value.trim() !== '' && Number.isFinite(eur) && eur >= 0) this.priceChange.emit({ id, eur: Math.round(eur * 100) / 100 });
  }

  protected set(s: DeckSection, id: string, n: number): void {
    this.selection.update((sel) => ({ ...sel, [s]: { ...sel[s], [id]: n } }));
  }

  /** Places the big image beside the row, kept inside the viewport (same as the Deck tab). */
  protected showPreview(url: string | undefined, row: EventTarget | null): void {
    if (!url || !(row instanceof HTMLElement)) return;
    const r = row.getBoundingClientRect();
    const { top, left } = previewPosition(r);
    this.preview.set({ url, top, left });
  }
}
