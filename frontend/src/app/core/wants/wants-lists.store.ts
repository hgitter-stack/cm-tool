import { Injectable, computed, inject, signal } from '@angular/core';
import { Deck, DeckSection } from '../../shared/deck/deck.model';
import { WantsList, WantsMode } from '../../shared/wants/wants-list.model';
import {
  ApplyWhich, SyncResult, addCard, applyToCollection, emptyList, fromDeck, isComplete, progress, removeCard, reopen,
  setChecked, setQty, snapshotDeck, syncWithDeck,
} from '../../shared/wants/wants-list.ops';
import { CardNameService } from '../cards/card-name.service';
import { CollectionStore } from '../collection/collection.store';
import { SavedDecksStore } from '../saved-decks/saved-decks.store';
import { WANTS_LIST_REPOSITORY } from '../storage/wants-list-repository';

export interface ListSummary {
  list: WantsList;
  done: number;
  open: number;
  total: number;
  complete: boolean;
}

/**
 * Saved wants lists as signals. Every change is written to the repository first, then to the signal.
 * Changes run one after another, so fast ticking never loses a step.
 */
@Injectable({ providedIn: 'root' })
export class WantsListsStore {
  private readonly repo = inject(WANTS_LIST_REPOSITORY);
  private readonly cards = inject(CardNameService);
  private readonly collection = inject(CollectionStore);
  private readonly savedDecks = inject(SavedDecksStore);
  private loading?: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve();

  readonly lists = signal<WantsList[]>([]);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);
  readonly query = signal('');

  /** Open lists first (latest change first), completed ones at the end; filtered by name or deck name. */
  readonly summaries = computed<ListSummary[]>(() => {
    const q = this.query().trim().toLowerCase();
    return this.lists()
      .filter((l) => !q || l.name.toLowerCase().includes(q) || (l.source?.deckName.toLowerCase().includes(q) ?? false))
      .map((list) => ({ list, ...progress(list), complete: isComplete(list) }))
      .sort((a, b) => Number(a.complete) - Number(b.complete) || b.list.updatedAt.localeCompare(a.list.updatedAt));
  });

  /** Loads once; later calls reuse the first load. Never throws. */
  load(): Promise<void> {
    this.loading ??= this.repo.list().then(
      (list) => {
        this.lists.set(list);
        this.error.set(null);
        this.loaded.set(true);
      },
      () => {
        this.loading = undefined;
        this.error.set('Wants-Listen sind gerade nicht verfügbar (zum Beispiel im privaten Modus).');
      },
    );
    return this.loading;
  }

  get(id: string): WantsList | undefined {
    return this.lists().find((l) => l.id === id);
  }

  createFromDeck(deck: Deck, opts: { name: string; mode: WantsMode; sections: DeckSection[]; savedDeckId?: string }): Promise<WantsList> {
    return this.run(async () => {
      await this.prepare(deck);
      const list = fromDeck(deck, opts.sections, opts.mode, this.collection.ownedCounts(), this.cards.canonicalId, {
        id: crypto.randomUUID(),
        name: opts.name.trim() || deck.name || 'Wants-Liste',
        now: now(),
        savedDeckId: opts.savedDeckId,
      });
      return this.put(list);
    });
  }

  createEmpty(name: string): Promise<WantsList> {
    return this.run(() => this.put(emptyList({ id: crypto.randomUUID(), name: name.trim() || 'Neue Wants-Liste', now: now() })));
  }

  rename(id: string, name: string): Promise<WantsList> {
    return this.change(id, (l) => ({ ...l, name: name.trim() || l.name }));
  }

  duplicate(id: string): Promise<WantsList> {
    return this.run(() => {
      const old = this.mustGet(id);
      const t = now();
      return this.put({ ...structuredClone(old), id: crypto.randomUUID(), name: `${old.name} (Kopie)`, createdAt: t, updatedAt: t });
    });
  }

  /** Returns the removed list, for "Rückgängig". */
  remove(id: string): Promise<WantsList> {
    return this.run(async () => {
      const old = this.mustGet(id);
      await this.repo.delete(id);
      this.lists.update((all) => all.filter((l) => l.id !== id));
      return old;
    });
  }

  /** Puts a list back exactly as it was (undo). */
  restore(list: WantsList): Promise<WantsList> {
    return this.run(() => this.put(list));
  }

  addCard(id: string, cardId: string, n = 1): Promise<WantsList> {
    return this.change(id, (l) => addCard(l, this.cards.canonicalId(cardId), n));
  }

  setQty(id: string, cardId: string, qty: number): Promise<WantsList> {
    return this.change(id, (l) => setQty(l, cardId, qty));
  }

  removeCard(id: string, cardId: string): Promise<WantsList> {
    return this.change(id, (l) => removeCard(l, cardId));
  }

  setChecked(id: string, cardId: string, checked: number): Promise<WantsList> {
    return this.change(id, (l) => setChecked(l, cardId, checked));
  }

  /** Adds ticked (or all open) copies to the collection and marks them done. Returns the copies added. */
  moveToCollection(id: string, which: ApplyWhich): Promise<number> {
    return this.run(async () => {
      const r = applyToCollection(this.mustGet(id), which);
      let n = 0;
      for (const [cardId, qty] of r.add) {
        await this.collection.add(cardId, qty);
        n += qty;
      }
      if (n) await this.put(touch(r.list));
      return n;
    });
  }

  /** "Wieder offen": takes the done copies back out of the collection (not below 0) and opens the card again. */
  reopen(id: string, cardId: string): Promise<WantsList> {
    return this.run(async () => {
      const r = reopen(this.mustGet(id), cardId);
      if (r.remove) {
        await this.collection.load();
        const have = this.collection.ownedCount(cardId);
        await this.collection.setCount(cardId, Math.max(0, have - r.remove));
      }
      return this.put(touch(r.list));
    });
  }

  /** What "Mit Deck abgleichen" would change; nothing is saved. Undefined without a source deck. */
  async previewSync(id: string): Promise<SyncResult | undefined> {
    const list = this.mustGet(id);
    const deck = await this.deckOf(list);
    if (!deck) return undefined;
    await this.prepare(deck);
    return syncWithDeck(list, deck, this.collection.ownedCounts(), this.cards.canonicalId);
  }

  sync(id: string, removeUnneeded: boolean): Promise<WantsList> {
    return this.run(async () => {
      const list = this.mustGet(id);
      const deck = await this.deckOf(list);
      if (!deck) return list;
      await this.prepare(deck);
      return this.put(touch(syncWithDeck(list, deck, this.collection.ownedCounts(), this.cards.canonicalId, removeUnneeded).list));
    });
  }

  /** The deck a list syncs against: its saved deck if it still exists, else the snapshot taken at creation. */
  async deckOf(list: WantsList): Promise<Deck | undefined> {
    const src = list.source;
    if (!src) return undefined;
    if (src.savedDeckId) {
      await this.savedDecks.load();
      const saved = this.savedDecks.get(src.savedDeckId);
      if (saved) return { name: saved.name, main: saved.main, extra: saved.extra, side: saved.side };
    }
    return snapshotDeck(src);
  }

  /** Collection and canonical ids must be known before counting. */
  private async prepare(deck: Deck): Promise<void> {
    await Promise.all([this.collection.load(), this.cards.lookup([...deck.main, ...deck.extra, ...deck.side])]);
  }

  private change(id: string, fn: (l: WantsList) => WantsList): Promise<WantsList> {
    return this.run(() => this.put(touch(fn(this.mustGet(id)))));
  }

  private async put(list: WantsList): Promise<WantsList> {
    await this.repo.save(list);
    this.lists.update((all) => {
      const i = all.findIndex((l) => l.id === list.id);
      return i < 0 ? [...all, list] : all.map((l, j) => (j === i ? list : l));
    });
    return list;
  }

  private mustGet(id: string): WantsList {
    const l = this.get(id);
    if (!l) throw new Error(`Wants list ${id} not found`);
    return l;
  }

  /** Serialises changes; a failed one does not block the next. */
  private run<T>(fn: () => Promise<T> | T): Promise<T> {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => undefined);
    return p;
  }
}

const now = () => new Date().toISOString();
const touch = (l: WantsList): WantsList => ({ ...l, updatedAt: now() });
