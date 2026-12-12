/** Opening hand size; "+1" draws one more card from the rest of the deck. */
export const HAND_SIZE = 5;

/** A shuffled copy (Fisher-Yates); the input stays as it is. random must return values in [0, 1). */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Splits a shuffled Main Deck into the top `drawn` cards (the hand) and what is left. */
export function splitHand(shuffled: readonly string[], drawn: number): { hand: string[]; rest: string[] } {
  const n = Math.max(0, Math.min(drawn, shuffled.length));
  return { hand: shuffled.slice(0, n), rest: shuffled.slice(n) };
}
