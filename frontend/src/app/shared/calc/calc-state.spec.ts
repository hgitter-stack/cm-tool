import { buildCategories, calcStorageKey, defaultState, evaluate, readCalcState } from './calc-state';

describe('calc state', () => {
  it('starts with a Starter group and "at least 1 Starter"', () => {
    const s = defaultState();
    expect(s.drawn).toBe(5);
    expect(s.groups.map((g) => g.name)).toEqual(['Starter']);
    expect(s.blocks).toEqual([[{ groupId: s.groups[0].id, op: 'min', count: 1 }]]);
  });

  it('reads stored values and drops broken parts', () => {
    const s = readCalcState({
      drawn: 99,
      deckSize: 41,
      groups: [
        { id: 'a', name: 'Starter', cards: ['1', 'x', '1'], manual: null, chartMin: 1 },
        { id: 'a', name: 'dup' },
        'junk',
      ],
      blocks: [[{ groupId: 'a', op: 'min', count: 1 }, { groupId: 'zz', op: 'min', count: 1 }], [{ groupId: 'a', op: 'nope', count: 1 }]],
    });
    expect(s).toEqual({
      drawn: 10,
      deckSize: 41,
      groups: [{ id: 'a', name: 'Starter', cards: ['1'], manual: null, chartMin: 1 }],
      blocks: [[{ groupId: 'a', op: 'min', count: 1 }]],
    });
    expect(readCalcState('x')).toBeNull();
    expect(readCalcState(null)).toBeNull();
  });

  it('puts shared cards into their own category and typed counts apart', () => {
    const groups = [
      { id: 'a', name: 'A', cards: ['1', '2'], manual: null, chartMin: 1 },
      { id: 'b', name: 'B', cards: ['2', '3'], manual: null, chartMin: 1 },
      { id: 'c', name: 'C', cards: ['1'], manual: 4, chartMin: 1 },
    ];
    const cats = buildCategories(['1', '1', '2', '2', '2', '3', '9'], groups);
    expect(cats).toEqual([
      { size: 4, groups: [2] },
      { size: 2, groups: [0] },
      { size: 3, groups: [0, 1] },
      { size: 1, groups: [1] },
    ]);
  });

  it('evaluates a deck with group sizes, distributions and the total', () => {
    const main = [...Array(12).fill('1'), ...Array(28).fill('9')];
    const s = defaultState();
    s.groups[0].cards = ['1'];
    const r = evaluate(s, main);
    expect(r.deckSize).toBe(40);
    expect(r.groupSizes).toEqual([12]);
    expect(r.distributions[0].length).toBe(6);
    expect(r.atLeast[0]).toBeCloseTo(0.85064, 4);
    expect(r.total).toBeCloseTo(0.85064, 4);
  });

  it('works without a deck from typed numbers', () => {
    const s = { ...defaultState(), deckSize: null };
    s.groups[0].manual = 3;
    const r = evaluate(s, []);
    expect(r.deckSize).toBe(40);
    expect(r.total).toBeCloseTo(0.33755, 4);
  });

  it('keys saved decks by id and others by their cards', () => {
    const deck = { name: 'x', main: ['1'], extra: [], side: [] };
    expect(calcStorageKey(deck, 'abc')).toBe('cmCalc:saved:abc');
    expect(calcStorageKey(null)).toBe('cmCalc:manual');
    expect(calcStorageKey(deck)).toMatch(/^cmCalc:[0-9a-z]+$/);
    expect(calcStorageKey(deck)).not.toBe(calcStorageKey({ ...deck, main: ['2'] }));
  });
});
