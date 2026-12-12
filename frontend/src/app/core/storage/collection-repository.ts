import { InjectionToken, inject } from '@angular/core';
import { StorageModeService } from './storage-mode.service';
import { CollectionEntry } from '../collection/collection.model';
import { HttpCollectionRepository } from './http-collection-repository';
import { IndexedDbCollectionRepository } from './indexeddb-collection-repository';

/** Where the collection lives. The local data server (files) or, without it, IndexedDB; later an online backend without UI changes. */
export interface CollectionRepository {
  getAll(): Promise<CollectionEntry[]>;
  upsert(entry: CollectionEntry): Promise<void>;
  remove(cardId: string): Promise<void>;
  /** Replaces the whole collection in one transaction (import). */
  replaceAll(entries: readonly CollectionEntry[]): Promise<void>;
}

export const COLLECTION_REPOSITORY = new InjectionToken<CollectionRepository>('CollectionRepository', {
  providedIn: 'root',
  // decided once at startup (storage-init.ts): files via the local server, else this browser's IndexedDB
  factory: () => (inject(StorageModeService).usesServer ? new HttpCollectionRepository() : new IndexedDbCollectionRepository()),
});
