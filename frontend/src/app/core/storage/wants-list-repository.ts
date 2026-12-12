import { InjectionToken, inject } from '@angular/core';
import type { WantsList } from '../../shared/wants/wants-list.model';
import { HttpWantsListRepository } from './http-wants-list-repository';
import { IndexedDbWantsListRepository } from './indexeddb-wants-list-repository';
import { StorageModeService } from './storage-mode.service';

/** Where saved wants lists live: the local data server (files) or, without it, IndexedDB. */
export interface WantsListRepository {
  list(): Promise<WantsList[]>;
  get(id: string): Promise<WantsList | undefined>;
  save(list: WantsList): Promise<void>;
  delete(id: string): Promise<void>;
}

export const WANTS_LIST_REPOSITORY = new InjectionToken<WantsListRepository>('WantsListRepository', {
  providedIn: 'root',
  // decided once at startup (storage-init.ts), like decks and the collection
  factory: () => (inject(StorageModeService).usesServer ? new HttpWantsListRepository() : new IndexedDbWantsListRepository()),
});
