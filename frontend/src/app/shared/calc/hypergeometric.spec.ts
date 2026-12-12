import { Condition, atLeast, binom, handProbability, hitDistribution } from './hypergeometric';

/** All hands of size k from the cards 0..n-1, for checking against brute force. */
function* hands(n: number, k: number, start = 0, acc: number[] = []): Generator<number[]> {
  if (acc.length === k) {
    yield acc;
    return;
  }
  for (let i = start; i < n; i++) yield* hands(n, k, i + 1, [...acc, i]);
}

describe('hypergeometric', () => {
  it('computes binomial coefficients', () => {
    expect(binom(5, 2)).toBe(10);
    expect(binom(40, 5)).toBe(658008);
    expect(binom(3, 4)).toBe(0);
    expect(binom(3, -1)).toBe(0);
  });

  it('gives the classic opening odds', () => {
    expect(atLeast(hitDistribution(40, 3, 5), 1)).toBeCloseTo(0.33755, 4);
    expect(atLeast(hitDistribution(40, 3, 6), 1)).toBeCloseTo(0.39433, 4);
    expect(atLeast(hitDistribution(40, 12, 5), 1)).toBeCloseTo(0.85064, 4);
  });

  it('has a distribution that sums to 1 and stops at the number of copies', () => {
    const d = hitDistribution(40, 3, 5);
    expect(d.length).toBe(4);
    expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(hitDistribution(40, 12, 5).length).toBe(6);
  });

  it('matches the single distribution for one condition', () => {
    const p = handProbability(40, 5, [{ size: 12, groups: [0] }], [[{ group: 0, op: 'min', count: 2 }]], 1);
    expect(p).toBeCloseTo(atLeast(hitDistribution(40, 12, 5), 2), 10);
  });

  it('returns null without conditions', () => {
    expect(handProbability(40, 5, [{ size: 3, groups: [0] }], [[], []], 1)).toBeNull();
  });

  it('matches brute force for AND, OR, overlap, at most and exactly', () => {
    // 12 cards: 0-2 only group A, 3-4 in A and B, 5-7 only B, 8-11 rest
    const groupsOf = (c: number) => (c <= 2 ? [0] : c <= 4 ? [0, 1] : c <= 7 ? [1] : []);
    const categories = [
      { size: 3, groups: [0] },
      { size: 2, groups: [0, 1] },
      { size: 3, groups: [1] },
    ];
    const blocks: Condition[][] = [
      [
        { group: 0, op: 'min', count: 1 },
        { group: 1, op: 'min', count: 1 },
      ],
      [{ group: 0, op: 'exact', count: 3 }],
      [
        { group: 1, op: 'max', count: 0 },
        { group: 0, op: 'min', count: 2 },
      ],
    ];
    let good = 0;
    let all = 0;
    for (const h of hands(12, 5)) {
      all++;
      const hits = [0, 0];
      for (const c of h) for (const g of groupsOf(c)) hits[g]++;
      const ok = (c: Condition) => (c.op === 'min' ? hits[c.group] >= c.count : c.op === 'max' ? hits[c.group] <= c.count : hits[c.group] === c.count);
      if (blocks.some((b) => b.every(ok))) good++;
    }
    expect(handProbability(12, 5, categories, blocks, 2)).toBeCloseTo(good / all, 10);
  });

  it('grows the deck if the groups hold more cards than the deck size', () => {
    expect(handProbability(3, 5, [{ size: 5, groups: [0] }], [[{ group: 0, op: 'min', count: 1 }]], 1)).toBe(1);
  });
});
