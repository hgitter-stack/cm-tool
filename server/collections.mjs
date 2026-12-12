// The data areas the server stores. A new area (e.g. wants lists) is one more entry here
// plus an Http repository in the frontend; router, files and backups pick it up on their own.
//
// The checks mirror the frontend's import rules (shared/deck/deck-backup.ts readSavedDeck,
// core/collection/collection-backup.ts readEntry), so broken data never reaches the files.

const isStr = (v) => typeof v === 'string';
const isIds = (v) => Array.isArray(v) && v.every((x) => isStr(x) && /^\d+$/.test(x));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** @typedef {{ name: string, file: string, key: string, validate: (item: unknown) => string | null }} Collection */

/** @type {Collection[]} */
export const COLLECTIONS = [
  {
    name: 'decks',
    file: 'decks.json',
    key: 'id',
    validate(d) {
      if (!isObj(d)) return 'Kein Objekt';
      const ok =
        isStr(d.id) && d.id !== '' && isStr(d.name) && Array.isArray(d.tags) && d.tags.every(isStr) &&
        isIds(d.main) && isIds(d.extra) && isIds(d.side) && (d.coverCardId === undefined || isStr(d.coverCardId)) &&
        isStr(d.createdAt) && isStr(d.updatedAt) && d.schemaVersion === 1;
      return ok ? null : 'Ungültiges Deck';
    },
  },
  {
    name: 'collection',
    file: 'collection.json',
    key: 'cardId',
    validate(e) {
      if (!isObj(e)) return 'Kein Objekt';
      const ok =
        isStr(e.cardId) && /^\d+$/.test(e.cardId) && Number.isInteger(e.count) && e.count >= 1 &&
        isStr(e.addedAt) && isStr(e.updatedAt);
      return ok ? null : 'Ungültiger Sammlungseintrag';
    },
  },
  {
    // small app state: open deck, picked deck in the prices tab, settings. Values are free-form JSON.
    name: 'state',
    file: 'state.json',
    key: 'key',
    validate(s) {
      if (!isObj(s)) return 'Kein Objekt';
      if (!isStr(s.key) || !/^[\w.:-]{1,200}$/.test(s.key)) return 'Ungültiger Schlüssel';
      if (!('value' in s)) return 'Wert fehlt';
      return null;
    },
  },
  {
    // saved wants lists (frontend: shared/wants/wants-list.model.ts, readWantsList)
    name: 'wants-lists',
    file: 'wants-lists.json',
    key: 'id',
    validate(l) {
      if (!isObj(l)) return 'Kein Objekt';
      const item = (i) =>
        isObj(i) && isStr(i.cardId) && /^\d+$/.test(i.cardId) && Number.isInteger(i.qty) && i.qty >= 1 &&
        Number.isInteger(i.checked) && i.checked >= 0 && Number.isInteger(i.done) && i.done >= 0 &&
        i.checked + i.done <= i.qty && typeof i.manual === 'boolean';
      const src = (s) =>
        s === undefined ||
        (isObj(s) && isStr(s.deckName) && isIds(s.main) && isIds(s.extra) && isIds(s.side) &&
          (s.mode === 'missing' || s.mode === 'all') && Array.isArray(s.sections) &&
          s.sections.every((x) => x === 'main' || x === 'extra' || x === 'side') &&
          (s.savedDeckId === undefined || isStr(s.savedDeckId)));
      const ok =
        isStr(l.id) && l.id !== '' && isStr(l.name) && Array.isArray(l.items) && l.items.every(item) && src(l.source) &&
        isStr(l.createdAt) && isStr(l.updatedAt) && l.schemaVersion === 1;
      return ok ? null : 'Ungültige Wants-Liste';
    },
  },
];

export const byName = new Map(COLLECTIONS.map((c) => [c.name, c]));
