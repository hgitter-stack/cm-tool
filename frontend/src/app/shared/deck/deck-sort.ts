import { CARD_KINDS, CardKind } from './card-type';

/** How the Wants tab lists the cards of a section. Display only: the deck keeps its own order. */
export type DeckOrder = 'deck' | 'type' | 'name';
export const DECK_ORDERS: readonly DeckOrder[] = ['deck', 'type', 'name'];

export interface RowGroup<T> {
  /** null when the order has no groups. */
  label: string | null;
  qty: number;
  rows: T[];
}

/** Group headings for "Nach Typ", in CARD_KINDS order: monsters (main frames, then extra mechanics), spells, traps, rest. */
const GROUP_LABELS: Record<CardKind, string> = {
  normal: 'Normale Monster', effect: 'Effektmonster', ritual: 'Ritualmonster', pendulum: 'Pendelmonster',
  fusion: 'Fusion', synchro: 'Synchro', xyz: 'Xyz', link: 'Link', spell: 'Zauber', trap: 'Fallen',
  token: 'Spielmarken', skill: 'Skills', unknown: 'Unbekannt',
};

/** By name A–Z; cards without a name go last, in deck order. */
const byName = <T extends { name?: string }>(a: T, b: T) =>
  a.name === undefined || b.name === undefined
    ? Number(a.name === undefined) - Number(b.name === undefined)
    : a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });

export function groupRows<T extends { name?: string; kind: CardKind; qty: number }>(rows: readonly T[], order: DeckOrder): RowGroup<T>[] {
  const qty = (list: readonly T[]) => list.reduce((n, r) => n + r.qty, 0);
  if (order === 'deck') return [{ label: null, qty: qty(rows), rows: [...rows] }];
  if (order === 'name') return [{ label: null, qty: qty(rows), rows: [...rows].sort(byName) }];
  return CARD_KINDS.map((k) => rows.filter((r) => r.kind === k).sort(byName))
    .map((list, i) => ({ label: GROUP_LABELS[CARD_KINDS[i]], qty: qty(list), rows: list }))
    .filter((g) => g.rows.length);
}
