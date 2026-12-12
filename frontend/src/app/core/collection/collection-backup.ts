import { CollectionEntry } from './collection.model';

export interface CollectionBackup {
  format: 'cm-tool-collection';
  version: 1;
  exportedAt: string;
  entries: CollectionEntry[];
}

export function createCollectionBackup(entries: Iterable<CollectionEntry>, now = new Date()): CollectionBackup {
  return { format: 'cm-tool-collection', version: 1, exportedAt: now.toISOString(), entries: [...entries] };
}

export function collectionBackupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `cm-tool-sammlung-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/** A clean copy, or null if the shape is wrong. */
function readEntry(v: unknown): CollectionEntry | null {
  if (!v || typeof v !== 'object') return null;
  const e = v as Record<string, unknown>;
  const ok =
    typeof e['cardId'] === 'string' && /^\d+$/.test(e['cardId']) &&
    Number.isInteger(e['count']) && (e['count'] as number) >= 1 &&
    typeof e['addedAt'] === 'string' && typeof e['updatedAt'] === 'string';
  return ok ? { cardId: e['cardId'] as string, count: e['count'] as number, addedAt: e['addedAt'] as string, updatedAt: e['updatedAt'] as string } : null;
}

/** null if the text is not a collection backup of a supported version; otherwise valid entries plus a count of broken ones. */
export function parseCollectionBackup(text: string): { entries: CollectionEntry[]; invalid: number } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const b = raw as Partial<CollectionBackup> | null;
  if (!b || b.format !== 'cm-tool-collection' || b.version !== 1 || !Array.isArray(b.entries)) return null;
  // the same card twice in one file: the higher count wins, as in a merge
  const entries = mergeCollections([], b.entries.map(readEntry).filter((e): e is CollectionEntry => e !== null));
  return { entries, invalid: b.entries.filter((e) => !readEntry(e)).length };
}

/** "Zusammenführen": per card the higher count wins. Returns the whole resulting collection. */
export function mergeCollections(existing: readonly CollectionEntry[], incoming: readonly CollectionEntry[]): CollectionEntry[] {
  const out = new Map(existing.map((e) => [e.cardId, e]));
  for (const e of incoming) {
    const old = out.get(e.cardId);
    if (!old || e.count > old.count) out.set(e.cardId, old ? { ...e, addedAt: old.addedAt < e.addedAt ? old.addedAt : e.addedAt } : e);
  }
  return [...out.values()];
}
