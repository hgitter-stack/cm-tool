import { CardInfo, Deck } from './deck.model';
import { deckDistribution, sectionDistribution } from './deck-distribution';

const card = (frameType: string): CardInfo => ({ name: frameType, type: '', frameType });
const db: Record<string, CardInfo> = {
  n: card('normal'),
  e: card('effect'),
  p: card('effect_pendulum'),
  s: card('spell'),
  t: card('trap'),
  x: card('xyz'),
  xp: card('xyz_pendulum'),
  l: card('link'),
};
const infoOf = (id: string) => db[id];

describe('sectionDistribution', () => {
  it('counts copies by category and kind', () => {
    expect(sectionDistribution(['e', 'e', 'e', 'n', 'p', 's', 's', 't'], infoOf)).toEqual({
      total: 8,
      byCategory: { monster: 5, spell: 2, trap: 1, other: 0 },
      byKind: { effect: 3, normal: 1, pendulum: 1, spell: 2, trap: 1 },
      pendulum: 1,
    });
  });

  it('counts cards without data as unknown / other', () => {
    expect(sectionDistribution(['e', '404', '404'], infoOf)).toMatchObject({
      total: 3,
      byCategory: { monster: 1, other: 2 },
      byKind: { effect: 1, unknown: 2 },
    });
  });

  it('counts extra-deck pendulums in their frame and as pendulum', () => {
    expect(sectionDistribution(['xp', 'x'], infoOf)).toMatchObject({ byKind: { xyz: 2 }, pendulum: 1 });
  });

  it('is all zeros for an empty section', () => {
    expect(sectionDistribution([], infoOf)).toEqual({
      total: 0,
      byCategory: { monster: 0, spell: 0, trap: 0, other: 0 },
      byKind: {},
      pendulum: 0,
    });
  });
});

describe('deckDistribution', () => {
  it('computes each section separately', () => {
    const deck: Deck = { name: 'd', main: ['e', 's'], extra: ['x', 'l'], side: ['t'] };
    const d = deckDistribution(deck, infoOf);
    expect(d.main.byCategory).toMatchObject({ monster: 1, spell: 1 });
    expect(d.extra.byKind).toEqual({ xyz: 1, link: 1 });
    expect(d.side.total).toBe(1);
  });
});
