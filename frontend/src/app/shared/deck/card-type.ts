/** Kinds in display order; each but skill/unknown has a --cm-card-<kind> colour token. */
export const CARD_KINDS = [
  'normal', 'effect', 'ritual', 'pendulum', 'fusion', 'synchro', 'xyz', 'link',
  'spell', 'trap', 'token', 'skill', 'unknown',
] as const;
export type CardKind = (typeof CARD_KINDS)[number];

export const CARD_CATEGORIES = ['monster', 'spell', 'trap', 'other'] as const;
export type CardCategory = (typeof CARD_CATEGORIES)[number];

export interface CardClass {
  kind: CardKind;
  category: CardCategory;
  pendulum: boolean;
}

const PLAIN: ReadonlySet<string> = new Set(CARD_KINDS.filter((k) => k !== 'pendulum' && k !== 'unknown'));
/** Frames that exist with a _pendulum suffix, and the kind they map to. */
const PENDULUM: Readonly<Record<string, CardKind>> = {
  normal: 'pendulum', effect: 'pendulum', ritual: 'pendulum', fusion: 'fusion', synchro: 'synchro', xyz: 'xyz',
};

/**
 * Maps YGOPRODeck's frameType to our kind. Main-deck pendulums (normal/effect/ritual_pendulum)
 * become 'pendulum'; extra-deck pendulums keep their extra frame (xyz_pendulum -> 'xyz').
 * Missing or unknown frames become 'unknown'.
 */
export function classifyCard(frameType: string | undefined): CardClass {
  const frame = (frameType ?? '').toLowerCase();
  const base = frame.endsWith('_pendulum') ? frame.slice(0, -'_pendulum'.length) : undefined;
  const kind: CardKind = base !== undefined
    ? (Object.hasOwn(PENDULUM, base) ? PENDULUM[base] : 'unknown')
    : PLAIN.has(frame) ? (frame as CardKind) : 'unknown';
  return { kind, category: categoryOf(kind), pendulum: base !== undefined && kind !== 'unknown' };
}

export function categoryOf(kind: CardKind): CardCategory {
  if (kind === 'spell' || kind === 'trap') return kind;
  return kind === 'token' || kind === 'skill' || kind === 'unknown' ? 'other' : 'monster';
}

/** CSS custom property holding the frame colour, or undefined if there is none. */
export function kindColorVar(kind: CardKind): string | undefined {
  return kind === 'skill' || kind === 'unknown' ? undefined : `var(--cm-card-${kind})`;
}
