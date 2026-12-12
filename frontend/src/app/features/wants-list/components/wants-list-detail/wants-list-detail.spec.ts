import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CardNameService } from '../../../../core/cards/card-name.service';
import { CollectionEntry } from '../../../../core/collection/collection.model';
import { COLLECTION_REPOSITORY, CollectionRepository } from '../../../../core/storage/collection-repository';
import { WANTS_LIST_REPOSITORY, WantsListRepository } from '../../../../core/storage/wants-list-repository';
import { WantsListsStore } from '../../../../core/wants/wants-lists.store';
import { WantsList } from '../../../../shared/wants/wants-list.model';
import { WantsListDetail } from './wants-list-detail';

class Lists implements WantsListRepository {
  data = new Map<string, WantsList>();
  list = async () => [...this.data.values()];
  get = async (id: string) => this.data.get(id);
  save = async (l: WantsList) => void this.data.set(l.id, l);
  delete = async (id: string) => void this.data.delete(id);
}
class Coll implements CollectionRepository {
  data = new Map<string, CollectionEntry>();
  getAll = async () => [...this.data.values()];
  upsert = async (e: CollectionEntry) => void this.data.set(e.cardId, e);
  remove = async (id: string) => void this.data.delete(id);
  replaceAll = async () => undefined;
}

const names: Record<string, string> = { '1': 'Ash Blossom', '2': 'Called by the Grave', '3': 'Droll' };
const cards = {
  canonicalId: (id: string) => id,
  lookup: async () => undefined,
  infoOf: (id: string) => ({ name: names[id], type: 'Effect Monster', frameType: 'effect', canonicalId: id }),
  nameOf: (id: string) => names[id],
};
const list: WantsList = {
  id: 'w',
  name: 'Meine Liste',
  items: [
    { cardId: '1', qty: 3, checked: 1, done: 0, manual: false },
    { cardId: '2', qty: 1, checked: 0, done: 0, manual: true },
    { cardId: '3', qty: 1, checked: 0, done: 1, manual: false },
  ],
  createdAt: 'x',
  updatedAt: 'x',
  schemaVersion: 1,
};

describe('WantsListDetail', () => {
  it('shows open and done cards, exports only open copies and moves ticked ones to the collection', async () => {
    const lists = new Lists();
    const coll = new Coll();
    lists.data.set('w', structuredClone(list));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: WANTS_LIST_REPOSITORY, useValue: lists },
        { provide: COLLECTION_REPOSITORY, useValue: coll },
        { provide: CardNameService, useValue: cards },
      ],
    });
    await TestBed.inject(WantsListsStore).load();
    const f = TestBed.createComponent(WantsListDetail);
    f.componentRef.setInput('listId', 'w');
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;

    expect(el.querySelector('h2')?.textContent).toBe('Meine Liste');
    expect(el.querySelectorAll('ul[aria-label="Offene Karten"] li')).toHaveLength(2);
    expect(el.querySelector('ul[aria-label="Erledigte Karten"]')?.textContent).toContain('Droll');
    expect((el.querySelector('textarea') as HTMLTextAreaElement).value).toBe('2 Ash Blossom\n1 Called by the Grave');

    const move = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Abgehakte zur Sammlung'))!;
    move.click();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
    expect(coll.data.get('1')?.count).toBe(1);
    expect(lists.data.get('w')?.items[0]).toMatchObject({ checked: 0, done: 1 });
  });
});
