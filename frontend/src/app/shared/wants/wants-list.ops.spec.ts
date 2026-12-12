import { Deck } from '../deck/deck.model';
import { WantsList } from './wants-list.model';
import {
  addCard, applyToCollection, emptyList, fromDeck, isComplete, openItems, progress, readWantsList, reopen, setChecked,
  setQty, syncWithDeck, wantedFromDeck,
} from './wants-list.ops';

// '11' is an alternate artwork of '1'
const canonical = (id: string) => (id === '11' ? '1' : id);
const deck = (main: string[], extra: string[] = [], side: string[] = []): Deck => ({ name: 'D', main, extra, side });
const owned = (o: Record<string, number> = {}) => new Map(Object.entries(o));
const meta = { id: 'l1', name: 'Liste', now: '2026-12-11T00:00:00.000Z' };
const qtys = (l: WantsList) => Object.fromEntries(l.items.map((i) => [i.cardId, i.qty]));

describe('wantedFromDeck', () => {
  it('counts every copy for "all", merging artworks', () => {
    const w = wantedFromDeck(deck(['1', '11', '2'], ['3']), ['main', 'extra'], 'all', owned({ 1: 5 }), canonical);
    expect([...w]).toEqual([['1', 2], ['2', 1], ['3', 1]]);
  });

  it('subtracts owned copies for "missing", Main first', () => {
    const w = wantedFromDeck(deck(['1', '1', '2'], [], ['1']), ['main', 'side'], 'missing', owned({ 1: 2 }), canonical);
    expect([...w]).toEqual([['2', 1], ['1', 1]]);
  });

  it('leaves out sections not chosen', () => {
    expect([...wantedFromDeck(deck(['1'], ['2'], ['3']), ['extra'], 'all', owned(), canonical)]).toEqual([['2', 1]]);
  });
});

describe('fromDeck', () => {
  it('builds items and remembers the source', () => {
    const l = fromDeck(deck(['1', '2', '2']), ['main'], 'missing', owned({ 1: 1 }), canonical, { ...meta, savedDeckId: 's1' });
    expect(l.items).toEqual([{ cardId: '2', qty: 2, checked: 0, done: 0, manual: false }]);
    expect(l.source).toMatchObject({ savedDeckId: 's1', deckName: 'D', mode: 'missing', sections: ['main'], main: ['1', '2', '2'] });
    expect(readWantsList(l)).toBe(l);
  });
});

describe('editing', () => {
  const base = () => fromDeck(deck(['1', '1', '1']), ['main'], 'all', owned(), canonical, meta);

  it('addCard adds a manual item or raises an existing one', () => {
    let l = addCard(emptyList(meta), '5');
    l = addCard(l, '5', 2);
    expect(l.items).toEqual([{ cardId: '5', qty: 3, checked: 0, done: 0, manual: true }]);
  });

  it('setQty never goes below ticked + done, 0 removes', () => {
    let l = setChecked(base(), '1', 2);
    expect(qtys(setQty(l, '1', 1))).toEqual({ 1: 2 });
    l = setQty(l, '1', 0);
    expect(l.items).toEqual([]);
  });

  it('setChecked allows part of the copies and clamps', () => {
    expect(setChecked(base(), '1', 2).items[0].checked).toBe(2);
    expect(setChecked(base(), '1', 9).items[0].checked).toBe(3);
    expect(setChecked(base(), '1', -1).items[0].checked).toBe(0);
  });
});

describe('collection moves', () => {
  it('moves ticked copies, then all the rest', () => {
    let l = setChecked(fromDeck(deck(['1', '1', '2']), ['main'], 'all', owned(), canonical, meta), '1', 1);
    const a = applyToCollection(l, 'checked');
    expect([...a.add]).toEqual([['1', 1]]);
    l = a.list;
    expect(l.items[0]).toMatchObject({ checked: 0, done: 1 });
    expect(progress(l)).toEqual({ done: 1, checked: 0, open: 2, total: 3 });
    expect(openItems(l).map((i) => i.cardId)).toEqual(['1', '2']);

    const b = applyToCollection(l, 'all');
    expect([...b.add]).toEqual([['1', 1], ['2', 1]]);
    expect(isComplete(b.list)).toBe(true);
    expect(openItems(b.list)).toEqual([]);
  });

  it('reopen hands back the done copies', () => {
    const l = applyToCollection(fromDeck(deck(['1', '1']), ['main'], 'all', owned(), canonical, meta), 'all').list;
    const r = reopen(l, '1');
    expect(r.remove).toBe(2);
    expect(r.list.items[0].done).toBe(0);
    expect(reopen(r.list, '1').remove).toBe(0);
  });
});

describe('syncWithDeck', () => {
  it('adds new needs and reports unneeded ones without removing them', () => {
    const l = fromDeck(deck(['1', '2', '2']), ['main'], 'all', owned(), canonical, meta);
    const r = syncWithDeck(l, deck(['1', '1', '2', '3']), owned(), canonical);
    expect(r.added).toEqual([{ cardId: '1', qty: 1 }, { cardId: '3', qty: 1 }]);
    expect(r.unneeded).toEqual([{ cardId: '2', qty: 1 }]);
    expect(qtys(r.list)).toEqual({ 1: 2, 2: 2, 3: 1 });
    expect(r.list.source?.main).toEqual(['1', '1', '2', '3']);
  });

  it('removes unneeded copies on request, but keeps manual, ticked and done ones', () => {
    let l = fromDeck(deck(['1', '2', '2', '4']), ['main'], 'all', owned(), canonical, meta);
    l = setChecked(addCard(l, '9'), '2', 1);
    const r = syncWithDeck(l, deck(['1']), owned(), canonical, true);
    expect(qtys(r.list)).toEqual({ 1: 1, 2: 1, 9: 1 });
  });

  it('does not want copies again that the list already moved to the collection', () => {
    let l = fromDeck(deck(['1', '1']), ['main'], 'missing', owned(), canonical, meta);
    l = applyToCollection(l, 'all').list; // collection now owns 2
    const r = syncWithDeck(l, deck(['1', '1']), owned({ 1: 2 }), canonical);
    expect(r.added).toEqual([]);
    expect(r.unneeded).toEqual([]);
  });

  it('does nothing for a list without source', () => {
    const l = emptyList(meta);
    expect(syncWithDeck(l, deck(['1']), owned(), canonical).list).toBe(l);
  });
});

describe('readWantsList', () => {
  it('rejects broken data', () => {
    expect(readWantsList(null)).toBeNull();
    expect(readWantsList({ ...emptyList(meta), schemaVersion: 2 })).toBeNull();
    expect(readWantsList({ ...emptyList(meta), items: [{ cardId: '1', qty: 1, checked: 1, done: 1, manual: false }] })).toBeNull();
  });
});
