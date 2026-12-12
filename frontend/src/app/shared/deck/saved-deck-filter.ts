import { SavedDeck } from './saved-deck.model';

export type SavedDeckSort = 'updated' | 'name' | 'created';

/** Query matches name or any tag (substring, case-insensitive); every selected tag must be present. */
export function filterDecks(decks: readonly SavedDeck[], query: string, tags: readonly string[]): SavedDeck[] {
  const q = query.trim().toLowerCase();
  const want = tags.map((t) => t.toLowerCase());
  return decks.filter((d) => {
    const have = d.tags.map((t) => t.toLowerCase());
    return (
      want.every((t) => have.includes(t)) && (!q || d.name.toLowerCase().includes(q) || have.some((t) => t.includes(q)))
    );
  });
}

/** Newest first for dates, A–Z for names. Returns a new array. */
export function sortDecks(decks: readonly SavedDeck[], sort: SavedDeckSort): SavedDeck[] {
  const by: Record<SavedDeckSort, (a: SavedDeck, b: SavedDeck) => number> = {
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
    name: (a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }),
  };
  return [...decks].sort(by[sort]);
}

/** All tags in use, one spelling per tag, sorted A–Z. */
export function collectTags(decks: readonly SavedDeck[]): string[] {
  const byKey = new Map<string, string>();
  for (const t of decks.flatMap((d) => d.tags)) if (!byKey.has(t.toLowerCase())) byKey.set(t.toLowerCase(), t);
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
}

const RTF = { de: new Intl.RelativeTimeFormat('de', { numeric: 'auto' }), en: new Intl.RelativeTimeFormat('en', { numeric: 'auto' }) };
const NOW = { de: 'gerade eben', en: 'just now' };
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 864e5],
  ['month', 30 * 864e5],
  ['week', 7 * 864e5],
  ['day', 864e5],
  ['hour', 36e5],
  ['minute', 6e4],
];

/** "vor 3 Tagen", "gestern", "gerade eben" (English: "3 days ago", "yesterday", "just now"). */
export function relativeDate(iso: string, now = Date.now(), lang: 'de' | 'en' = 'de'): string {
  const diff = Date.parse(iso) - now;
  for (const [unit, ms] of STEPS) if (Math.abs(diff) >= ms) return RTF[lang].format(Math.round(diff / ms), unit);
  return NOW[lang];
}
