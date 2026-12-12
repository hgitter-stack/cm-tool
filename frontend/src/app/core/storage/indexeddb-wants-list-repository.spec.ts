import 'fake-indexeddb/auto';
import { WantsList } from '../../shared/wants/wants-list.model';
import { IndexedDbWantsListRepository } from './indexeddb-wants-list-repository';

const list = (id: string): WantsList => ({
  id,
  name: id,
  items: [{ cardId: '1', qty: 2, checked: 1, done: 0, manual: true }],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  schemaVersion: 1,
});

describe('IndexedDbWantsListRepository', () => {
  let n = 0;
  const repo = () => new IndexedDbWantsListRepository('wants-test-' + n++);

  it('saves, lists, gets and deletes', async () => {
    const r = repo();
    await r.save(list('a'));
    await r.save(list('b'));
    expect((await r.list()).map((l) => l.id).sort()).toEqual(['a', 'b']);
    expect(await r.get('a')).toEqual(list('a'));
    await r.delete('a');
    expect(await r.get('a')).toBeUndefined();
  });
});
