import { TestBed } from '@angular/core/testing';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { DECK_REPOSITORY, DeckRepository } from '../storage/deck-repository';
import { SavedDecksStore } from './saved-decks.store';

class MemoryRepo implements DeckRepository {
  readonly data = new Map<string, SavedDeck>();
  list = async () => [...this.data.values()];
  get = async (id: string) => this.data.get(id);
  save = async (d: SavedDeck) => void this.data.set(d.id, d);
  delete = async (id: string) => void this.data.delete(id);
}

const deck = { name: 'x', main: ['1', '2'], extra: [], side: [] };

describe('SavedDecksStore', () => {
  const setup = (repo: DeckRepository = new MemoryRepo()) => {
    TestBed.configureTestingModule({ providers: [{ provide: DECK_REPOSITORY, useValue: repo }] });
    return { store: TestBed.inject(SavedDecksStore), repo };
  };

  it('saves, overwrites (keeping createdAt), duplicates, renames, tags, removes and restores', async () => {
    const { store, repo } = setup();
    await store.load();
    const a = await store.saveNew(deck, 'Snake-Eye', ['Fire', 'fire ']);
    expect(a.tags).toEqual(['Fire']);
    expect((repo as MemoryRepo).data.get(a.id)).toEqual(a);

    const b = await store.overwrite(a.id, { ...deck, main: ['3'] }, 'Snake-Eye v2', ['TCG']);
    expect(b).toMatchObject({ id: a.id, createdAt: a.createdAt, main: ['3'], name: 'Snake-Eye v2', tags: ['TCG'] });

    const c = await store.duplicate(a.id);
    expect(c.id).not.toBe(a.id);
    expect(c.name).toBe('Snake-Eye v2 (Kopie)');

    await store.rename(c.id, '  ');
    expect(store.get(c.id)?.name).toBe('Snake-Eye v2 (Kopie)');
    await store.rename(c.id, 'Kopie');
    await store.setTags(c.id, ['OCG', 'ocg']);
    expect(store.get(c.id)).toMatchObject({ name: 'Kopie', tags: ['OCG'] });
    expect(store.allTags()).toEqual(['OCG', 'TCG']);
    expect(store.findByName('kopie')?.id).toBe(c.id);

    const gone = await store.remove(c.id);
    expect(store.decks()).toHaveLength(1);
    await store.restore(gone);
    expect(store.get(c.id)).toEqual(gone);
    expect((repo as MemoryRepo).data.size).toBe(2);
  });

  it('applies query, tag filter and sort', async () => {
    const { store } = setup();
    await store.saveNew(deck, 'B', ['x']);
    await store.saveNew(deck, 'a', ['x', 'y']);
    store.sort.set('name');
    expect(store.filtered().map((d) => d.name)).toEqual(['a', 'B']);
    store.selectedTags.set(['y']);
    expect(store.filtered().map((d) => d.name)).toEqual(['a']);
    store.selectedTags.set([]);
    store.query.set('b');
    expect(store.filtered().map((d) => d.name)).toEqual(['B']);
  });

  it('reports unavailable storage instead of throwing', async () => {
    const broken = { list: () => Promise.reject(new Error('no idb')) } as unknown as DeckRepository;
    const { store } = setup(broken);
    await store.load();
    expect(store.error()).toContain('nicht verfügbar');
    expect(store.loaded()).toBe(false);
  });
});
