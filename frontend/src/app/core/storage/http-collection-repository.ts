import { CollectionEntry } from '../collection/collection.model';
import { apiDelete, apiGet, apiPut, seg } from './api';
import type { CollectionRepository } from './collection-repository';

/** The collection as a file on the data server (/api/collection). */
export class HttpCollectionRepository implements CollectionRepository {
  getAll(): Promise<CollectionEntry[]> {
    return apiGet<CollectionEntry[]>('/collection');
  }

  upsert(entry: CollectionEntry): Promise<void> {
    return apiPut(`/collection/${seg(entry.cardId)}`, entry);
  }

  remove(cardId: string): Promise<void> {
    return apiDelete(`/collection/${seg(cardId)}`);
  }

  replaceAll(entries: readonly CollectionEntry[]): Promise<void> {
    return apiPut('/collection', entries);
  }
}
