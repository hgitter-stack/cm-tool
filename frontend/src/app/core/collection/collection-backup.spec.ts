import { collectionBackupFileName, createCollectionBackup, mergeCollections, parseCollectionBackup } from './collection-backup';
import { CollectionEntry } from './collection.model';

const e = (cardId: string, count = 1, addedAt = '2026-01-01T00:00:00.000Z'): CollectionEntry => ({ cardId, count, addedAt, updatedAt: addedAt });

describe('collection-backup', () => {
  it('round-trips a backup', () => {
    const b = createCollectionBackup([e('1', 3), e('2')], new Date('2026-12-11T10:00:00Z'));
    expect(b).toMatchObject({ format: 'cm-tool-collection', version: 1, exportedAt: '2026-12-11T10:00:00.000Z' });
    expect(parseCollectionBackup(JSON.stringify(b))).toEqual({ entries: [e('1', 3), e('2')], invalid: 0 });
    expect(collectionBackupFileName(new Date(2026, 0, 5))).toBe('cm-tool-sammlung-2026-01-05.json');
  });

  it('rejects other files and versions', () => {
    expect(parseCollectionBackup('nope')).toBeNull();
    expect(parseCollectionBackup('null')).toBeNull();
    expect(parseCollectionBackup('{"format":"cm-tool-collection","version":2,"entries":[]}')).toBeNull();
    expect(parseCollectionBackup('{"app":"cm-tool","kind":"saved-decks","version":1,"decks":[]}')).toBeNull();
  });

  it('drops broken entries and counts them, merges duplicates', () => {
    const text = JSON.stringify({
      ...createCollectionBackup([]),
      entries: [e('1'), { ...e('2'), count: 0 }, { ...e('3'), count: 1.5 }, { ...e('x') }, null, { cardId: '4', count: 2 }, e('1', 4)],
    });
    expect(parseCollectionBackup(text)).toEqual({ entries: [e('1', 4)], invalid: 5 });
  });

  it('merges: higher count wins, earliest addedAt stays', () => {
    const m = mergeCollections([e('1', 3, '2026-01-01'), e('2', 2)], [e('1', 2), e('2', 5, '2026-03-01'), e('3')]);
    expect(m).toEqual([e('1', 3, '2026-01-01'), { ...e('2', 5, '2026-03-01'), addedAt: '2026-01-01T00:00:00.000Z' }, e('3')]);
  });
});
