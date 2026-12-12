import { DBSchema, IDBPDatabase, openDB } from 'idb';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import type { WantsList } from '../../shared/wants/wants-list.model';

/** The one IndexedDB database of the app; every repository opens it through openCmToolDb(). */
export const DB_NAME = 'cm-tool';
/** 2: v1 databases from the old deck repository had only savedDecks; the upgrade adds collection. 3: wantsLists. */
export const DB_VERSION = 3;
export const SAVED_DECKS_STORE = 'savedDecks';
export const COLLECTION_STORE = 'collection';
export const WANTS_LISTS_STORE = 'wantsLists';

export interface CmToolDb extends DBSchema {
  savedDecks: { key: string; value: SavedDeck; indexes: { updatedAt: string } };
  /** Shape owned by the collection repository. */
  collection: { key: string; value: { cardId: string } };
  wantsLists: { key: string; value: WantsList; indexes: { updatedAt: string } };
}

/** name is only for tests. Creates missing stores, so either feature may open the database first. */
export function openCmToolDb(name = DB_NAME): Promise<IDBPDatabase<CmToolDb>> {
  return openDB<CmToolDb>(name, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(SAVED_DECKS_STORE)) {
        db.createObjectStore(SAVED_DECKS_STORE, { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
      }
      if (!db.objectStoreNames.contains(COLLECTION_STORE)) {
        db.createObjectStore(COLLECTION_STORE, { keyPath: 'cardId' });
      }
      if (!db.objectStoreNames.contains(WANTS_LISTS_STORE)) {
        db.createObjectStore(WANTS_LISTS_STORE, { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
      }
    },
  });
}
