import { CardKind, categoryOf } from '../../shared/deck/card-type';

export type CollectionKindFilter = 'monster' | 'spell' | 'trap' | 'extra';
export type CollectionSort = 'name' | 'count' | 'added';
export type CollectionView = 'list' | 'grid';

const EXTRA: ReadonlySet<CardKind> = new Set(['fusion', 'synchro', 'xyz', 'link']);

/** Which type chip a card belongs to; tokens, skills and unknown cards to none. */
export function kindFilterOf(kind: CardKind): CollectionKindFilter | null {
  if (EXTRA.has(kind)) return 'extra';
  const c = categoryOf(kind);
  return c === 'other' ? null : c;
}

export interface FilterableRow {
  id: string;
  name: string | undefined;
  /** German name, if known; the text filter matches it too. */
  nameDe?: string;
  kind: CardKind;
  count: number;
  addedAt: string;
}

/** Text filter on the English or German name, type chips (none = all), then sort. Unknown names sort last by id. */
export function filterRows<T extends FilterableRow>(rows: readonly T[], query: string, kinds: readonly CollectionKindFilter[], sort: CollectionSort): T[] {
  const q = query.trim().toLowerCase();
  const byName = (a: T, b: T) =>
    (a.name ?? '￿' + a.id).localeCompare(b.name ?? '￿' + b.id, 'en', { sensitivity: 'base' });
  const cmp: Record<CollectionSort, (a: T, b: T) => number> = {
    name: byName,
    count: (a, b) => b.count - a.count || byName(a, b),
    added: (a, b) => b.addedAt.localeCompare(a.addedAt) || byName(a, b),
  };
  return rows
    .filter((r) => !q || (r.name ?? r.id).toLowerCase().includes(q) || !!r.nameDe?.toLowerCase().includes(q))
    .filter((r) => !kinds.length || kinds.includes(kindFilterOf(r.kind)!))
    .sort(cmp[sort]);
}
