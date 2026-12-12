import { countCards } from './deck-count';

const names: Record<string, string> = { '1': 'Dark Magician', '2': 'Dark Magician', '3': 'Ash Blossom' };
const nameOf = (id: string) => names[id];

describe('countCards', () => {
  it('counts by name in order of first appearance', () => {
    expect(countCards(['3', '1', '3', '3'], nameOf)).toEqual([
      { id: '3', name: 'Ash Blossom', qty: 3 },
      { id: '1', name: 'Dark Magician', qty: 1 },
    ]);
  });

  it('merges alternate artworks with the same name', () => {
    expect(countCards(['1', '2'], nameOf)).toEqual([{ id: '1', name: 'Dark Magician', qty: 2 }]);
  });

  it('counts unknown cards per passcode', () => {
    expect(countCards(['9', '8', '9'], nameOf)).toEqual([
      { id: '9', name: undefined, qty: 2 },
      { id: '8', name: undefined, qty: 1 },
    ]);
  });

  it('treats an empty name as unknown', () => {
    expect(countCards(['5'], () => '')).toEqual([{ id: '5', name: undefined, qty: 1 }]);
  });

  it('returns [] for no cards', () => {
    expect(countCards([], nameOf)).toEqual([]);
  });
});
