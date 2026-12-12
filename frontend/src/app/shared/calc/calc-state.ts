import { DECK_SECTIONS, Deck } from '../deck/deck.model';
import { Category, CondOp, Condition, atLeast, handProbability, hitDistribution } from './hypergeometric';

export const MAX_DRAWN = 10;
export const MAX_GROUPS = 8;
export const MAX_DECK = 100;
/** Deck size when no deck is picked. */
export const DEFAULT_DECK_SIZE = 40;

export interface CalcGroup {
  id: string;
  name: string;
  /** Picked cards: the first passcode of each name in the Main Deck (alternate artworks count together). */
  cards: string[];
  /** Copies typed in by hand; null = count the picked cards. A typed count makes the group stand alone (no overlap). */
  manual: number | null;
  /** Bars from this many hits on are highlighted, with "at least" shown below the chart. */
  chartMin: number;
}

export interface CalcCondition {
  groupId: string;
  op: CondOp;
  count: number;
}

/** Everything the calculator remembers per deck. */
export interface CalcState {
  drawn: number;
  /** null = size of the Main Deck. */
  deckSize: number | null;
  groups: CalcGroup[];
  /** Conditions in a block are joined with AND, blocks with OR. */
  blocks: CalcCondition[][];
}

let seq = 0;
export function newId(): string {
  return Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
}

export function defaultState(): CalcState {
  const id = newId();
  return {
    drawn: 5,
    deckSize: null,
    groups: [{ id, name: 'Starter', cards: [], manual: null, chartMin: 1 }],
    blocks: [[{ groupId: id, op: 'min', count: 1 }]],
  };
}

const clampInt = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null;

/** Checks a stored value; drops what does not fit. null if nothing usable. */
export function readCalcState(v: unknown): CalcState | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const drawn = clampInt(o['drawn'], 1, MAX_DRAWN) ?? 5;
  const deckSize = o['deckSize'] === null ? null : clampInt(o['deckSize'], 1, MAX_DECK);
  const groups: CalcGroup[] = [];
  for (const g of Array.isArray(o['groups']) ? o['groups'] : []) {
    if (!g || typeof g !== 'object' || groups.length >= MAX_GROUPS) continue;
    const r = g as Record<string, unknown>;
    if (typeof r['id'] !== 'string' || !r['id'] || groups.some((x) => x.id === r['id'])) continue;
    groups.push({
      id: r['id'],
      name: typeof r['name'] === 'string' ? r['name'].slice(0, 40) : '',
      cards: Array.isArray(r['cards']) ? [...new Set(r['cards'].filter((c): c is string => typeof c === 'string' && /^\d+$/.test(c)))] : [],
      manual: r['manual'] === null ? null : clampInt(r['manual'], 0, MAX_DECK),
      chartMin: clampInt(r['chartMin'], 0, MAX_DRAWN) ?? 1,
    });
  }
  const ids = new Set(groups.map((g) => g.id));
  const blocks: CalcCondition[][] = [];
  for (const b of Array.isArray(o['blocks']) ? o['blocks'] : []) {
    if (!Array.isArray(b)) continue;
    const conds: CalcCondition[] = [];
    for (const c of b) {
      if (!c || typeof c !== 'object') continue;
      const r = c as Record<string, unknown>;
      const op = r['op'];
      const count = clampInt(r['count'], 0, MAX_DRAWN);
      if (typeof r['groupId'] === 'string' && ids.has(r['groupId']) && (op === 'min' || op === 'max' || op === 'exact') && count !== null) {
        conds.push({ groupId: r['groupId'], op, count });
      }
    }
    if (conds.length) blocks.push(conds);
  }
  return { drawn, deckSize: deckSize ?? null, groups, blocks };
}

/** Splits the Main Deck into categories of cards that share the same groups. `main` holds the same keys as CalcGroup.cards. */
export function buildCategories(main: readonly string[], groups: readonly CalcGroup[]): Category[] {
  const out: Category[] = [];
  const byKey = new Map<string, Category>();
  groups.forEach((g, i) => {
    if (g.manual !== null) out.push({ size: g.manual, groups: [i] });
  });
  for (const id of main) {
    const gs = groups.flatMap((g, i) => (g.manual === null && g.cards.includes(id) ? [i] : []));
    if (!gs.length) continue;
    const key = gs.join(',');
    const hit = byKey.get(key);
    if (hit) hit.size++;
    else {
      const c = { size: 1, groups: gs };
      byKey.set(key, c);
      out.push(c);
    }
  }
  return out;
}

export interface CalcResult {
  deckSize: number;
  drawn: number;
  /** Copies per group, in group order. */
  groupSizes: number[];
  /** Chance of exactly 0, 1, … hits per group. */
  distributions: number[][];
  /** Chance of at least chartMin hits per group. */
  atLeast: number[];
  /** Chance that all conditions hold; null without conditions. */
  total: number | null;
}

export function evaluate(state: CalcState, main: readonly string[]): CalcResult {
  const categories = buildCategories(main, state.groups);
  const groupSizes = state.groups.map((_, i) => categories.reduce((s, c) => s + (c.groups.includes(i) ? c.size : 0), 0));
  const inGroups = categories.reduce((s, c) => s + c.size, 0);
  const deckSize = Math.max(state.deckSize ?? (main.length || DEFAULT_DECK_SIZE), inGroups, 1);
  const drawn = Math.min(state.drawn, deckSize);
  const distributions = groupSizes.map((k) => hitDistribution(deckSize, k, drawn));
  const index = new Map(state.groups.map((g, i) => [g.id, i]));
  const blocks: Condition[][] = state.blocks.map((b) =>
    b.flatMap((c) => (index.has(c.groupId) ? [{ group: index.get(c.groupId)!, op: c.op, count: c.count }] : [])),
  );
  return {
    deckSize,
    drawn,
    groupSizes,
    distributions,
    atLeast: distributions.map((d, i) => atLeast(d, state.groups[i].chartMin)),
    total: handProbability(deckSize, drawn, categories, blocks, state.groups.length),
  };
}

/** Storage key per deck: saved decks by id, others by a hash of their cards (like the price selection). */
export function calcStorageKey(deck: Deck | null, savedId?: string | null): string {
  if (savedId) return 'cmCalc:saved:' + savedId;
  if (!deck) return 'cmCalc:manual';
  const text = DECK_SECTIONS.map((s) => deck[s].join(',')).join('|');
  let h = 0x811c9dc5; // FNV-1a, 32 bit
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return 'cmCalc:' + (h >>> 0).toString(36);
}
