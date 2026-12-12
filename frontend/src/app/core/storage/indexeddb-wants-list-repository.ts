import { IDBPDatabase } from 'idb';
import type { WantsList } from '../../shared/wants/wants-list.model';
import { CmToolDb, DB_NAME, WANTS_LISTS_STORE as STORE, openCmToolDb } from './db';
import type { WantsListRepository } from './wants-list-repository';

/** Fallback without data server. Opens the database on first use. */
export class IndexedDbWantsListRepository implements WantsListRepository {
  private db?: Promise<IDBPDatabase<CmToolDb>>;

  constructor(private readonly name = DB_NAME) {}

  private open(): Promise<IDBPDatabase<CmToolDb>> {
    this.db ??= openCmToolDb(this.name).catch((e) => {
      this.db = undefined;
      throw e;
    });
    return this.db;
  }

  async list(): Promise<WantsList[]> {
    return (await this.open()).getAll(STORE);
  }

  async get(id: string): Promise<WantsList | undefined> {
    return (await this.open()).get(STORE, id);
  }

  async save(list: WantsList): Promise<void> {
    await (await this.open()).put(STORE, list);
  }

  async delete(id: string): Promise<void> {
    await (await this.open()).delete(STORE, id);
  }
}
