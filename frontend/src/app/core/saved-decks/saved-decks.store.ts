import { Injectable, computed, inject, signal } from '@angular/core';
import { Deck } from '../../shared/deck/deck.model';
import { SavedDeckSort, collectTags, filterDecks, sortDecks } from '../../shared/deck/saved-deck-filter';
import { normalizeTags, toSavedDeck } from '../../shared/deck/saved-deck.mapper';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { DECK_REPOSITORY } from '../storage/deck-repository';

/**
 * Saved decks as signals, shared by the Deck tab (saving) and the saved-decks page.
 * Every change is written to the repository first, then to the signal, so the list never shows unsaved state.
 */
@Injectable({ providedIn: 'root' })
export class SavedDecksStore {
  private readonly repo = inject(DECK_REPOSITORY);
  private loading?: Promise<void>;

  readonly decks = signal<SavedDeck[]>([]);
  readonly loaded = signal(false);
  /** Set when storage is unavailable (e.g. private mode). */
  readonly error = signal<string | null>(null);
  readonly query = signal('');
  readonly selectedTags = signal<string[]>([]);
  readonly sort = signal<SavedDeckSort>('updated');

  readonly allTags = computed(() => collectTags(this.decks()));
  readonly filtered = computed(() => sortDecks(filterDecks(this.decks(), this.query(), this.selectedTags()), this.sort()));

  /** Loads once; later calls reuse the first load. Never throws. */
  load(): Promise<void> {
    this.loading ??= this.repo.list().then(
      (list) => {
        this.decks.set(list);
        this.error.set(null);
        this.loaded.set(true);
      },
      () => {
        this.loading = undefined;
        this.error.set('Gespeicherte Decks sind in diesem Browser nicht verfügbar (zum Beispiel im privaten Modus).');
      },
    );
    return this.loading;
  }

  get(id: string): SavedDeck | undefined {
    return this.decks().find((d) => d.id === id);
  }

  findByName(name: string): SavedDeck | undefined {
    const n = name.trim().toLowerCase();
    return this.decks().find((d) => d.name.toLowerCase() === n);
  }

  saveNew(deck: Deck, name: string, tags: readonly string[]): Promise<SavedDeck> {
    const now = new Date().toISOString();
    return this.put(toSavedDeck(deck, { id: crypto.randomUUID(), name, tags, createdAt: now }));
  }

  /** Replaces cards, name and tags; createdAt stays. */
  overwrite(id: string, deck: Deck, name: string, tags: readonly string[]): Promise<SavedDeck> {
    const old = this.mustGet(id);
    return this.put(toSavedDeck(deck, { id, name, tags, createdAt: old.createdAt, updatedAt: new Date().toISOString() }));
  }

  duplicate(id: string): Promise<SavedDeck> {
    const old = this.mustGet(id);
    return this.saveNew(old, `${old.name} (Kopie)`, old.tags);
  }

  rename(id: string, name: string): Promise<SavedDeck> {
    return this.update(id, { name: name.trim() || this.mustGet(id).name });
  }

  setTags(id: string, tags: readonly string[]): Promise<SavedDeck> {
    return this.update(id, { tags: normalizeTags(tags) });
  }

  /** Returns the removed deck, for "Rückgängig". */
  async remove(id: string): Promise<SavedDeck> {
    const old = this.mustGet(id);
    await this.repo.delete(id);
    this.decks.update((list) => list.filter((d) => d.id !== id));
    return old;
  }

  /** Puts a deck back exactly as it was (undo, import). */
  restore(deck: SavedDeck): Promise<SavedDeck> {
    return this.put(deck);
  }

  private update(id: string, patch: Partial<SavedDeck>): Promise<SavedDeck> {
    return this.put({ ...this.mustGet(id), ...patch, updatedAt: new Date().toISOString() });
  }

  private async put(deck: SavedDeck): Promise<SavedDeck> {
    await this.repo.save(deck);
    this.decks.update((list) => [...list.filter((d) => d.id !== deck.id), deck]);
    return deck;
  }

  private mustGet(id: string): SavedDeck {
    const d = this.get(id);
    if (!d) throw new Error(`Saved deck ${id} not found`);
    return d;
  }
}
