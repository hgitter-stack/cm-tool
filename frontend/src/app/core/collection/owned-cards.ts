import { InjectionToken, inject } from '@angular/core';
import { CollectionStore } from './collection.store';

/** What the prices tab needs to know about the collection. */
export interface OwnedCardsSource {
  /** false until a collection exists; the UI disables "Was ich habe abwählen" then. */
  readonly available: boolean;
  /** Copies owned of this passcode. */
  ownedCount(id: string): number;
}

export const NO_COLLECTION: OwnedCardsSource = { available: false, ownedCount: () => 0 };

/** NO_COLLECTION stays for tests. The default is the real collection, loaded on first use; set here rather than in app.config so it stays out of the initial bundle. */
export const OWNED_CARDS = new InjectionToken<OwnedCardsSource>('OWNED_CARDS', {
  factory: () => {
    const store = inject(CollectionStore);
    void store.load();
    return store;
  },
});
