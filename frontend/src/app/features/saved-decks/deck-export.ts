import { Deck } from '../../shared/deck/deck.model';
import { SavedDeck } from '../../shared/deck/saved-deck.model';

// loaded on demand (see README „Bundle-Größe“)
const serializer = () => import('../../shared/deck/deck-serializer');
const backupCode = () => import('../../shared/deck/deck-backup');

type Cards = Pick<Deck, 'name' | 'main' | 'extra' | 'side'>;

/** Single-deck and full exports, shared by the list and the editor. */
export function download(text: string, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fileBase = (name: string) => name.replace(/[\\/:*?"<>|]/g, '_') || 'Deck';

export async function downloadYdk(deck: Cards): Promise<void> {
  const { toYdk } = await serializer();
  download(toYdk(deck), `${fileBase(deck.name)}.ydk`, 'text/plain');
}

/** Rejects if the browser blocks the clipboard. */
export async function copyYdke(deck: Cards): Promise<void> {
  const { toYdke } = await serializer();
  await navigator.clipboard.writeText(toYdke(deck));
}

/** A backup file holding this one deck; "Importieren" reads it like a full backup. */
export async function downloadDeckBackup(deck: SavedDeck): Promise<void> {
  const { createBackup } = await backupCode();
  download(JSON.stringify(createBackup([deck]), null, 2), `${fileBase(deck.name)}.json`, 'application/json');
}

export async function downloadAllBackup(decks: readonly SavedDeck[]): Promise<void> {
  const { backupFileName, createBackup } = await backupCode();
  download(JSON.stringify(createBackup(decks), null, 2), backupFileName(), 'application/json');
}
