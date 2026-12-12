import { normalizeTags } from './saved-deck.mapper';
import { SavedDeck } from './saved-deck.model';

export interface DeckBackup {
  app: 'cm-tool';
  kind: 'saved-decks';
  version: 1;
  exportedAt: string;
  decks: SavedDeck[];
}

export function createBackup(decks: readonly SavedDeck[], now = new Date()): DeckBackup {
  return { app: 'cm-tool', kind: 'saved-decks', version: 1, exportedAt: now.toISOString(), decks: [...decks] };
}

export function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `cm-tool-decks-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => isStr(x) && /^\d+$/.test(x));

/** Returns a clean copy (tags normalized, unknown fields dropped) or null if the shape is wrong. */
export function readSavedDeck(v: unknown): SavedDeck | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  const ok =
    isStr(d['id']) && d['id'] !== '' && isStr(d['name']) && Array.isArray(d['tags']) && d['tags'].every(isStr) &&
    isIds(d['main']) && isIds(d['extra']) && isIds(d['side']) && (d['coverCardId'] === undefined || isStr(d['coverCardId'])) &&
    isStr(d['createdAt']) && isStr(d['updatedAt']) && d['schemaVersion'] === 1;
  if (!ok) return null;
  return {
    id: d['id'] as string,
    name: d['name'] as string,
    tags: normalizeTags(d['tags'] as string[]),
    main: d['main'] as string[],
    extra: d['extra'] as string[],
    side: d['side'] as string[],
    coverCardId: d['coverCardId'] as string | undefined,
    createdAt: d['createdAt'] as string,
    updatedAt: d['updatedAt'] as string,
    schemaVersion: 1,
  };
}

/** null if the text is not a cm-tool backup of a supported version; otherwise valid decks plus a count of broken ones. */
export function parseBackup(text: string): { decks: SavedDeck[]; invalid: number } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const b = raw as Partial<DeckBackup> | null;
  if (!b || b.app !== 'cm-tool' || b.kind !== 'saved-decks' || b.version !== 1 || !Array.isArray(b.decks)) return null;
  const decks = b.decks.map(readSavedDeck).filter((d): d is SavedDeck => d !== null);
  return { decks, invalid: b.decks.length - decks.length };
}

/** Same id: the newer updatedAt wins, otherwise skipped. Returns the decks to write and the counts. */
export function mergeDecks(existing: readonly SavedDeck[], incoming: readonly SavedDeck[]) {
  const byId = new Map(existing.map((d) => [d.id, d]));
  const save = new Map<string, SavedDeck>();
  let imported = 0, updated = 0, skipped = 0;
  for (const d of incoming) {
    const old = save.get(d.id) ?? byId.get(d.id);
    if (!old) imported++;
    else if (d.updatedAt > old.updatedAt) updated++;
    else {
      skipped++;
      continue;
    }
    save.set(d.id, d);
  }
  return { save: [...save.values()], imported, updated, skipped };
}
