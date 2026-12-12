/** Binomial coefficient as a float; 0 outside 0..n. Exact enough for deck sizes (C(60, 10) ≈ 7.5e10). */
export function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** Chance of exactly 0, 1, … min(drawn, copies) copies in a hand of `drawn` cards from `deckSize` cards. */
export function hitDistribution(deckSize: number, copies: number, drawn: number): number[] {
  const total = binom(deckSize, drawn);
  const out: number[] = [];
  for (let k = 0; k <= Math.min(drawn, copies); k++) out.push(total ? (binom(copies, k) * binom(deckSize - copies, drawn - k)) / total : 0);
  return out;
}

/** Chance of at least `k` hits, from a distribution of hitDistribution. */
export function atLeast(dist: readonly number[], k: number): number {
  let p = 0;
  for (let i = Math.max(0, k); i < dist.length; i++) p += dist[i];
  return Math.min(1, p);
}

export type CondOp = 'min' | 'max' | 'exact';

/** "group has at least / at most / exactly `count` cards in the hand"; group is an index. */
export interface Condition {
  group: number;
  op: CondOp;
  count: number;
}

/** Cards that belong to exactly these groups (by index). A card can be in several groups. */
export interface Category {
  size: number;
  groups: readonly number[];
}

function holds(c: Condition, hits: readonly number[]): boolean {
  const h = hits[c.group] ?? 0;
  return c.op === 'min' ? h >= c.count : c.op === 'max' ? h <= c.count : h === c.count;
}

/**
 * Exact chance (multivariate hypergeometric) that a hand of `drawn` cards meets the conditions:
 * all conditions in a block (AND), any of the blocks (OR). Empty blocks are ignored; null if no condition is left.
 * Cards in no category fill the rest of the deck.
 */
export function handProbability(
  deckSize: number,
  drawn: number,
  categories: readonly Category[],
  blocks: readonly (readonly Condition[])[],
  groupCount: number,
): number | null {
  const used = blocks.filter((b) => b.length);
  if (!used.length) return null;
  const cats = categories.filter((c) => c.size > 0);
  const inCats = cats.reduce((s, c) => s + c.size, 0);
  const n = Math.max(deckSize, inCats);
  const rest = n - inCats;
  const d = Math.max(0, Math.min(drawn, n));
  const total = binom(n, d);
  if (!total) return 0;
  const hits = new Array<number>(groupCount).fill(0);
  let p = 0;
  const walk = (i: number, left: number, weight: number): void => {
    if (i === cats.length) {
      if (left > rest) return;
      if (used.some((b) => b.every((c) => holds(c, hits)))) p += weight * binom(rest, left);
      return;
    }
    const cat = cats[i];
    for (let x = 0; x <= Math.min(cat.size, left); x++) {
      for (const g of cat.groups) hits[g] += x;
      walk(i + 1, left - x, weight * binom(cat.size, x));
      for (const g of cat.groups) hits[g] -= x;
    }
  };
  walk(0, d, 1);
  return Math.min(1, p / total);
}
