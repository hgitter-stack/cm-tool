import { Translate, interpolate } from '../../core/i18n/language.service';
import { DECK_SECTIONS, Deck, DeckSection, NameLookup } from './deck.model';

/** Pure deck edits: each returns a new Deck, the input stays untouched (signals compare by reference). */

/** Fusion, Synchro, Xyz and Link frames (also their pendulum variants) belong in the Extra Deck. */
export function isExtraDeckCard(frameType: string | undefined): boolean {
  return /^(fusion|synchro|xyz|link)/.test(frameType ?? '');
}

export function addCard(deck: Deck, section: DeckSection, id: string): Deck {
  return changeCount(deck, section, id, 1);
}

/** +n inserts copies after the last copy (keeps the row together), -n removes the last copies. */
export function changeCount(deck: Deck, section: DeckSection, id: string, delta: number): Deck {
  const ids = [...deck[section]];
  for (let i = 0; i < delta; i++) {
    const last = ids.lastIndexOf(id);
    ids.splice(last < 0 ? ids.length : last + 1, 0, id);
  }
  for (let i = 0; i > delta; i--) {
    const last = ids.lastIndexOf(id);
    if (last < 0) break;
    ids.splice(last, 1);
  }
  return { ...deck, [section]: ids };
}

export function removeCard(deck: Deck, section: DeckSection, id: string): Deck {
  return { ...deck, [section]: deck[section].filter((x) => x !== id) };
}

/** Moves one copy; nothing happens if the card is not in `from`. */
export function moveCard(deck: Deck, from: DeckSection, to: DeckSection, id: string): Deck {
  if (from === to || !deck[from].includes(id)) return deck;
  return addCard(changeCount(deck, from, id, -1), to, id);
}

export interface DeckWarning {
  /** Section the warning is about; undefined for copy-limit warnings over the whole deck. */
  section?: DeckSection;
  /** Card the warning is about (first passcode seen). */
  id?: string;
  text: string;
}

const SIZE: Record<DeckSection, { min: number; max: number; label: string }> = {
  main: { min: 40, max: 60, label: 'Main Deck' },
  extra: { min: 0, max: 15, label: 'Extra Deck' },
  side: { min: 0, max: 15, label: 'Side Deck' },
};

/** Copies allowed by TCG banlist status (ban_tcg); anything else 3. */
const BAN_LIMIT: Record<string, { max: number; text: string }> = {
  Forbidden: { max: 0, text: '{name}: {qty}× im Deck, die Karte ist verboten (TCG).' },
  Limited: { max: 1, text: '{name}: {qty} Exemplare, limitiert (TCG) erlaubt höchstens 1.' },
  'Semi-Limited': { max: 2, text: '{name}: {qty} Exemplare, semi-limitiert (TCG) erlaubt höchstens 2.' },
};

/**
 * Rule hints, never blocking: 40–60 Main, at most 15 Extra and Side, at most 3 copies per card
 * over all sections, fewer for cards on the TCG banlist (banOf gives ban_tcg; without it the banlist is ignored).
 * Copies are counted by name (alternate artworks share a name), unknown cards by passcode.
 */
export function validateDeck(deck: Deck, nameOf: NameLookup, t: Translate = interpolate, banOf: (id: string) => string | undefined = () => undefined): DeckWarning[] {
  const out: DeckWarning[] = [];
  for (const s of DECK_SECTIONS) {
    const n = deck[s].length;
    const { min, max, label } = SIZE[s];
    if (n > max) out.push({ section: s, text: t('{label}: {n} Karten, erlaubt sind höchstens {max}.', { label, n, max }) });
    else if (n < min) out.push({ section: s, text: t('{label}: {n} Karten, nötig sind mindestens {min}.', { label, n, min }) });
  }
  const copies = new Map<string, { id: string; qty: number }>();
  for (const id of DECK_SECTIONS.flatMap((s) => deck[s])) {
    const key = nameOf(id) ?? 'id:' + id;
    const hit = copies.get(key);
    if (hit) hit.qty++;
    else copies.set(key, { id, qty: 1 });
  }
  for (const [key, { id, qty }] of copies) {
    const name = key.startsWith('id:') ? id : key;
    const ban = BAN_LIMIT[banOf(id) ?? ''];
    if (ban && qty > ban.max) out.push({ id, text: t(ban.text, { name, qty }) });
    else if (qty > 3) out.push({ id, text: t('{name}: {qty} Exemplare, erlaubt sind höchstens 3.', { name, qty }) });
  }
  return out;
}
