import { Translate, interpolate } from '../../core/i18n/language.service';

/**
 * Filters for the Cardmarket links. They do not change our prices: YGOPRODeck only knows the cheapest
 * price over all printings, so these only go into the URL that opens Cardmarket's own offers.
 * The ids are Cardmarket's (language and condition as in its API docs; country ids unverified, see docs/tabs/prices.md).
 */
export interface CardmarketFilters {
  sellerCountry: number | null;
  language: number | null;
  minCondition: number | null;
}

export interface FilterOption {
  id: number;
  label: string;
}

export const NO_FILTERS: CardmarketFilters = { sellerCountry: null, language: null, minCondition: null };
export const FILTERS_STORAGE_KEY = 'cmPriceFilters';

export const SELLER_COUNTRIES: readonly FilterOption[] = [
  { id: 7, label: 'Deutschland' },
  { id: 1, label: 'Österreich' },
  { id: 4, label: 'Schweiz' },
  { id: 23, label: 'Niederlande' },
  { id: 2, label: 'Belgien' },
  { id: 12, label: 'Frankreich' },
  { id: 17, label: 'Italien' },
  { id: 10, label: 'Spanien' },
];

/** TCG (European) languages only; Asian OCG prints are never searched. */
export const LANGUAGES: readonly FilterOption[] = [
  { id: 1, label: 'Englisch' },
  { id: 3, label: 'Deutsch' },
  { id: 2, label: 'Französisch' },
  { id: 5, label: 'Italienisch' },
  { id: 4, label: 'Spanisch' },
  { id: 8, label: 'Portugiesisch' },
];

/** Best first; "mindestens" means this or better. */
export const CONDITIONS: readonly FilterOption[] = [
  { id: 1, label: 'Mint (MT)' },
  { id: 2, label: 'Near Mint (NM)' },
  { id: 3, label: 'Excellent (EX)' },
  { id: 4, label: 'Good (GD)' },
  { id: 5, label: 'Light Played (LP)' },
  { id: 6, label: 'Played (PL)' },
];

/** Stored filters come from localStorage: keep only ids from the lists above. */
export function restoreFilters(raw: unknown): CardmarketFilters {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const pick = (v: unknown, opts: readonly FilterOption[]) => (opts.some((o) => o.id === v) ? (v as number) : null);
  return {
    sellerCountry: pick(r['sellerCountry'], SELLER_COUNTRIES),
    language: pick(r['language'], LANGUAGES),
    minCondition: pick(r['minCondition'], CONDITIONS),
  };
}

/** A plain link to Cardmarket's search for the English name, with the filters as URL parameters. Nothing is fetched. */
export function cardmarketSearchUrl(name: string, f: CardmarketFilters): string {
  const q = new URLSearchParams({ searchString: name });
  if (f.sellerCountry !== null) q.set('sellerCountry', String(f.sellerCountry));
  // no language chosen = all TCG languages, so Japanese/Korean offers stay out.
  // shortcut: comma list for several languages is unverified on Cardmarket's site, check docs/tabs/prices.md
  q.set('language', f.language !== null ? String(f.language) : LANGUAGES.map((l) => l.id).join(','));
  if (f.minCondition !== null) q.set('minCondition', String(f.minCondition));
  return 'https://www.cardmarket.com/de/YuGiOh/Products/Search?' + q;
}

/** "Deutsch · ab Near Mint (NM) · Verkäufer aus Deutschland", or '' without filters. */
export function describeFilters(f: CardmarketFilters, t: Translate = interpolate): string {
  const label = (id: number | null, opts: readonly FilterOption[]) => {
    const l = opts.find((o) => o.id === id)?.label;
    return l && t(l);
  };
  const lang = label(f.language, LANGUAGES);
  const cond = label(f.minCondition, CONDITIONS);
  const country = label(f.sellerCountry, SELLER_COUNTRIES);
  return [lang, cond && t('ab {x}', { x: cond }), country && t('Verkäufer aus {x}', { x: country })].filter(Boolean).join(' · ');
}
