import { TestBed } from '@angular/core/testing';
import { StorageService } from '../storage/storage.service';
import { CURRENT_DECK_KEY, CurrentDeckService, readStored } from './current-deck.service';

const deck = { name: 'Snake-Eye.ydk', main: ['1', '2'], extra: ['3'], side: [] };

describe('CurrentDeckService', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the saved link across edits but drops it when another deck is loaded', () => {
    const s = TestBed.inject(CurrentDeckService);
    const d = { name: 'd', main: ['1'], extra: [], side: [] };
    s.deck.set(d);
    s.savedFrom.set({ id: 'x', deck: d });
    s.edit({ ...d, main: ['1', '2'] });
    expect(s.savedId()).toBe('x');
    s.deck.set({ ...d });
    expect(s.savedId()).toBeNull();
  });

  it('stores the open deck and its saved deck, and loads both again', () => {
    const a = TestBed.inject(CurrentDeckService);
    a.deck.set(deck);
    a.savedFrom.set({ id: 'abc', deck });
    TestBed.tick();
    expect(TestBed.inject(StorageService).read(CURRENT_DECK_KEY)).toEqual({ deck, savedId: 'abc' });

    TestBed.resetTestingModule();
    const b = TestBed.inject(CurrentDeckService);
    expect(b.deck()).toEqual(deck);
    expect(b.savedId()).toBe('abc');
  });

  it('forgets the deck when it is removed', () => {
    const s = TestBed.inject(CurrentDeckService);
    s.deck.set(deck);
    TestBed.tick();
    s.deck.set(null);
    TestBed.tick();
    expect(localStorage.getItem(CURRENT_DECK_KEY)).toBeNull();
  });

  it('ignores broken stored values', () => {
    expect(readStored({ deck: { name: 'x', main: ['a'], extra: [], side: [] } })).toBeNull();
    expect(readStored('junk')).toBeNull();
    expect(readStored({ deck, savedId: 5 })).toEqual({ deck, savedId: null });
  });
});
