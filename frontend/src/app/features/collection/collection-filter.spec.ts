import { FilterableRow, filterRows, kindFilterOf } from './collection-filter';

const r = (id: string, name: string | undefined, kind: FilterableRow['kind'], count = 1, addedAt = '2026-01-0' + id): FilterableRow => ({ id, name, kind, count, addedAt });
const rows = [
  r('1', 'Dark Magician', 'normal', 2),
  r('2', 'Pot of Greed', 'spell', 3),
  r('3', 'Mirror Force', 'trap', 1),
  r('4', 'Accesscode Talker', 'link', 1),
  r('5', undefined, 'unknown', 5),
];
const ids = (x: FilterableRow[]) => x.map((y) => y.id);

describe('collection filter', () => {
  it('maps kinds to chips', () => {
    expect(['normal', 'pendulum', 'xyz', 'spell', 'trap', 'token'].map((k) => kindFilterOf(k as never))).toEqual(['monster', 'monster', 'extra', 'spell', 'trap', null]);
  });

  it('sorts by name with unknown last, by count, by newest', () => {
    expect(ids(filterRows(rows, '', [], 'name'))).toEqual(['4', '1', '3', '2', '5']);
    expect(ids(filterRows(rows, '', [], 'count'))).toEqual(['5', '2', '1', '4', '3']);
    expect(ids(filterRows(rows, '', [], 'added'))).toEqual(['5', '4', '3', '2', '1']);
  });

  it('filters by text and by type chips', () => {
    expect(ids(filterRows(rows, ' MAG ', [], 'name'))).toEqual(['1']);
    expect(ids(filterRows(rows, '', ['spell', 'extra'], 'name'))).toEqual(['4', '2']);
    expect(ids(filterRows(rows, '5', [], 'name'))).toEqual(['5']); // unknown cards match their passcode
    expect(ids(filterRows([...rows, { ...r('6', 'Pot of Greed', 'spell'), nameDe: 'Topf der Gier' }], 'topf', [], 'name'))).toEqual(['6']);
  });

  it('does not change the input', () => {
    const copy = [...rows];
    filterRows(rows, '', [], 'count');
    expect(rows).toEqual(copy);
  });
});
