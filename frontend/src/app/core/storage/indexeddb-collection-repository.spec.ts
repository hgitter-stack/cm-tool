import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { CollectionEntry } from '../collection/collection.model';
import { IndexedDbCollectionRepository } from './indexeddb-collection-repository';

const e = (cardId: string, count = 1): CollectionEntry => ({
  cardId,
  count,
  addedAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

describe('IndexedDbCollectionRepository', () => {
  let n = 0;
  const repo = () => new IndexedDbCollectionRepository('coll-test-' + n++);

  it('upserts, lists and removes', async () => {
    const r = repo();
    expect(await r.getAll()).toEqual([]);
    await r.upsert(e('1'));
    await r.upsert(e('2'));
    await r.upsert(e('1', 3));
    expect((await r.getAll()).sort((a, b) => a.cardId.localeCompare(b.cardId))).toEqual([e('1', 3), e('2')]);
    await r.remove('1');
    expect(await r.getAll()).toEqual([e('2')]);
  });

  it('replaces everything at once', async () => {
    const r = repo();
    await r.upsert(e('1'));
    await r.replaceAll([e('7', 2), e('8')]);
    expect((await r.getAll()).map((x) => x.cardId).sort()).toEqual(['7', '8']);
    await r.replaceAll([]);
    expect(await r.getAll()).toEqual([]);
  });

  it('adds its store to a v1 database from the old deck repository, keeping the decks', async () => {
    const name = 'coll-old-v1-' + n++;
    const old = await openDB(name, 1, { upgrade: (db) => void db.createObjectStore('savedDecks', { keyPath: 'id' }) });
    await old.put('savedDecks', { id: 'd1' });
    old.close();
    const r = new IndexedDbCollectionRepository(name);
    await r.upsert(e('1'));
    expect(await r.getAll()).toEqual([e('1')]);
    const { IndexedDbDeckRepository } = await import('./indexeddb-deck-repository');
    expect((await new IndexedDbDeckRepository(name).list()).map((d) => d.id)).toEqual(['d1']);
  });

  it('shares the database with saved decks', async () => {
    const name = 'coll-shared-' + n++;
    await new IndexedDbCollectionRepository(name).upsert(e('5'));
    const { IndexedDbDeckRepository } = await import('./indexeddb-deck-repository');
    expect(await new IndexedDbDeckRepository(name).list()).toEqual([]);
    expect(await new IndexedDbCollectionRepository(name).getAll()).toEqual([e('5')]);
  });
});
