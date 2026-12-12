import { Deck, DeckSection } from './deck.model';

/** Parses the text of a .ydk file. Never throws; unknown lines are ignored. */
export function parseYdk(text: string, name = 'Deck'): Deck {
  const deck: Deck = { main: [], extra: [], side: [], name: name || 'Deck' };
  let cur: DeckSection = 'main';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const l = line.toLowerCase();
    if (l.startsWith('#main')) cur = 'main';
    else if (l.startsWith('#extra')) cur = 'extra';
    else if (l.startsWith('!side')) cur = 'side';
    else if (!line.startsWith('#') && !line.startsWith('!')) {
      const id = line.match(/^\d+/);
      if (id) deck[cur].push(String(+id[0]));
    }
  }
  return deck;
}

/** Parses a ydke:// link (base64 little-endian uint32 passcodes per section). Throws on invalid base64. */
export function parseYdke(url: string): Deck {
  const [main, extra, side] = url.trim().slice('ydke://'.length).split('!');
  return { main: decode(main), extra: decode(extra), side: decode(side), name: 'ydke-Deck' };
}

/** Parses pasted text: a ydke:// link or .ydk content. */
export function parseDeckText(text: string): Deck {
  const t = text.trim();
  return t.toLowerCase().startsWith('ydke://') ? parseYdke(t) : parseYdk(t, 'Eingefügtes Deck');
}

function decode(b64: string | undefined): string[] {
  if (!b64) return [];
  const bin = atob(b64);
  const out: string[] = [];
  for (let i = 0; i + 3 < bin.length; i += 4) {
    const n =
      bin.charCodeAt(i) |
      (bin.charCodeAt(i + 1) << 8) |
      (bin.charCodeAt(i + 2) << 16) |
      (bin.charCodeAt(i + 3) << 24);
    out.push(String(n >>> 0));
  }
  return out;
}
