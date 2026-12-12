import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Deck } from '../../shared/deck/deck.model';
import { StorageService } from '../storage/storage.service';

export const CURRENT_DECK_KEY = 'cmCurrentDeck';

interface StoredCurrentDeck {
  deck: Deck;
  /** The saved deck it came from, if any. */
  savedId: string | null;
}

/**
 * The deck loaded in the Deck tab, shared with the other tabs (e.g. prices).
 * Kept in StorageService (the data server, else localStorage), so it is still there after closing the browser.
 */
@Injectable({ providedIn: 'root' })
export class CurrentDeckService {
  private readonly storage = inject(StorageService);
  private readonly stored = readStored(this.storage.read(CURRENT_DECK_KEY));

  readonly deck = signal<Deck | null>(this.stored?.deck ?? null);
  /** Which saved deck the current deck came from (or was saved as). */
  readonly savedFrom = signal<{ id: string; deck: Deck } | null>(
    this.stored?.savedId ? { id: this.stored.savedId, deck: this.stored.deck } : null,
  );
  /** Only valid while that exact deck is loaded, so loading another deck needs no reset. */
  readonly savedId = computed(() => {
    const from = this.savedFrom();
    return from && from.deck === this.deck() ? from.id : null;
  });

  constructor() {
    effect(() => {
      const deck = this.deck();
      const savedId = this.savedId();
      if (deck) this.storage.write(CURRENT_DECK_KEY, { deck, savedId } satisfies StoredCurrentDeck);
      else this.storage.remove(CURRENT_DECK_KEY);
    });
  }

  /** Replaces the deck after an edit and keeps the link to its saved deck (the badge then compares cards). */
  edit(next: Deck): void {
    const id = this.savedId();
    this.deck.set(next);
    if (id) this.savedFrom.set({ id, deck: next });
  }
}

const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string' && /^\d+$/.test(x));

/** The stored value comes from storage: keep it only if the shape is right. */
export function readStored(v: unknown): StoredCurrentDeck | null {
  if (!v || typeof v !== 'object') return null;
  const { deck, savedId } = v as Partial<StoredCurrentDeck>;
  if (!deck || typeof deck !== 'object' || typeof deck.name !== 'string' || !isIds(deck.main) || !isIds(deck.extra) || !isIds(deck.side)) {
    return null;
  }
  return {
    deck: { name: deck.name, main: deck.main, extra: deck.extra, side: deck.side },
    savedId: typeof savedId === 'string' && savedId ? savedId : null,
  };
}
