import { PriceInfo } from '../../core/cards/price-source';
import { DECK_SECTIONS, Deck, DeckSection } from '../../shared/deck/deck.model';
import { ExportInput } from '../../shared/export/export-format';

/** Chosen copies per passcode and section; 0 = deselected. */
export type PriceSelection = Record<DeckSection, Record<string, number>>;

export interface SectionTotals {
  /** Cents, cards without a price count 0. */
  selectedCents: number;
  totalCents: number;
  selectedCards: number;
  totalCards: number;
}

export interface Totals extends SectionTotals {
  bySection: Record<DeckSection, SectionTotals>;
  /** Distinct passcodes in the deck without a known price. */
  missingPrice: number;
  /** Distinct passcodes left out entirely because they are not released in the TCG. */
  notTcg: number;
  /** Distinct passcodes whose Cardmarket price looked like a JP print and was replaced by TCGplayer. */
  replaced: number;
}

/** Copies per passcode, in order of first appearance. */
export function countIds(ids: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
}

/** Everything selected. */
export function initialSelection(deck: Deck): PriceSelection {
  return selectAll(deck, true);
}

/**
 * Takes a stored selection back (it comes from localStorage): keeps whole numbers within 0..copies in the deck,
 * anything missing or invalid becomes fully selected.
 */
export function restoreSelection(deck: Deck, raw: unknown): PriceSelection {
  const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return mapSections((s) => {
    const sec = (typeof stored[s] === 'object' && stored[s] !== null ? stored[s] : {}) as Record<string, unknown>;
    return Object.fromEntries(
      [...countIds(deck[s])].map(([id, max]) => {
        const v = sec[id];
        return [id, Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : max];
      }),
    );
  });
}

/**
 * Deducts owned copies from the selection, Main first, then Extra, then Side; never below 0.
 * Copies are counted per canonical id, so alternate artworks of one card share what is owned.
 */
export function applyOwned(selection: PriceSelection, owned: (id: string) => number, canonical: (id: string) => string = (id) => id): PriceSelection {
  const left = new Map<string, number>();
  return mapSections((s) =>
    Object.fromEntries(
      Object.entries(selection[s]).map(([id, n]) => {
        const key = canonical(id);
        const have = left.get(key) ?? Math.max(0, owned(id));
        const take = Math.min(n, have);
        left.set(key, have - take);
        return [id, n - take];
      }),
    ),
  );
}

/** Euro price to whole cents; null stays null (no price). */
export function toCents(eur: number | null | undefined): number | null {
  return eur == null ? null : Math.round(eur * 100);
}

/** Cardmarket counts as a likely JP print below this share of the converted TCGplayer price … */
export const JP_SUSPECT_RATIO = 0.33;
/** … if TCGplayer is above this many dollars (cheap cards differ too much to tell). */
export const JP_SUSPECT_MIN_USD = 1;

export interface UnitPrice {
  /** Cents used for sums; null = no price. */
  cents: number | null;
  /** The Cardmarket value is likely a Japanese (OCG) print, so cents is the converted TCGplayer price. */
  suspect: boolean;
}

/**
 * YGOPRODeck's Cardmarket value is the cheapest over all printings, JP prints included.
 * TCGplayer sells TCG prints only, so a much higher TCGplayer price exposes a JP value; then the converted TCGplayer price counts.
 * usdEur null turns the check off.
 */
export function unitPrice(p: PriceInfo | undefined, usdEur: number | null): UnitPrice {
  const cm = toCents(p?.eur);
  const tp = p?.usd != null && usdEur ? Math.round(p.usd * usdEur * 100) : null;
  const suspect = cm !== null && tp !== null && p!.usd! > JP_SUSPECT_MIN_USD && cm < JP_SUSPECT_RATIO * tp;
  return { cents: suspect ? tp : cm, suspect };
}

/** Every copy selected, or none. */
export function selectAll(deck: Deck, on: boolean): PriceSelection {
  return mapSections((s) => Object.fromEntries([...countIds(deck[s])].map(([id, qty]) => [id, on ? qty : 0])));
}

/** Cards to leave out of totals and the wants list (OCG-only cards). */
export type Excluded = (id: string) => boolean;
const NONE: Excluded = () => false;

/** Sums in whole cents, so 0.1 + 0.2 stays 30. Excluded cards count nowhere, not even in totalCards. */
export function computeTotals(
  deck: Deck, prices: ReadonlyMap<string, PriceInfo>, selection: PriceSelection, excluded: Excluded = NONE,
  usdEur: number | null = null,
): Totals {
  const missing = new Set<string>();
  const skipped = new Set<string>();
  const replaced = new Set<string>();
  const bySection = mapSections((s) => {
    const t: SectionTotals = { selectedCents: 0, totalCents: 0, selectedCards: 0, totalCards: 0 };
    for (const [id, qty] of countIds(deck[s])) {
      if (excluded(id)) {
        skipped.add(id);
        continue;
      }
      const n = Math.min(selection[s][id] ?? 0, qty);
      const { cents: c, suspect } = unitPrice(prices.get(id), usdEur);
      if (c === null) missing.add(id);
      if (suspect) replaced.add(id);
      t.totalCards += qty;
      t.selectedCards += n;
      t.totalCents += (c ?? 0) * qty;
      t.selectedCents += (c ?? 0) * n;
    }
    return t;
  });
  const sum = (k: keyof SectionTotals) => DECK_SECTIONS.reduce((a, s) => a + bySection[s][k], 0);
  return {
    selectedCents: sum('selectedCents'),
    totalCents: sum('totalCents'),
    selectedCards: sum('selectedCards'),
    totalCards: sum('totalCards'),
    bySection,
    missingPrice: missing.size,
    notTcg: skipped.size,
    replaced: replaced.size,
  };
}

/** Input for the existing wants export: a deck holding only the selected copies, in deck order. */
export function selectionToWantsInput(
  deck: Deck, selection: PriceSelection, opts: Omit<ExportInput, 'deck'>, excluded: Excluded = NONE,
): ExportInput {
  const picked: Deck = { name: deck.name, main: [], extra: [], side: [] };
  for (const s of DECK_SECTIONS) {
    for (const [id, qty] of countIds(deck[s])) {
      if (excluded(id)) continue;
      const n = Math.min(selection[s][id] ?? 0, qty);
      for (let i = 0; i < n; i++) picked[s].push(id);
    }
  }
  return { ...opts, deck: picked };
}

/** localStorage key for a deck's selection: the saved deck's id, else a hash of the card list. */
export function selectionStorageKey(deck: Deck, savedId?: string | null): string {
  if (savedId) return 'cmPriceSelection:saved:' + savedId;
  const text = DECK_SECTIONS.map((s) => deck[s].join(',')).join('|');
  let h = 0x811c9dc5; // FNV-1a, 32 bit
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return 'cmPriceSelection:' + (h >>> 0).toString(36);
}

function mapSections<T>(f: (s: DeckSection) => T): Record<DeckSection, T> {
  return { main: f('main'), extra: f('extra'), side: f('side') };
}

/**
 * Hand-set euro prices (Yiddish mode only): they replace the card's Cardmarket price and drop the TCGplayer
 * cross-check, so the JP-print swap never overrules them. Cards not in the map keep their real price.
 */
export function withOverrides(prices: ReadonlyMap<string, PriceInfo>, overrides: ReadonlyMap<string, number>): ReadonlyMap<string, PriceInfo> {
  if (!overrides.size) return prices;
  const out = new Map(prices);
  for (const [id, eur] of overrides) out.set(id, { eur, usd: null, fetchedAt: prices.get(id)?.fetchedAt ?? '' });
  return out;
}
