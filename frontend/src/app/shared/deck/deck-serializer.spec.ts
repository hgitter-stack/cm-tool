import { parseYdk, parseYdke } from './deck-parser';
import { toYdk, toYdke } from './deck-serializer';

const deck = { main: ['14558127', '14558127', '23434538'], extra: ['86066372'], side: [] as string[] };

describe('deck-serializer', () => {
  it('round-trips .ydk through the parser', () => {
    const text = toYdk(deck);
    expect(text.startsWith('#created by cm-tool\n#main\n14558127')).toBe(true);
    expect(parseYdk(text, 'x')).toEqual({ ...deck, name: 'x' });
  });

  it('round-trips ydke through the parser, including large passcodes and empty sections', () => {
    const big = { main: ['4294967295', '1'], extra: [], side: ['89631139'] };
    expect(parseYdke(toYdke(deck))).toEqual({ ...deck, name: 'ydke-Deck' });
    expect(parseYdke(toYdke(big))).toEqual({ ...big, name: 'ydke-Deck' });
  });
});
