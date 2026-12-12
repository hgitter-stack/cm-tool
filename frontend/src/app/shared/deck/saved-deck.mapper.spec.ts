import { Deck } from './deck.model';
import { normalizeTags, sameCards, toDeck, toSavedDeck } from './saved-deck.mapper';

const deck: Deck = { name: 'Snake-Eye.ydk', main: ['1', '1', '2'], extra: ['3'], side: [] };

describe('saved-deck.mapper', () => {
  it('normalizes tags', () => {
    expect(normalizeTags([' Fire ', 'fire', '', 'TCG', '  '])).toEqual(['Fire', 'TCG']);
  });

  it('maps a deck to a saved deck and back', () => {
    const saved = toSavedDeck(deck, { id: 'a', name: ' Snake-Eye ', tags: ['x', 'X'], createdAt: '2026-01-01T00:00:00.000Z' });
    expect(saved).toEqual({
      id: 'a',
      name: 'Snake-Eye',
      tags: ['x'],
      main: ['1', '1', '2'],
      extra: ['3'],
      side: [],
      coverCardId: '1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      schemaVersion: 1,
    });
    saved.main.push('9'); // copies, not shared arrays
    expect(deck.main).toHaveLength(3);
    expect(toDeck(saved)).toEqual({ name: 'Snake-Eye', main: ['1', '1', '2', '9'], extra: ['3'], side: [] });
  });

  it('compares cards per section and order', () => {
    expect(sameCards(deck, { ...deck, main: [...deck.main] })).toBe(true);
    expect(sameCards(deck, { ...deck, main: ['1', '2', '1'] })).toBe(false);
    expect(sameCards(deck, { ...deck, side: ['3'] })).toBe(false);
  });
});
