import { InjectionToken, inject } from '@angular/core';
import { StorageModeService } from './storage-mode.service';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { HttpDeckRepository } from './http-deck-repository';
import { IndexedDbDeckRepository } from './indexeddb-deck-repository';

/** Where saved decks live. The local data server (files) or, without it, IndexedDB; later an online backend without UI changes. */
export interface DeckRepository {
  list(): Promise<SavedDeck[]>;
  get(id: string): Promise<SavedDeck | undefined>;
  save(deck: SavedDeck): Promise<void>;
  delete(id: string): Promise<void>;
}

export const DECK_REPOSITORY = new InjectionToken<DeckRepository>('DeckRepository', {
  providedIn: 'root',
  // decided once at startup (storage-init.ts): files via the local server, else this browser's IndexedDB
  factory: () => (inject(StorageModeService).usesServer ? new HttpDeckRepository() : new IndexedDbDeckRepository()),
});
