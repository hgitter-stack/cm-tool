import { Deck } from '../deck/deck.model';
import { cardmarketWants } from './cardmarket-wants';
import { ExportInput } from './export-format';

const names: Record<string, string> = { a: 'Ash Blossom', a2: 'Ash Blossom', b: 'Branded Fusion', c: 'Called by the Grave', x: 'Accesscode Talker' };
const deck: Deck = { name: 'd', main: ['a', 'b', 'a', '404'], extra: ['x'], side: ['a2', 'c'] };
const render = (over: Partial<ExportInput>) =>
  cardmarketWants.render({ deck, sections: ['main', 'extra', 'side'], merge: true, nameOf: (id) => names[id], ...over });

describe('cardmarketWants', () => {
  it('merges duplicates across sections, including alternate artworks', () => {
    expect(render({})).toBe('3 Ash Blossom\n1 Branded Fusion\n1 Accesscode Talker\n1 Called by the Grave');
  });

  it('lists each section separately when merge is off', () => {
    expect(render({ merge: false })).toBe(
      '2 Ash Blossom\n1 Branded Fusion\n1 Accesscode Talker\n1 Ash Blossom\n1 Called by the Grave',
    );
  });

  it('only includes the chosen sections', () => {
    expect(render({ sections: ['extra'] })).toBe('1 Accesscode Talker');
    expect(render({ sections: ['main', 'extra'] })).toBe('2 Ash Blossom\n1 Branded Fusion\n1 Accesscode Talker');
  });

  it('leaves out unknown cards', () => {
    expect(render({ sections: ['main'] })).not.toContain('404');
  });

  it('returns an empty string when nothing is selected or known', () => {
    expect(render({ sections: [] })).toBe('');
    expect(render({ nameOf: () => undefined })).toBe('');
  });
});
