import 'fake-indexeddb/auto';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { IndexedDbDeckRepository } from './indexeddb-deck-repository';

const deck = (id: string, name = id): SavedDeck => ({
  id,
  name,
  tags: [],
  main: ['1'],
  extra: [],
  side: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  schemaVersion: 1,
});

describe('IndexedDbDeckRepository', () => {
  let n = 0;
  const repo = () => new IndexedDbDeckRepository('test-' + n++);

  it('saves, lists, gets, overwrites and deletes', async () => {
    const r = repo();
    expect(await r.list()).toEqual([]);
    await r.save(deck('a'));
    await r.save(deck('b'));
    await r.save(deck('a', 'renamed'));
    expect((await r.list()).map((d) => d.name).sort()).toEqual(['b', 'renamed']);
    expect(await r.get('a')).toEqual(deck('a', 'renamed'));
    await r.delete('a');
    expect(await r.get('a')).toBeUndefined();
    expect(await r.list()).toHaveLength(1);
  });

  it('keeps data across instances with the same name', async () => {
    const name = 'shared-' + n++;
    await new IndexedDbDeckRepository(name).save(deck('x'));
    expect(await new IndexedDbDeckRepository(name).get('x')).toEqual(deck('x'));
  });
});

describe('openCmToolDb', () => {
  it('creates all stores', async () => {
    const { openCmToolDb } = await import('./db');
    const db = await openCmToolDb('stores-test');
    expect([...db.objectStoreNames].sort()).toEqual(['collection', 'savedDecks', 'wantsLists']);
    db.close();
  });

  it('upgrades a version 2 database and keeps its data', async () => {
    const { openDB } = await import('idb');
    const { openCmToolDb } = await import('./db');
    const old = await openDB('upgrade-v2', 2, {
      upgrade(db) {
        db.createObjectStore('savedDecks', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
        db.createObjectStore('collection', { keyPath: 'cardId' });
      },
    });
    await old.put('savedDecks', deck('keep'));
    old.close();
    const db = await openCmToolDb('upgrade-v2');
    expect([...db.objectStoreNames]).toContain('wantsLists');
    expect(await db.get('savedDecks', 'keep')).toEqual(deck('keep'));
    db.close();
  });
});
