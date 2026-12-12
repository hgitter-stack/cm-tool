import { Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CardNameService } from '../../core/cards/card-name.service';
import { PRICE_SOURCE, PriceInfo } from '../../core/cards/price-source';
import { OWNED_CARDS } from '../../core/collection/owned-cards';
import { CurrentDeckService } from '../../core/deck/current-deck.service';
import { UsdEurRateService } from '../../core/rates/usd-eur-rate.service';
import { StorageService } from '../../core/storage/storage.service';
import { DECK_SECTIONS, Deck } from '../../shared/deck/deck.model';
import { toDeck } from '../../shared/deck/saved-deck.mapper';
import { MoneyPipe } from '../../shared/ui/money/money.pipe';
import { CURRENT_DECK, DeckPicker } from '../common/deck-picker/deck-picker';
import { SavedDecksStore } from '../../core/saved-decks/saved-decks.store';
import { PriceList, PriceSort } from './components/price-list/price-list';
import { WantsDialog, WantsDialogData } from './components/wants-dialog/wants-dialog';
import { CONDITIONS, CardmarketFilters, FILTERS_STORAGE_KEY, LANGUAGES, SELLER_COUNTRIES, restoreFilters } from './cardmarket-filters';
import { applyOwned, computeTotals, restoreSelection, selectAll, selectionStorageKey, withOverrides } from './price-selection';
import { PageHeaderDirective } from '../../shared/ui/page-header/page-header.directive';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { LanguageService } from '../../core/i18n/language.service';

/** The deck picked in the prices tab: 'current' or a saved deck's id. */
export const PRICES_DECK_KEY = 'cmPricesDeck';
/** Typed with Shift held: Yiddish on, and back to the normal UI. Both have 5 letters. */
const SECRET_ON = 'admin';
const SECRET_OFF = 'goyim';


/** Prices of the deck loaded in the Deck tab, with a per-card selection that is saved per deck. */
@Component({
  selector: 'app-prices',
  imports: [TranslatePipe, RouterLink, PageHeaderDirective, MatButtonModule, MatButtonToggleModule, MatIconModule, MatSelectModule, MatTooltipModule, MoneyPipe, PriceList, DeckPicker],
  templateUrl: './prices.page.html',
  styleUrl: './prices.page.css',
  host: { '(document:keydown)': 'secretKey($event)' },
})
export class PricesPage {
  protected readonly i18n = inject(LanguageService);
  private readonly source = inject(PRICE_SOURCE);
  private readonly storage = inject(StorageService);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  protected readonly owned = inject(OWNED_CARDS);
  private readonly cards = inject(CardNameService);
  private readonly current = inject(CurrentDeckService);
  /** For the JP-print check: Cardmarket vs. converted TCGplayer price. */
  protected readonly usdEur = inject(UsdEurRateService).rate;
  protected readonly rateText = computed(() => {
    const r = this.usdEur();
    const locale = this.i18n.locale();
    const date = new Date(r.date + 'T12:00:00Z').toLocaleDateString(locale);
    const how = this.i18n.t(r.source === 'fallback' ? 'fester Ersatzkurs, Stand {date}' : 'EZB-Kurs vom {date}', { date });
    return `1 $ = ${r.rate.toLocaleString(locale, { maximumFractionDigits: 4 })} € (${how})`;
  });
  private readonly saved = inject(SavedDecksStore);
  protected readonly currentName = computed(() => this.current.deck()?.name.replace(/\.ydk$/i, '') ?? null);
  /**
   * 'current' (the Wants tab's deck) or a saved deck's id; picking a saved deck leaves the Wants tab alone.
   * The pick is stored, so the tab opens with it again; loading another deck in the Wants tab switches back to it.
   */
  protected readonly deckSource = linkedSignal<Deck | null, string | null>({
    source: () => this.current.deck(),
    computation: (deck, previous) => {
      const stored = this.storage.read(PRICES_DECK_KEY);
      if (!previous && typeof stored === 'string' && stored !== CURRENT_DECK) return stored;
      return deck ? CURRENT_DECK : null;
    },
  });
  protected readonly hasSaved = computed(() => this.saved.decks().length > 0);
  protected readonly fromSaved = computed(() => this.deckSource() !== CURRENT_DECK);
  protected readonly deck = computed(() => {
    const s = this.deckSource();
    if (s === CURRENT_DECK) return this.current.deck();
    const d = s ? this.saved.get(s) : undefined;
    return d ? toDeck(d) : null;
  });
  /** Saved decks keep their selection under their id, other decks under a hash of their cards. */
  private readonly savedId = computed(() => (this.deckSource() === CURRENT_DECK ? this.current.savedId() : this.deckSource()));

  protected readonly prices = signal<ReadonlyMap<string, PriceInfo>>(new Map());
  /** Yiddish mode only: euro prices set by hand (kept until reload). Outside it the real prices show. */
  protected readonly overrides = signal<ReadonlyMap<string, number>>(new Map());
  protected readonly shownPrices = computed(() => (this.i18n.rtl() ? withOverrides(this.prices(), this.overrides()) : this.prices()));
  protected readonly loading = signal(false);
  protected readonly sort = signal<PriceSort>('deck');
  /** Filters for the Cardmarket links only; our prices cannot be filtered. Saved across decks. */
  protected readonly filters = signal<CardmarketFilters>(restoreFilters(this.storage.read(FILTERS_STORAGE_KEY)));
  protected readonly filterOptions = [
    { key: 'sellerCountry', label: 'Verkäuferland', any: 'Alle Länder', options: SELLER_COUNTRIES },
    { key: 'minCondition', label: 'Mindestzustand', any: 'Jeder Zustand', options: CONDITIONS },
    { key: 'language', label: 'Sprache', any: 'Alle TCG-Sprachen', options: LANGUAGES },
  ] as const;
  protected readonly selection = linkedSignal(() => {
    const d = this.deck();
    return d ? restoreSelection(d, this.storage.read(selectionStorageKey(d, this.savedId()))) : null;
  });

  protected readonly title = computed(() => this.deck()?.name.replace(/\.ydk$/i, '') ?? '');
  protected readonly totals = computed(() => {
    const d = this.deck();
    const sel = this.selection();
    return d && sel ? computeTotals(d, this.shownPrices(), sel, (id) => this.cards.infoOf(id)?.tcgReleased === false, this.usdEur().rate) : null;
  });
  /** The oldest price is the honest "as of" date. */
  protected readonly stamp = computed(() => {
    const times = [...this.prices().values()].map((p) => Date.parse(p.fetchedAt)).filter(Number.isFinite);
    return times.length ? new Intl.DateTimeFormat(this.i18n.locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(Math.min(...times)) : null;
  });

  constructor() {
    void inject(UsdEurRateService).load();
    effect(() => {
      if (this.deck()) untracked(() => void this.refresh(false));
    });
    effect(() => this.storage.write(FILTERS_STORAGE_KEY, this.filters()));
    effect(() => this.storage.write(PRICES_DECK_KEY, this.deckSource()));
    // a stored pick whose saved deck is gone falls back to the Wants tab's deck
    void this.saved.load();
    effect(() => {
      const s = this.deckSource();
      if (s && s !== CURRENT_DECK && this.saved.loaded() && !this.saved.get(s)) {
        untracked(() => this.deckSource.set(this.current.deck() ? CURRENT_DECK : null));
      }
    });
    effect(() => {
      const d = this.deck();
      const sel = this.selection();
      if (d && sel) this.storage.write(selectionStorageKey(d, untracked(this.savedId)), sel);
    });
  }

  /** force ignores the local 24 h cache; the request spacing for the rate limit stays. */
  protected async refresh(force: boolean): Promise<void> {
    const d = this.deck();
    if (!d || this.loading()) return;
    this.loading.set(true);
    const ids = DECK_SECTIONS.flatMap((s) => d[s]);
    try {
      this.prices.set(await firstValueFrom(this.source.getPrices(ids, { force })));
      if (force) this.snack.open(this.i18n.t('Preise aktualisiert.'), undefined, { duration: 3000, politeness: 'polite' });
    } catch {
      this.snack.open(this.i18n.t('Preise konnten nicht geladen werden. Ist der Rechner online?'), 'OK', {
        duration: 8000, politeness: 'assertive', panelClass: 'snack-error',
      });
    } finally {
      this.loading.set(false);
    }
  }

  protected setFilter(key: keyof CardmarketFilters, id: number | null): void {
    this.filters.update((f) => ({ ...f, [key]: id }));
  }

  protected setAll(on: boolean): void {
    const d = this.deck();
    if (d) this.selection.set(selectAll(d, on));
  }

  protected setPrice(id: string, eur: number): void {
    this.overrides.update((o) => new Map(o).set(id, eur));
  }

  /** Yiddish mode: every card of the deck costs 0 €. */
  protected allFree(): void {
    const d = this.deck();
    if (d) this.overrides.set(new Map(DECK_SECTIONS.flatMap((s) => d[s]).map((id) => [id, 0])));
  }

  protected resetPrices(): void {
    this.overrides.set(new Map());
  }

  protected openWants(): void {
    const deck = this.deck();
    const selection = this.selection();
    if (deck && selection) {
      this.dialog.open<WantsDialog, WantsDialogData>(WantsDialog, { data: { deck, selection, filters: this.filters() }, width: '560px', maxWidth: '95vw', autoFocus: 'dialog' });
    }
  }

  /** Last letters typed with Shift held; Shift+"admin" turns the hidden Yiddish UI on, Shift+"goyim" back off. */
  private secret = '';

  protected secretKey(e: KeyboardEvent): void {
    if (e.key === 'Shift') return;
    if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) {
      this.secret = '';
      return;
    }
    this.secret = (this.secret + e.key.toLowerCase()).slice(-SECRET_ON.length);
    if (this.secret === SECRET_ON || this.secret === SECRET_OFF) {
      this.i18n.setHidden(this.secret === SECRET_ON);
      this.secret = '';
    }
  }

  protected deselectOwned(): void {
    const sel = this.selection();
    if (sel && this.owned.available) this.selection.set(applyOwned(sel, (id) => this.owned.ownedCount(id), (id) => this.cards.canonicalId(id)));
  }
}
