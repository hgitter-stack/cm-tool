import { NameLookup } from './deck.model';

export interface CardCount {
  /** First passcode seen for this entry. */
  id: string;
  /** undefined if the name is unknown. */
  name: string | undefined;
  qty: number;
}

/**
 * Counts cards in order of first appearance. Known cards are grouped by name
 * (so alternate artworks merge), unknown ones by passcode.
 */
export function countCards(ids: readonly string[], nameOf: NameLookup): CardCount[] {
  const byKey = new Map<string, CardCount>();
  for (const id of ids) {
    const name = nameOf(id) || undefined;
    const key = name === undefined ? 'id:' + id : 'name:' + name;
    const hit = byKey.get(key);
    if (hit) hit.qty++;
    else byKey.set(key, { id, name, qty: 1 });
  }
  return [...byKey.values()];
}
