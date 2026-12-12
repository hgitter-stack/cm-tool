import { TestBed } from '@angular/core/testing';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { WantsList } from '../../shared/wants/wants-list.model';
import { CardNameService } from '../cards/card-name.service';
import { CollectionEntry } from '../collection/collection.model';
import { CollectionStore } from '../collection/collection.store';
import { SavedDecksStore } from '../saved-decks/saved-decks.store';
import { COLLECTION_REPOSITORY, CollectionRepository } from '../storage/collection-repository';
import { DECK_REPOSITORY, DeckRepository } from '../storage/deck-repository';
import { WANTS_LIST_REPOSITORY, WantsListRepository } from '../storage/wants-list-repository';
import { WantsListsStore } from './wants-lists.store';

class Lists implements WantsListRepository {
  data = new Map<string, WantsList>();
  list = async () => [...this.data.values()];
  get = async (id: string) => this.data.get(id);
  save = async (l: WantsList) => void this.data.set(l.id, l);
  delete = async (id: string) => void this.data.delete(id);
}
class Decks implements DeckRepository {
  data = new Map<string, SavedDeck>();
  list = async () => [...this.data.values()];
  get = async (id: string) => this.data.get(id);
  save = async (d: SavedDeck) => void this.data.set(d.id, d);
  delete = async (id: string) => void this.data.delete(id);
}
class Coll implements CollectionRepository {
  data = new Map<string, CollectionEntry>();
  getAll = async () => [...this.data.values()];
  upsert = async (e: CollectionEntry) => void this.data.set(e.cardId, e);
  remove = async (id: string) => void this.data.delete(id);
  replaceAll = async (es: readonly CollectionEntry[]) => void (this.data = new Map(es.map((e) => [e.cardId, e])));
}

// '11' is an alternate artwork of '1'
const cards = { canonicalId: (id: string) => (id === '11' ? '1' : id), lookup: async () => undefined };
const deck = { name: 'Snake-Eye', main: ['1', '11', '2'], extra: ['3'], side: [] };
const entry = (cardId: string, count: number): CollectionEntry => ({ cardId, count, addedAt: 'x', updatedAt: 'x' });

describe('WantsListsStore', () => {
  let lists: Lists;
  let coll: Coll;
  let decks: Decks;
  let store: WantsListsStore;

  beforeEach(() => {
    lists = new Lists();
    coll = new Coll();
    decks = new Decks();
    TestBed.configureTestingModule({
      providers: [
        { provide: WANTS_LIST_REPOSITORY, useValue: lists },
        { provide: COLLECTION_REPOSITORY, useValue: coll },
        { provide: DECK_REPOSITORY, useValue: decks },
        { provide: CardNameService, useValue: cards },
      ],
    });
    store = TestBed.inject(WantsListsStore);
  });

  it('creates from a deck with only missing cards and writes through', async () => {
    coll.data.set('1', entry('1', 1));
    await store.load();
    const l = await store.createFromDeck(deck, { name: ' ', mode: 'missing', sections: ['main', 'extra'] });
    expect(l.name).toBe('Snake-Eye');
    expect(l.items.map((i) => [i.cardId, i.qty])).toEqual([['1', 1], ['2', 1], ['3', 1]]);
    expect(lists.data.get(l.id)).toEqual(l);
  });

  it('ticks, moves to the collection and reopens', async () => {
    await store.load();
    const l = await store.createFromDeck(deck, { name: 'L', mode: 'all', sections: ['main'] });
    await store.setChecked(l.id, '1', 1);
    expect(await store.moveToCollection(l.id, 'checked')).toBe(1);
    expect(coll.data.get('1')?.count).toBe(1);
    expect(store.get(l.id)?.items[0]).toMatchObject({ checked: 0, done: 1 });

    expect(await store.moveToCollection(l.id, 'all')).toBe(2);
    expect(coll.data.get('1')?.count).toBe(2);
    expect(coll.data.get('2')?.count).toBe(1);
    expect(store.summaries()[0]).toMatchObject({ complete: true, open: 0, done: 3 });

    await store.reopen(l.id, '1');
    expect(coll.data.get('1')).toBeUndefined();
    expect(store.get(l.id)?.items[0].done).toBe(0);
  });

  it('edits by hand, renames, duplicates, removes and restores', async () => {
    await store.load();
    const l = await store.createEmpty('');
    expect(l.name).toBe('Neue Wants-Liste');
    await store.addCard(l.id, '11', 2);
    await store.setQty(l.id, '1', 3);
    expect(store.get(l.id)?.items).toEqual([{ cardId: '1', qty: 3, checked: 0, done: 0, manual: true }]);
    await store.rename(l.id, 'Meine');
    const c = await store.duplicate(l.id);
    expect(c.name).toBe('Meine (Kopie)');
    const gone = await store.remove(c.id);
    expect(store.get(c.id)).toBeUndefined();
    await store.restore(gone);
    expect(store.get(c.id)?.items).toHaveLength(1);
    await store.removeCard(l.id, '1');
    expect(store.get(l.id)?.items).toEqual([]);
  });

  it('syncs against the saved deck when it still exists', async () => {
    const saved = await TestBed.inject(SavedDecksStore).saveNew(deck, 'Snake-Eye', []);
    await store.load();
    const l = await store.createFromDeck(deck, { name: 'L', mode: 'all', sections: ['main'], savedDeckId: saved.id });
    await TestBed.inject(SavedDecksStore).overwrite(saved.id, { ...deck, main: ['1', '2', '4'] }, 'Snake-Eye', []);
    const preview = await store.previewSync(l.id);
    expect(preview?.added).toEqual([{ cardId: '4', qty: 1 }]);
    expect(preview?.unneeded).toEqual([{ cardId: '1', qty: 1 }]);
    const after = await store.sync(l.id, true);
    expect(after.items.map((i) => [i.cardId, i.qty])).toEqual([['1', 1], ['2', 1], ['4', 1]]);
  });

  it('reports a storage error instead of throwing', async () => {
    lists.list = async () => {
      throw new Error('no');
    };
    await store.load();
    expect(store.error()).toContain('nicht verfügbar');
    expect(TestBed.inject(CollectionStore)).toBeTruthy();
  });
});
