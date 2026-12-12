import { HAND_SIZE, shuffle, splitHand } from './test-hand';

describe('shuffle', () => {
  it('keeps every card and leaves the input alone', () => {
    const deck = ['1', '1', '2', '3', '4', '5', '6'];
    const out = shuffle(deck);
    expect([...out].sort()).toEqual([...deck].sort());
    expect(deck).toEqual(['1', '1', '2', '3', '4', '5', '6']);
  });

  it('uses the random source (Fisher-Yates)', () => {
    // random() = 0 always swaps with the first slot
    expect(shuffle(['a', 'b', 'c'], () => 0)).toEqual(['b', 'c', 'a']);
    // random() close to 1 never moves anything
    expect(shuffle(['a', 'b', 'c'], () => 0.999)).toEqual(['a', 'b', 'c']);
  });

  it('gives different orders over many shuffles', () => {
    const deck = Array.from({ length: 40 }, (_, i) => String(i));
    const firsts = new Set(Array.from({ length: 50 }, () => shuffle(deck)[0]));
    expect(firsts.size).toBeGreaterThan(5);
  });
});

describe('splitHand', () => {
  const shuffled = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  it('takes the top cards as the hand', () => {
    expect(splitHand(shuffled, HAND_SIZE)).toEqual({ hand: ['a', 'b', 'c', 'd', 'e'], rest: ['f', 'g'] });
    expect(splitHand(shuffled, HAND_SIZE + 1)).toEqual({ hand: ['a', 'b', 'c', 'd', 'e', 'f'], rest: ['g'] });
  });

  it('stops at the deck size', () => {
    expect(splitHand(['a', 'b'], 5)).toEqual({ hand: ['a', 'b'], rest: [] });
    expect(splitHand(shuffled, 0)).toEqual({ hand: [], rest: shuffled });
  });
});
