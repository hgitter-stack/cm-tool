import { TestBed } from '@angular/core/testing';
import { CardNameService } from '../cards/card-name.service';
import { COLLECTION_REPOSITORY, CollectionRepository } from '../storage/collection-repository';
import { CollectionEntry } from './collection.model';
import { CollectionStore } from './collection.store';
import { OWNED_CARDS } from './owned-cards';

class MemoryRepo implements CollectionRepository {
  data = new Map<string, CollectionEntry>();
  fail = false;
  async getAll() {
    if (this.fail) throw new Error('no idb');
    return [...this.data.values()];
  }
  async upsert(e: CollectionEntry) {
    this.data.set(e.cardId, e);
  }
  async remove(id: string) {
    this.data.delete(id);
  }
  async replaceAll(es: readonly CollectionEntry[]) {
    this.data = new Map(es.map((e) => [e.cardId, e]));
  }
}

describe('CollectionStore', () => {
  let repo: MemoryRepo;
  let store: CollectionStore;
  // '11' is an alternate artwork of '1'
  const cards = { canonicalId: (id: string) => (id === '11' ? '1' : id) };

  beforeEach(() => {
    repo = new MemoryRepo();
    TestBed.configureTestingModule({
      providers: [{ provide: COLLECTION_REPOSITORY, useValue: repo }, { provide: CardNameService, useValue: cards }],
    });
    store = TestBed.inject(CollectionStore);
  });

  it('adds, counts up, sets, removes and writes through', async () => {
    expect(await store.add('1')).toBe(1);
    expect(await store.add('11', 2)).toBe(3); // alt artwork counts for the same card
    await store.add('2');
    expect(store.ownedCount('11')).toBe(3);
    expect(store.totalCards()).toBe(4);
    expect(store.distinctCards()).toBe(2);
    expect(repo.data.get('1')?.count).toBe(3);
    expect(await store.setCount('2', 5)).toBe(5);
    expect(await store.setCount('2', 0)).toBe(0);
    expect(repo.data.has('2')).toBe(false);
    const gone = await store.remove('1');
    expect(gone?.count).toBe(3);
    expect(store.isEmpty()).toBe(true);
    await store.restore(gone!);
    expect(store.ownedCount('1')).toBe(3);
  });

  it('never loses copies on fast repeated adds', async () => {
    await Promise.all([store.add('1'), store.add('1'), store.add('1')]);
    expect(store.ownedCount('1')).toBe(3);
  });

  it('keeps addedAt when counting up', async () => {
    await store.add('1');
    const first = store.entries().get('1')!.addedAt;
    await new Promise((r) => setTimeout(r, 2));
    await store.add('1');
    expect(store.entries().get('1')!.addedAt).toBe(first);
  });

  it('loads existing entries and is available only when not empty', async () => {
    repo.data.set('7', { cardId: '7', count: 2, addedAt: 'a', updatedAt: 'a' });
    const owned = TestBed.inject(OWNED_CARDS);
    expect(owned).toBe(store);
    expect(owned.available).toBe(false);
    await store.load();
    expect(owned.available).toBe(true);
    expect(owned.ownedCount('7')).toBe(2);
  });

  it('reports unavailable storage instead of throwing', async () => {
    repo.fail = true;
    await store.load();
    expect(store.error()).toContain('nicht verfügbar');
    expect(store.available).toBe(false);
  });
});
