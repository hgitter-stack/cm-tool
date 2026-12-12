import { inject } from '@angular/core';
import { CollectionEntry } from '../collection/collection.model';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { apiGet, apiPut, seg } from './api';
import { IndexedDbCollectionRepository } from './indexeddb-collection-repository';
import { IndexedDbDeckRepository } from './indexeddb-deck-repository';
import { IndexedDbWantsListRepository } from './indexeddb-wants-list-repository';
import type { WantsList } from '../../shared/wants/wants-list.model';
import { StateSync } from './state-sync';
import { LOCAL_ONLY_KEYS, StorageService } from './storage.service';
import { ServerInfo, StorageModeService } from './storage-mode.service';

/** Set in the server's state once this or another browser's data was copied over; never copied twice. */
export const MIGRATED_KEY = 'cmBrowserDataMigrated';
const PROBE_TIMEOUT_MS = 2500;

interface StateItem {
  key: string;
  value: unknown;
}

/**
 * App initializer: asks the local data server whether it is there. If yes, the repositories and StorageService
 * use it for the whole session; if not (e.g. plain "ng serve", or the app hosted without server) the browser's
 * storage is used as before. Never throws, so the app always starts.
 */
export async function initStorage(): Promise<void> {
  const mode = inject(StorageModeService);
  const storage = inject(StorageService);
  const info = await probeServer();
  if (!info) return;
  try {
    const values = new Map((await apiGet<StateItem[]>('/state')).map((s) => [s.key, s.value]));
    const sync = new StateSync();
    if (!values.has(MIGRATED_KEY)) await migrateBrowserData(values, sync);
    storage.useServer(values, sync.send);
    mode.server.set(info);
  } catch (e) {
    console.warn('Datenserver antwortet nicht richtig, Daten bleiben in diesem Browser', e);
  }
}

async function probeServer(): Promise<ServerInfo | null> {
  try {
    const res = await fetch('/api/health', { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    const info = res.ok ? ((await res.json()) as Partial<ServerInfo>) : null;
    return info?.app === 'cm-tool' ? (info as ServerInfo) : null;
  } catch {
    return null; // no server, or ng serve answered with index.html
  }
}

/**
 * First start with the server: copies what this browser has. Decks, the collection and wants lists only into empty areas,
 * settings only where the server has none. The browser copy stays untouched as a reserve.
 */
export async function migrateBrowserData(values: Map<string, unknown>, sync: StateSync): Promise<void> {
  const [serverDecks, serverCollection, serverWants] = await Promise.all([
    apiGet<SavedDeck[]>('/decks'),
    apiGet<CollectionEntry[]>('/collection'),
    apiGet<WantsList[]>('/wants-lists'),
  ]);
  let decks = 0;
  let cards = 0;
  let wantsLists = 0;
  if (!serverDecks.length) {
    const local = await new IndexedDbDeckRepository().list().catch(() => [] as SavedDeck[]);
    for (const d of local) await apiPut(`/decks/${seg(d.id)}`, d);
    decks = local.length;
  }
  if (!serverCollection.length) {
    const local = await new IndexedDbCollectionRepository().getAll().catch(() => [] as CollectionEntry[]);
    if (local.length) await apiPut('/collection', local);
    cards = local.length;
  }
  if (!serverWants.length) {
    const local = await new IndexedDbWantsListRepository().list().catch(() => [] as WantsList[]);
    for (const l of local) await apiPut(`/wants-lists/${seg(l.id)}`, l);
    wantsLists = local.length;
  }
  for (const [key, value] of localSettings()) {
    if (values.has(key)) continue;
    values.set(key, value);
    sync.send(key, value);
  }
  const note = { at: new Date().toISOString(), decks, cards, wantsLists };
  values.set(MIGRATED_KEY, note);
  sync.send(MIGRATED_KEY, note);
  await sync.flush();
}

/** The app's own localStorage values (keys start with "cm"), without the pure caches. */
function localSettings(): [string, unknown][] {
  const out: [string, unknown][] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('cm') || LOCAL_ONLY_KEYS.has(key)) continue;
      try {
        out.push([key, JSON.parse(localStorage.getItem(key)!)]);
      } catch {
        // junk value: skip
      }
    }
  } catch {
    // storage disabled
  }
  return out;
}
