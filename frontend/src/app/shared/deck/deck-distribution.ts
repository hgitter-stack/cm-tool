import { CARD_CATEGORIES, CardCategory, CardKind, classifyCard } from './card-type';
import { DECK_SECTIONS, Deck, DeckSection, InfoLookup } from './deck.model';

export interface SectionDistribution {
  /** Number of cards, copies included. */
  total: number;
  byCategory: Record<CardCategory, number>;
  /** Only kinds that occur; cards without data count as 'unknown'. */
  byKind: Partial<Record<CardKind, number>>;
  /** Pendulum monsters, also counted in their kind. */
  pendulum: number;
}

export function sectionDistribution(ids: readonly string[], infoOf: InfoLookup): SectionDistribution {
  const byCategory = Object.fromEntries(CARD_CATEGORIES.map((c) => [c, 0])) as Record<CardCategory, number>;
  const byKind: Partial<Record<CardKind, number>> = {};
  let pendulum = 0;
  for (const id of ids) {
    const c = classifyCard(infoOf(id)?.frameType);
    byCategory[c.category]++;
    byKind[c.kind] = (byKind[c.kind] ?? 0) + 1;
    if (c.pendulum) pendulum++;
  }
  return { total: ids.length, byCategory, byKind, pendulum };
}

export function deckDistribution(deck: Deck, infoOf: InfoLookup): Record<DeckSection, SectionDistribution> {
  return Object.fromEntries(DECK_SECTIONS.map((s) => [s, sectionDistribution(deck[s], infoOf)])) as Record<
    DeckSection,
    SectionDistribution
  >;
}
