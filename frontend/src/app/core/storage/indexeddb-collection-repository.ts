import { IDBPDatabase } from 'idb';
import { CollectionEntry } from '../collection/collection.model';
import type { CollectionRepository } from './collection-repository';
import { CmToolDb, COLLECTION_STORE as STORE, DB_NAME, openCmToolDb } from './db';

/** Opens the database on first use, so a browser without IndexedDB only fails when the collection is used. */
export class IndexedDbCollectionRepository implements CollectionRepository {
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

  async getAll(): Promise<CollectionEntry[]> {
    // db.ts types the store loosely; this repository is the only writer
    return (await (await this.open()).getAll(STORE)) as CollectionEntry[];
  }

  async upsert(entry: CollectionEntry): Promise<void> {
    this.askPersist();
    await (await this.open()).put(STORE, entry);
  }

  async remove(cardId: string): Promise<void> {
    await (await this.open()).delete(STORE, cardId);
  }

  async replaceAll(entries: readonly CollectionEntry[]): Promise<void> {
    this.askPersist();
    const tx = (await this.open()).transaction(STORE, 'readwrite');
    await Promise.all([tx.store.clear(), ...entries.map((e) => tx.store.put(e)), tx.done]);
  }

  /** Ask once that the browser keeps the data under storage pressure; refusal is fine. */
  private askPersist(): void {
    if (this.persistAsked) return;
    this.persistAsked = true;
    void globalThis.navigator?.storage?.persist?.().catch(() => undefined);
  }
}
