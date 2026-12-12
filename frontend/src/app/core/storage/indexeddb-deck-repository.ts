import { IDBPDatabase } from 'idb';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { CmToolDb, DB_NAME, SAVED_DECKS_STORE as STORE, openCmToolDb } from './db';
import type { DeckRepository } from './deck-repository';

/** Opens the database on first use, so a browser without IndexedDB only fails when decks are actually used. */
export class IndexedDbDeckRepository implements DeckRepository {
  private db?: Promise<IDBPDatabase<CmToolDb>>;
  private persistAsked = false;

  constructor(private readonly name = DB_NAME) {}

  private open(): Promise<IDBPDatabase<CmToolDb>> {
    this.db ??= openCmToolDb(this.name).catch((e) => {
      this.db = undefined; // allow a retry later
      throw e;
    });
    return this.db;
  }

  async list(): Promise<SavedDeck[]> {
    return (await this.open()).getAll(STORE);
  }

  async get(id: string): Promise<SavedDeck | undefined> {
    return (await this.open()).get(STORE, id);
  }

  async save(deck: SavedDeck): Promise<void> {
    if (!this.persistAsked) {
      this.persistAsked = true;
      // ask once that the browser keeps the data under storage pressure; refusal is fine
      void globalThis.navigator?.storage?.persist?.().catch(() => undefined);
    }
    await (await this.open()).put(STORE, deck);
  }

  async delete(id: string): Promise<void> {
    await (await this.open()).delete(STORE, id);
  }
}
