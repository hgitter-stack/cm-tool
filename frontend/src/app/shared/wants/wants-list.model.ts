import { DeckSection } from '../deck/deck.model';

/** How a list was built from its deck: only what the collection lacks, or every card. */
export type WantsMode = 'missing' | 'all';

/** One card on a wants list. Counts are copies; open = qty - checked - done. */
export interface WantsListItem {
  /** Canonical passcode (main artwork), like the collection. */
  cardId: string;
  /** Copies wanted, >= 1. */
  qty: number;
  /** Ticked off as bought, not yet moved to the collection. 0..qty-done. */
  checked: number;
  /** Already moved to the collection. 0..qty. */
  done: number;
  /** Added by hand; a deck sync never removes it. */
  manual: boolean;
}

/** Where a list came from; lets "Mit Deck abgleichen" recompute it. */
export interface WantsListSource {
  /** Set when the deck is a saved deck; its current cards win over the snapshot below. */
  savedDeckId?: string;
  deckName: string;
  /** Deck cards at creation or last sync (deck passcodes, with repeats). */
  main: string[];
  extra: string[];
  side: string[];
  mode: WantsMode;
  sections: DeckSection[];
}

export interface WantsList {
  /** crypto.randomUUID() */
  id: string;
  name: string;
  items: WantsListItem[];
  source?: WantsListSource;
  /** ISO */
  createdAt: string;
  /** ISO */
  updatedAt: string;
  schemaVersion: 1;
}
