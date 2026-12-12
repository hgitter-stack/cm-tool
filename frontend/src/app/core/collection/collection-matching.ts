import { DECK_SECTIONS, Deck, DeckSection } from '../../shared/deck/deck.model';

/** Canonical passcode -> copies owned. */
export type OwnedCounts = ReadonlyMap<string, number>;

/**
 * The deck's cards that are not owned, per section, keeping the deck's own passcodes (artworks).
 * Owned copies are used up Main first, then Extra, then Side. Each deck is checked against the whole collection.
 */
export function missingBySection(deck: Deck, owned: OwnedCounts, canonical: (id: string) => string): Record<DeckSection, string[]> {
  const left = new Map(owned);
  const out = { main: [], extra: [], side: [] } as Record<DeckSection, string[]>;
  for (const s of DECK_SECTIONS) {
    for (const id of deck[s]) {
      const key = canonical(id);
      const have = left.get(key) ?? 0;
      if (have > 0) left.set(key, have - 1);
      else out[s].push(id);
    }
  }
  return out;
}

/** Per canonical passcode: copies in the deck (all sections) and copies owned. */
export function ownedCountFor(deck: Deck, owned: OwnedCounts, canonical: (id: string) => string): Map<string, { needed: number; owned: number }> {
  const out = new Map<string, { needed: number; owned: number }>();
  for (const id of DECK_SECTIONS.flatMap((s) => deck[s])) {
    const key = canonical(id);
    const hit = out.get(key);
    if (hit) hit.needed++;
    else out.set(key, { needed: 1, owned: Math.max(0, owned.get(key) ?? 0) });
  }
  return out;
}
