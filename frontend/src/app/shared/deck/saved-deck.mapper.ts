import { DECK_SECTIONS, Deck } from './deck.model';
import { SavedDeck } from './saved-deck.model';

/** Trims, drops empties and case-insensitive duplicates (first spelling wins). */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out;
}

export function toSavedDeck(
  deck: Deck,
  meta: { id: string; name: string; tags: readonly string[]; createdAt: string; updatedAt?: string },
): SavedDeck {
  return {
    id: meta.id,
    name: meta.name.trim() || 'Deck',
    tags: normalizeTags(meta.tags),
    main: [...deck.main],
    extra: [...deck.extra],
    side: [...deck.side],
    coverCardId: deck.main[0],
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt ?? meta.createdAt,
    schemaVersion: 1,
  };
}

export function toDeck(saved: SavedDeck): Deck {
  return { name: saved.name, main: [...saved.main], extra: [...saved.extra], side: [...saved.side] };
}

/** Same cards in the same order per section. */
export function sameCards(a: Pick<Deck, 'main' | 'extra' | 'side'>, b: Pick<Deck, 'main' | 'extra' | 'side'>): boolean {
  return DECK_SECTIONS.every((s) => a[s].length === b[s].length && a[s].every((id, i) => id === b[s][i]));
}
