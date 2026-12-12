import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { ApiError, apiDelete, apiGet, apiPut, seg } from './api';
import type { DeckRepository } from './deck-repository';

/** Saved decks as files on the data server (/api/decks). */
export class HttpDeckRepository implements DeckRepository {
  list(): Promise<SavedDeck[]> {
    return apiGet<SavedDeck[]>('/decks');
  }

  async get(id: string): Promise<SavedDeck | undefined> {
    try {
      return await apiGet<SavedDeck>(`/decks/${seg(id)}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined;
      throw e;
    }
  }

  save(deck: SavedDeck): Promise<void> {
    return apiPut(`/decks/${seg(deck.id)}`, deck);
  }

  delete(id: string): Promise<void> {
    return apiDelete(`/decks/${seg(id)}`);
  }
}
