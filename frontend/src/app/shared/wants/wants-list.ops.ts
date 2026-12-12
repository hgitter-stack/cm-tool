import { Deck, DeckSection } from '../deck/deck.model';
import { WantsList, WantsListItem, WantsListSource, WantsMode } from './wants-list.model';

/** Canonical passcode -> copies owned (same shape as the collection's OwnedCounts). */
export type Owned = ReadonlyMap<string, number>;
export type Canonical = (id: string) => string;

/** Copies still to buy: not ticked, not in the collection. */
export const openOf = (i: WantsListItem) => Math.max(0, i.qty - i.checked - i.done);

/** Items with something left to buy, for the Cardmarket export. */
export function openItems(list: WantsList): WantsListItem[] {
  return list.items.filter((i) => openOf(i) > 0);
}

/** done = moved to the collection; total = all wanted copies. */
export function progress(list: WantsList): { done: number; checked: number; open: number; total: number } {
  let done = 0, checked = 0, open = 0, total = 0;
  for (const i of list.items) {
    done += i.done;
    checked += i.checked;
    open += openOf(i);
    total += i.qty;
  }
  return { done, checked, open, total };
}

/** Everything bought and moved to the collection (and the list is not empty). */
export const isComplete = (list: WantsList) => list.items.length > 0 && list.items.every((i) => i.done >= i.qty);

/**
 * Copies wanted per canonical passcode, in deck order. 'missing' uses owned copies up Main, then Extra, then Side,
 * like the Wants tab's "Nur fehlende Karten".
 */
export function wantedFromDeck(deck: Deck, sections: readonly DeckSection[], mode: WantsMode, owned: Owned, canonical: Canonical): Map<string, number> {
  const left = new Map(mode === 'missing' ? owned : []);
  const out = new Map<string, number>();
  for (const s of (['main', 'extra', 'side'] as const).filter((x) => sections.includes(x))) {
    for (const id of deck[s]) {
      const key = canonical(id);
      const have = left.get(key) ?? 0;
      if (have > 0) {
        left.set(key, have - 1);
        continue;
      }
      out.set(key, (out.get(key) ?? 0) + 1);
    }
  }
  return out;
}

export interface NewListMeta {
  id: string;
  name: string;
  now: string;
  savedDeckId?: string;
}

/** A new list from a deck. */
export function fromDeck(deck: Deck, sections: readonly DeckSection[], mode: WantsMode, owned: Owned, canonical: Canonical, meta: NewListMeta): WantsList {
  const wanted = wantedFromDeck(deck, sections, mode, owned, canonical);
  return {
    id: meta.id,
    name: meta.name,
    items: [...wanted].map(([cardId, qty]) => ({ cardId, qty, checked: 0, done: 0, manual: false })),
    source: sourceOf(deck, sections, mode, meta.savedDeckId),
    createdAt: meta.now,
    updatedAt: meta.now,
    schemaVersion: 1,
  };
}

export function emptyList(meta: NewListMeta): WantsList {
  return { id: meta.id, name: meta.name, items: [], createdAt: meta.now, updatedAt: meta.now, schemaVersion: 1 };
}

function sourceOf(deck: Deck, sections: readonly DeckSection[], mode: WantsMode, savedDeckId?: string): WantsListSource {
  return {
    ...(savedDeckId ? { savedDeckId } : {}),
    deckName: deck.name,
    main: [...deck.main],
    extra: [...deck.extra],
    side: [...deck.side],
    mode,
    sections: [...sections],
  };
}

/** Adds copies of a card (by hand). An existing deck item becomes manual too, so a sync keeps it. */
export function addCard(list: WantsList, cardId: string, n = 1): WantsList {
  const hit = list.items.find((i) => i.cardId === cardId);
  const items = hit
    ? list.items.map((i) => (i === hit ? { ...i, qty: i.qty + n, manual: true } : i))
    : [...list.items, { cardId, qty: n, checked: 0, done: 0, manual: true }];
  return { ...list, items };
}

/** Sets wanted copies; 0 removes the card. Never below what is already ticked or done. */
export function setQty(list: WantsList, cardId: string, qty: number): WantsList {
  if (qty <= 0) return removeCard(list, cardId);
  return mapItem(list, cardId, (i) => ({ ...i, qty: Math.max(Math.floor(qty), i.done + i.checked, 1) }));
}

export function removeCard(list: WantsList, cardId: string): WantsList {
  return { ...list, items: list.items.filter((i) => i.cardId !== cardId) };
}

/** Ticked copies, clamped to what is not yet done. */
export function setChecked(list: WantsList, cardId: string, checked: number): WantsList {
  return mapItem(list, cardId, (i) => ({ ...i, checked: clamp(Math.floor(checked), 0, i.qty - i.done) }));
}

export type ApplyWhich = 'checked' | 'all';

/**
 * Moving to the collection: per card the copies to add, and the list afterwards.
 * 'checked' moves ticked copies; 'all' moves everything not yet done.
 */
export function applyToCollection(list: WantsList, which: ApplyWhich): { add: Map<string, number>; list: WantsList } {
  const add = new Map<string, number>();
  const items = list.items.map((i) => {
    const n = which === 'checked' ? i.checked : i.qty - i.done;
    if (n <= 0) return i;
    add.set(i.cardId, (add.get(i.cardId) ?? 0) + n);
    return { ...i, done: i.done + n, checked: 0 };
  });
  return { add, list: { ...list, items } };
}

/** "Wieder offen": copies to take back out of the collection, and the item reset to not done. */
export function reopen(list: WantsList, cardId: string): { remove: number; list: WantsList } {
  const hit = list.items.find((i) => i.cardId === cardId);
  if (!hit || hit.done === 0) return { remove: 0, list };
  return { remove: hit.done, list: mapItem(list, cardId, (i) => ({ ...i, done: 0 })) };
}

export interface SyncResult {
  /** Copies the deck now needs on top of the list. */
  added: { cardId: string; qty: number }[];
  /** Deck cards (not manual) the deck no longer needs, with the copies that could go. */
  unneeded: { cardId: string; qty: number }[];
  /** The list with additions applied; removals only when asked (removeUnneeded). */
  list: WantsList;
}

/**
 * Recomputes the list from the deck's current cards. Additions always apply; cards the deck needs fewer of are
 * reduced only with removeUnneeded, never below their ticked or done copies. Manual items are never touched.
 */
export function syncWithDeck(list: WantsList, deck: Deck, owned: Owned, canonical: Canonical, removeUnneeded = false): SyncResult {
  const src = list.source;
  if (!src) return { added: [], unneeded: [], list };
  // copies already moved to the collection count as owned for 'missing', so they are not wanted twice
  const doneBack = new Map(owned);
  if (src.mode === 'missing') for (const i of list.items) doneBack.set(i.cardId, Math.max(0, (doneBack.get(i.cardId) ?? 0) - i.done));
  const wanted = wantedFromDeck(deck, src.sections, src.mode, doneBack, canonical);
  const added: SyncResult['added'] = [];
  const unneeded: SyncResult['unneeded'] = [];
  const items: WantsListItem[] = [];
  for (const i of list.items) {
    const want = wanted.get(i.cardId) ?? 0;
    wanted.delete(i.cardId);
    if (i.manual) {
      items.push(i);
      continue;
    }
    if (want > i.qty) {
      added.push({ cardId: i.cardId, qty: want - i.qty });
      items.push({ ...i, qty: want });
    } else if (want < i.qty) {
      const floor = i.done + i.checked;
      const canGo = i.qty - Math.max(want, floor);
      if (canGo > 0) unneeded.push({ cardId: i.cardId, qty: canGo });
      const qty = removeUnneeded ? Math.max(want, floor) : i.qty;
      if (qty > 0) items.push({ ...i, qty });
    } else {
      items.push(i);
    }
  }
  for (const [cardId, qty] of wanted) {
    added.push({ cardId, qty });
    items.push({ cardId, qty, checked: 0, done: 0, manual: false });
  }
  const source = { ...sourceOf(deck, src.sections, src.mode, src.savedDeckId), deckName: deck.name || src.deckName };
  return { added, unneeded, list: { ...list, items, source } };
}

/** The deck a list syncs against when its saved deck is gone or was never saved. */
export function snapshotDeck(src: WantsListSource): Deck {
  return { name: src.deckName, main: src.main, extra: src.extra, side: src.side };
}

/** Basic shape check for data from files or backups (mirrors the server's validate). */
export function readWantsList(v: unknown): WantsList | null {
  if (!v || typeof v !== 'object') return null;
  const l = v as WantsList;
  const ok =
    typeof l.id === 'string' && l.id !== '' && typeof l.name === 'string' && Array.isArray(l.items) &&
    l.items.every(isItem) && typeof l.createdAt === 'string' && typeof l.updatedAt === 'string' && l.schemaVersion === 1;
  return ok ? l : null;
}

function isItem(i: WantsListItem): boolean {
  return (
    !!i && typeof i.cardId === 'string' && /^\d+$/.test(i.cardId) && Number.isInteger(i.qty) && i.qty >= 1 &&
    Number.isInteger(i.checked) && i.checked >= 0 && Number.isInteger(i.done) && i.done >= 0 &&
    i.checked + i.done <= i.qty && typeof i.manual === 'boolean'
  );
}

function mapItem(list: WantsList, cardId: string, fn: (i: WantsListItem) => WantsListItem): WantsList {
  return { ...list, items: list.items.map((i) => (i.cardId === cardId ? fn(i) : i)) };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
