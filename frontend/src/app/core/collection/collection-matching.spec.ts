import { Deck } from '../../shared/deck/deck.model';
import { missingBySection, ownedCountFor } from './collection-matching';

// '11' is an alternate artwork of '1'
const canonical = (id: string) => (id === '11' ? '1' : id);
const deck = (main: string[], extra: string[] = [], side: string[] = []): Deck => ({ name: 'd', main, extra, side });
const owned = (o: Record<string, number>) => new Map(Object.entries(o));

describe('missingBySection', () => {
  it('returns the whole deck for an empty collection', () => {
    const d = deck(['1', '2'], ['3'], ['2']);
    expect(missingBySection(d, owned({}), canonical)).toEqual({ main: ['1', '2'], extra: ['3'], side: ['2'] });
  });

  it('uses owned copies in Main first, then Extra, then Side', () => {
    const d = deck(['1', '1', '1'], [], ['1']);
    expect(missingBySection(d, owned({ '1': 3 }), canonical)).toEqual({ main: [], extra: [], side: ['1'] });
    expect(missingBySection(d, owned({ '1': 2 }), canonical)).toEqual({ main: ['1'], extra: [], side: ['1'] });
  });

  it('matches alternate artworks and keeps the deck artwork in the result', () => {
    const d = deck(['11', '1', '11']);
    expect(missingBySection(d, owned({ '1': 2 }), canonical)).toEqual({ main: ['11'], extra: [], side: [] });
  });

  it('never goes below 0 when more is owned than needed', () => {
    expect(missingBySection(deck(['1'], ['5']), owned({ '1': 9, '5': 0 }), canonical)).toEqual({ main: [], extra: ['5'], side: [] });
  });

  it('does not change the input', () => {
    const o = owned({ '1': 1 });
    missingBySection(deck(['1']), o, canonical);
    expect(o.get('1')).toBe(1);
  });
});

describe('ownedCountFor', () => {
  it('counts needed copies over all sections and artworks, with copies owned', () => {
    const r = ownedCountFor(deck(['1', '11'], ['3'], ['1', '2']), owned({ '1': 2, '2': 5 }), canonical);
    expect(Object.fromEntries(r)).toEqual({
      '1': { needed: 3, owned: 2 },
      '3': { needed: 1, owned: 0 },
      '2': { needed: 1, owned: 5 },
    });
  });

  it('is empty for an empty deck', () => {
    expect(ownedCountFor(deck([]), owned({ '1': 1 }), canonical).size).toBe(0);
  });
});
