import { CardKind } from './card-type';
import { groupRows } from './deck-sort';

const r = (name: string | undefined, kind: CardKind, qty = 1) => ({ name, kind, qty });
const rows = [r('Zeus', 'xyz'), r('Raigeki', 'spell', 2), r(undefined, 'unknown'), r('Ash', 'effect', 3), r('Abyss', 'xyz'), r('Mirror Force', 'trap'), r('Dark Magician', 'normal'), r('Lyrilusc', 'pendulum')];
const names = (g: { rows: { name?: string }[] }) => g.rows.map((x) => x.name ?? '?');

describe('groupRows', () => {
  it('keeps deck order', () => {
    const [g] = groupRows(rows, 'deck');
    expect(g.label).toBeNull();
    expect(names(g)).toEqual(['Zeus', 'Raigeki', '?', 'Ash', 'Abyss', 'Mirror Force', 'Dark Magician', 'Lyrilusc']);
    expect(g.qty).toBe(11);
  });

  it('sorts by name with unknown cards last', () => {
    expect(names(groupRows(rows, 'name')[0])).toEqual(['Abyss', 'Ash', 'Dark Magician', 'Lyrilusc', 'Mirror Force', 'Raigeki', 'Zeus', '?']);
  });

  it('groups by type: monsters by frame, extra mechanics, spells, traps, unknown last; A–Z inside', () => {
    const g = groupRows(rows, 'type');
    expect(g.map((x) => [x.label, x.qty, names(x).join(',')])).toEqual([
      ['Normale Monster', 1, 'Dark Magician'],
      ['Effektmonster', 3, 'Ash'],
      ['Pendelmonster', 1, 'Lyrilusc'],
      ['Xyz', 2, 'Abyss,Zeus'],
      ['Zauber', 2, 'Raigeki'],
      ['Fallen', 1, 'Mirror Force'],
      ['Unbekannt', 1, '?'],
    ]);
  });
});
