import type { WantsList } from '../../shared/wants/wants-list.model';
import { ApiError, apiDelete, apiGet, apiPut, seg } from './api';
import type { WantsListRepository } from './wants-list-repository';

/** Wants lists as a file on the data server (/api/wants-lists). */
export class HttpWantsListRepository implements WantsListRepository {
  list(): Promise<WantsList[]> {
    return apiGet<WantsList[]>('/wants-lists');
  }

  async get(id: string): Promise<WantsList | undefined> {
    try {
      return await apiGet<WantsList>(`/wants-lists/${seg(id)}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined;
      throw e;
    }
  }

  save(list: WantsList): Promise<void> {
    return apiPut(`/wants-lists/${seg(list.id)}`, list);
  }

  delete(id: string): Promise<void> {
    return apiDelete(`/wants-lists/${seg(id)}`);
  }
}
