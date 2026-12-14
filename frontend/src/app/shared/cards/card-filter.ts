import type { CardInfo } from '../deck/deck.model';

/** From .. to, both optional. */
export interface NumRange {
  min: number | null;
  max: number | null;
}

export type FilterKind = 'monster' | 'spell' | 'trap';

/** Extended card search filter. Empty lists and open ranges mean "any". Values are the API's English ones. */
export interface CardFilter {
  kinds: FilterKind[];
  /** MONSTER_GROUPS keys of the frame (normal … link); a card matches if it is in any of them. */
  monster: string[];
  /** MONSTER_GROUPS keys of the abilities (pendulum, tuner, flip …); any of them, and together with monster. */
  ability: string[];
  /** Spell race: Normal, Quick-Play, Continuous, Field, Equip, Ritual. */
  spell: string[];
  /** Trap race: Normal, Continuous, Counter. */
  trap: string[];
  /** DARK, LIGHT, … */
  attributes: string[];
  /** Monster race: Spellcaster, Dragon, … */
  races: string[];
  level: NumRange;
  atk: NumRange;
  def: NumRange;
  link: NumRange;
  /** Link arrows the card must all have. */
  markers: string[];
  scale: NumRange;
  /** TCG banlist status: Forbidden, Limited, Semi-Limited. */
  ban: string[];
  /** Text the card's description (English or German) must contain, any case. */
  text: string;
}

const OPEN: NumRange = { min: null, max: null };
export const EMPTY_FILTER: CardFilter = {
  kinds: [], monster: [], ability: [], spell: [], trap: [], attributes: [], races: [],
  level: OPEN, atk: OPEN, def: OPEN, link: OPEN, markers: [], scale: OPEN, ban: [], text: '',
};

/** API monster types (type=) per group shown in the filter. */
export const MONSTER_GROUPS: Record<string, readonly string[]> = {
  normal: ['Normal Monster', 'Normal Tuner Monster', 'Pendulum Normal Monster'],
  effect: ['Effect Monster', 'Flip Effect Monster', 'Flip Tuner Effect Monster', 'Gemini Monster', 'Spirit Monster', 'Toon Monster', 'Tuner Monster', 'Union Effect Monster'],
  ritual: ['Ritual Monster', 'Ritual Effect Monster', 'Pendulum Effect Ritual Monster'],
  fusion: ['Fusion Monster', 'Pendulum Effect Fusion Monster'],
  synchro: ['Synchro Monster', 'Synchro Tuner Monster', 'Synchro Pendulum Effect Monster'],
  xyz: ['XYZ Monster', 'XYZ Pendulum Effect Monster'],
  link: ['Link Monster'],
  pendulum: ['Pendulum Effect Monster', 'Pendulum Flip Effect Monster', 'Pendulum Normal Monster', 'Pendulum Tuner Effect Monster', 'Pendulum Effect Ritual Monster', 'Pendulum Effect Fusion Monster', 'Synchro Pendulum Effect Monster', 'XYZ Pendulum Effect Monster'],
  tuner: ['Tuner Monster', 'Normal Tuner Monster', 'Flip Tuner Effect Monster', 'Pendulum Tuner Effect Monster', 'Synchro Tuner Monster'],
  flip: ['Flip Effect Monster', 'Flip Tuner Effect Monster', 'Pendulum Flip Effect Monster'],
  toon: ['Toon Monster'],
  spirit: ['Spirit Monster'],
  union: ['Union Effect Monster'],
  gemini: ['Gemini Monster'],
};
const ALL_MONSTER_TYPES = [...new Set(Object.values(MONSTER_GROUPS).flat())];

const isOpen = (r: NumRange) => r.min === null && r.max === null;
const monsterOnly = (f: CardFilter) =>
  !!(f.monster.length || f.ability.length || f.attributes.length || f.races.length || f.markers.length ||
    ![f.level, f.atk, f.def, f.link, f.scale].every(isOpen));

export function isFilterActive(f: CardFilter): boolean {
  return !!(f.kinds.length || f.spell.length || f.trap.length || f.ban.length || f.text.trim()) || monsterOnly(f);
}

/** Number of filter groups in use (for the badge on the filter button). */
export function activeFilterCount(f: CardFilter): number {
  const lists = [f.kinds, f.monster, f.ability, f.spell, f.trap, f.attributes, f.races, f.markers, f.ban].filter((l) => l.length).length;
  return lists + (f.text.trim() ? 1 : 0) + [f.level, f.atk, f.def, f.link, f.scale].filter((r) => !isOpen(r)).length;
}

/** Kinds the filter allows; a monster-only filter without kinds means monsters, a spell race means spells, and so on. [] = all. */
export function effectiveKinds(f: CardFilter): FilterKind[] {
  if (f.kinds.length) return f.kinds;
  const k: FilterKind[] = [];
  if (monsterOnly(f)) k.push('monster');
  if (f.spell.length) k.push('spell');
  if (f.trap.length) k.push('trap');
  return k;
}

export function kindOf(type: string | undefined): FilterKind | 'other' {
  if (!type) return 'other';
  if (type.includes('Spell')) return 'spell';
  if (type.includes('Trap')) return 'trap';
  return type.includes('Monster') ? 'monster' : 'other';
}

function inRange(v: number | undefined, r: NumRange): boolean {
  if (isOpen(r)) return true;
  if (v === undefined || v === null) return false;
  return (r.min === null || v >= r.min) && (r.max === null || v <= r.max);
}

/** Exact check of a card against the filter (the API can only pre-filter). */
export function matchesFilter(info: CardInfo | undefined, f: CardFilter): boolean {
  if (!info) return false;
  const kinds = effectiveKinds(f);
  const kind = kindOf(info.type);
  if (kinds.length && !kinds.includes(kind as FilterKind)) return false;
  if (f.ban.length && !f.ban.includes(info.banTcg ?? '')) return false;
  const text = f.text.trim().toLowerCase();
  if (text && ![info.desc, info.descDe].some((d) => d?.toLowerCase().includes(text))) return false;
  if (kind === 'spell') return !f.spell.length || f.spell.includes(info.race ?? '');
  if (kind === 'trap') return !f.trap.length || f.trap.includes(info.race ?? '');
  if (kind !== 'monster') return true;
  const inGroups = (groups: string[]) => !groups.length || groups.some((g) => MONSTER_GROUPS[g]?.includes(info.type));
  if (!inGroups(f.monster) || !inGroups(f.ability)) return false;
  if (f.attributes.length && !f.attributes.includes((info.attribute ?? '').toUpperCase())) return false;
  if (f.races.length && !f.races.includes(info.race ?? '')) return false;
  if (f.markers.length && !f.markers.every((m) => info.linkmarkers?.includes(m))) return false;
  return inRange(info.level, f.level) && inRange(info.atk, f.atk) && inRange(info.def, f.def) && inRange(info.linkval, f.link) && inRange(info.scale, f.scale);
}

/** One comparison per stat is all the API takes: the lower bound if set, else the upper one. */
function bound(r: NumRange): string | undefined {
  if (r.min !== null && r.min === r.max) return String(r.min);
  // 0 to x: the upper bound narrows more
  if (r.min !== null && (r.min > 0 || r.max === null)) return 'gte' + r.min;
  if (r.max !== null) return 'lte' + r.max;
  return undefined;
}

/** YGOPRODeck cardinfo.php parameters that narrow the search without dropping a matching card. */
export function filterParams(f: CardFilter): Record<string, string> {
  const p: Record<string, string> = {};
  const kinds = effectiveKinds(f);
  if (kinds.length) {
    const union = (groups: string[]) => (groups.length ? groups.flatMap((g) => MONSTER_GROUPS[g] ?? []) : ALL_MONSTER_TYPES);
    const ability = new Set(union(f.ability));
    const monsterTypes = union(f.monster).filter((t) => ability.has(t));
    const types = kinds.flatMap((k) => (k === 'spell' ? ['Spell Card'] : k === 'trap' ? ['Trap Card'] : monsterTypes));
    p['type'] = [...new Set(types)].join(',');
    const races = kinds.map((k) => (k === 'spell' ? f.spell : k === 'trap' ? f.trap : f.races));
    // race= applies to every kind, so send it only if each kind narrows by race
    if (races.every((r) => r.length)) p['race'] = [...new Set(races.flat())].join(',');
  }
  if (kinds.length === 1 && kinds[0] === 'monster') {
    if (f.attributes.length) p['attribute'] = f.attributes.join(',').toLowerCase();
    for (const [key, r] of [['level', f.level], ['atk', f.atk], ['def', f.def], ['link', f.link], ['scale', f.scale]] as const) {
      const b = bound(r);
      if (b) p[key] = b;
    }
    if (f.markers.length) p['linkmarker'] = f.markers.join(',');
  }
  if (f.ban.length) p['banlist'] = 'tcg';
  if (f.text.trim()) p['desc'] = f.text.trim();
  return p;
}
