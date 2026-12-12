import { backupFileName, createBackup, mergeDecks, parseBackup } from './deck-backup';
import { SavedDeck } from './saved-deck.model';

const d = (id: string, updatedAt = '2026-01-01T00:00:00.000Z', name = id): SavedDeck => ({
  id,
  name,
  tags: ['A'],
  main: ['1'],
  extra: [],
  side: [],
  coverCardId: '1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt,
  schemaVersion: 1,
});

describe('deck-backup', () => {
  it('round-trips a backup', () => {
    const b = createBackup([d('a'), d('b')], new Date('2026-12-11T10:00:00Z'));
    expect(b).toMatchObject({ app: 'cm-tool', kind: 'saved-decks', version: 1, exportedAt: '2026-12-11T10:00:00.000Z' });
    expect(parseBackup(JSON.stringify(b))).toEqual({ decks: [d('a'), d('b')], invalid: 0 });
    expect(backupFileName(new Date(2026, 0, 5))).toBe('cm-tool-decks-2026-01-05.json');
  });

  it('rejects other files and versions, counts broken decks', () => {
    expect(parseBackup('nope')).toBeNull();
    expect(parseBackup('{"app":"cm-tool","kind":"saved-decks","version":2,"decks":[]}')).toBeNull();
    expect(parseBackup('{"app":"other","kind":"saved-decks","version":1,"decks":[]}')).toBeNull();
    const text = JSON.stringify({ ...createBackup([d('a')]), decks: [d('a'), { ...d('b'), main: ['x'] }, null, { ...d('c'), tags: [' A ', 'a'] }] });
    const r = parseBackup(text)!;
    expect(r.invalid).toBe(2);
    expect(r.decks.map((x) => x.id)).toEqual(['a', 'c']);
    expect(r.decks[1].tags).toEqual(['A']);
  });

  it('merges: new imported, newer updated, older or equal skipped', () => {
    const existing = [d('a', '2026-02-01T00:00:00.000Z'), d('b', '2026-02-01T00:00:00.000Z')];
    const incoming = [d('a', '2026-03-01T00:00:00.000Z'), d('b', '2026-01-01T00:00:00.000Z'), d('c'), d('c')];
    const m = mergeDecks(existing, incoming);
    expect(m).toMatchObject({ imported: 1, updated: 1, skipped: 2 });
    expect(m.save.map((x) => x.id)).toEqual(['a', 'c']);
  });
});
