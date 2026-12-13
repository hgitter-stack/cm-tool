import { Deck } from './deck.model';
import { addCard, changeCount, isExtraDeckCard, moveCard, removeCard, validateDeck } from './deck-edit';

const deck: Deck = { name: 'd', main: ['1', '2', '1', '3'], extra: ['9'], side: [] };

describe('deck-edit', () => {
  it('detects extra deck frames', () => {
    for (const f of ['fusion', 'synchro', 'xyz', 'link', 'xyz_pendulum', 'synchro_pendulum', 'fusion_pendulum']) expect(isExtraDeckCard(f)).toBe(true);
    for (const f of ['effect', 'normal', 'ritual', 'effect_pendulum', 'spell', 'trap', undefined]) expect(isExtraDeckCard(f)).toBe(false);
  });

  it('adds after the last copy and appends new cards, without touching the input', () => {
    expect(addCard(deck, 'main', '1').main).toEqual(['1', '2', '1', '1', '3']);
    expect(addCard(deck, 'side', '4').side).toEqual(['4']);
    expect(deck.main).toEqual(['1', '2', '1', '3']);
  });

  it('changes counts both ways and stops at zero', () => {
    expect(changeCount(deck, 'main', '1', 2).main).toEqual(['1', '2', '1', '1', '1', '3']);
    expect(changeCount(deck, 'main', '1', -1).main).toEqual(['1', '2', '3']);
    expect(changeCount(deck, 'main', '1', -5).main).toEqual(['2', '3']);
    expect(changeCount(deck, 'main', '7', -1).main).toEqual(deck.main);
  });

  it('removes all copies from one section', () => {
    expect(removeCard(deck, 'main', '1')).toEqual({ ...deck, main: ['2', '3'] });
  });

  it('moves one copy between sections', () => {
    const m = moveCard(deck, 'main', 'side', '1');
    expect(m.main).toEqual(['1', '2', '3']);
    expect(m.side).toEqual(['1']);
    expect(moveCard(deck, 'side', 'main', '1')).toBe(deck);
  });

  it('warns about sizes and copies (by name, over all sections)', () => {
    const names: Record<string, string> = { '1': 'Ash', '11': 'Ash' };
    const d: Deck = { name: 'x', main: ['1', '1', '11'], extra: Array(16).fill('9'), side: ['1'] };
    expect(validateDeck(d, (id) => names[id])).toEqual([
      { section: 'main', text: 'Main Deck: 3 Karten, nötig sind mindestens 40.' },
      { section: 'extra', text: 'Extra Deck: 16 Karten, erlaubt sind höchstens 15.' },
      { id: '1', text: 'Ash: 4 Exemplare, erlaubt sind höchstens 3.' },
      { id: '9', text: '9: 16 Exemplare, erlaubt sind höchstens 3.' },
    ]);
    const ok: Deck = { name: 'ok', main: Array.from({ length: 40 }, (_, i) => String(i)), extra: [], side: [] };
    expect(validateDeck(ok, () => undefined)).toEqual([]);
  });

  it('applies TCG banlist limits instead of 3', () => {
    const d: Deck = { name: 'b', main: [...Array.from({ length: 40 }, (_, i) => 'x' + i), 'f', 'l', 'l', 's', 's', 's', 'n', 'n', 'n'], extra: [], side: [] };
    const ban: Record<string, string> = { f: 'Forbidden', l: 'Limited', s: 'Semi-Limited' };
    expect(validateDeck(d, (id) => id, undefined, (id) => ban[id])).toEqual([
      { id: 'f', text: 'f: 1× im Deck, die Karte ist verboten (TCG).' },
      { id: 'l', text: 'l: 2 Exemplare, limitiert (TCG) erlaubt höchstens 1.' },
      { id: 's', text: 's: 3 Exemplare, semi-limitiert (TCG) erlaubt höchstens 2.' },
    ]);
  });
});
