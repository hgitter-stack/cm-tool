import { Injectable, computed, inject, signal } from '@angular/core';
import { CardNameService } from '../cards/card-name.service';
import { COLLECTION_REPOSITORY } from '../storage/collection-repository';
import { CollectionEntry } from './collection.model';
import { OwnedCounts } from './collection-matching';
import type { OwnedCardsSource } from './owned-cards';

/**
 * The collection as signals. Loads once, writes every change through to the repository first.
 * Changes run one after another, so fast repeated adds never lose a copy.
 */
@Injectable({ providedIn: 'root' })
export class CollectionStore implements OwnedCardsSource {
  private readonly repo = inject(COLLECTION_REPOSITORY);
  private readonly cards = inject(CardNameService);
  private loading?: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve();

  /** Canonical passcode -> entry. */
  readonly entries = signal<ReadonlyMap<string, CollectionEntry>>(new Map());
  readonly loaded = signal(false);
  /** Set when storage is unavailable (e.g. private mode). */
  readonly error = signal<string | null>(null);

  readonly ownedCounts = computed<OwnedCounts>(() => new Map([...this.entries()].map(([id, e]) => [id, e.count])));
  readonly distinctCards = computed(() => this.entries().size);
  readonly totalCards = computed(() => [...this.entries().values()].reduce((n, e) => n + e.count, 0));
  readonly isEmpty = computed(() => this.entries().size === 0);

  /** OwnedCardsSource: reactive, since it reads signals. */
  get available(): boolean {
    return this.loaded() && !this.isEmpty();
  }

  ownedCount(id: string): number {
    return this.entries().get(this.cards.canonicalId(id))?.count ?? 0;
  }

  /** Loads once; later calls reuse the first load. Never throws. */
  load(): Promise<void> {
    this.loading ??= this.repo.getAll().then(
      (list) => {
        this.entries.set(new Map(list.map((e) => [e.cardId, e])));
        this.error.set(null);
        this.loaded.set(true);
      },
      () => {
        this.loading = undefined;
        this.error.set('Die Sammlung ist in diesem Browser nicht verfügbar (zum Beispiel im privaten Modus).');
      },
    );
    return this.loading;
  }

  /** Adds n copies (default 1). Returns the new count. */
  add(id: string, n = 1): Promise<number> {
    return this.run(() => this.write(this.cards.canonicalId(id), (old) => (old?.count ?? 0) + n));
  }

  /** 0 or less removes the card. Returns the new count. */
  setCount(id: string, n: number): Promise<number> {
    return this.run(() => this.write(this.cards.canonicalId(id), () => n));
  }

  /** Returns the removed entry, for "Rückgängig". */
  remove(id: string): Promise<CollectionEntry | undefined> {
    return this.run(async () => {
      const key = this.cards.canonicalId(id);
      const old = this.entries().get(key);
      if (old) await this.drop(key);
      return old;
    });
  }

  /** Puts an entry back exactly as it was (undo). */
  restore(entry: CollectionEntry): Promise<void> {
    return this.run(() => this.put(entry));
  }

  /** Replaces the whole collection (import). */
  replaceAll(entries: readonly CollectionEntry[]): Promise<void> {
    return this.run(async () => {
      await this.repo.replaceAll(entries);
      this.entries.set(new Map(entries.map((e) => [e.cardId, e])));
    });
  }

  private async write(key: string, next: (old: CollectionEntry | undefined) => number): Promise<number> {
    await this.load();
    const old = this.entries().get(key);
    const count = Math.max(0, Math.floor(next(old)));
    const now = new Date().toISOString();
    if (count === 0) {
      if (old) await this.drop(key);
    } else {
      await this.put({ cardId: key, count, addedAt: old?.addedAt ?? now, updatedAt: now });
    }
    return count;
  }

  private async put(entry: CollectionEntry): Promise<void> {
    await this.repo.upsert(entry);
    this.entries.update((m) => new Map(m).set(entry.cardId, entry));
  }

  private async drop(key: string): Promise<void> {
    await this.repo.remove(key);
    this.entries.update((m) => {
      const c = new Map(m);
      c.delete(key);
      return c;
    });
  }

  /** Serialises changes; a failed one does not block the next. */
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => undefined);
    return p;
  }
}
