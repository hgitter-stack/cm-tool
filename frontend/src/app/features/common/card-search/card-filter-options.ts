import { CardFilter, EMPTY_FILTER } from '../../../shared/cards/card-filter';

/** Labels (German source texts) for the extended card filter. */
export type ListKey = 'kinds' | 'monster' | 'ability' | 'spell' | 'trap' | 'attributes' | 'races' | 'markers' | 'ban';
export type RangeKey = 'level' | 'atk' | 'def' | 'link' | 'scale';

export type Opt = { value: string; label: string };
const o = (value: string, label = value): Opt => ({ value, label });

export const KINDS: Opt[] = [o('monster', 'Monster'), o('spell', 'Zauber'), o('trap', 'Falle')];
export const MONSTER: Opt[] = [
  o('normal', 'Normal'), o('effect', 'Effekt'), o('ritual', 'Ritual'), o('fusion', 'Fusion'), o('synchro', 'Synchro'), o('xyz', 'Xyz'), o('link', 'Link'),
];
export const ABILITY: Opt[] = [
  o('pendulum', 'Pendel'), o('tuner', 'Empfänger'), o('flip', 'Flipp'), o('toon', 'Toon'), o('spirit', 'Spirit'), o('union', 'Union'), o('gemini', 'Zwilling'),
];
export const SPELL: Opt[] = [o('Normal', 'Normal'), o('Quick-Play', 'Schnell'), o('Continuous', 'Permanent'), o('Field', 'Feld'), o('Equip', 'Ausrüstung'), o('Ritual', 'Ritual')];
export const TRAP: Opt[] = [o('Normal', 'Normal'), o('Continuous', 'Permanent'), o('Counter', 'Konter')];
export const ATTRIBUTES: Opt[] = [o('DARK', 'FINSTERNIS'), o('LIGHT', 'LICHT'), o('EARTH', 'ERDE'), o('WATER', 'WASSER'), o('FIRE', 'FEUER'), o('WIND', 'WIND'), o('DIVINE', 'GÖTTLICH')];
export const RACES: Opt[] = [
  o('Aqua', 'Aqua'), o('Beast', 'Ungeheuer'), o('Beast-Warrior', 'Ungeheuer-Krieger'), o('Creator-God', 'Schöpfergott'), o('Cyberse', 'Cyberse'), o('Dinosaur', 'Dinosaurier'),
  o('Divine-Beast', 'Göttliches Ungeheuer'), o('Dragon', 'Drache'), o('Fairy', 'Fee'), o('Fiend', 'Unterweltler'), o('Fish', 'Fisch'), o('Illusion', 'Illusion'), o('Insect', 'Insekt'),
  o('Machine', 'Maschine'), o('Plant', 'Pflanze'), o('Psychic', 'Psi'), o('Pyro', 'Pyro'), o('Reptile', 'Reptil'), o('Rock', 'Fels'), o('Sea Serpent', 'Seeschlange'),
  o('Spellcaster', 'Hexer'), o('Thunder', 'Donner'), o('Warrior', 'Krieger'), o('Winged Beast', 'Geflügeltes Ungeheuer'), o('Wyrm', 'Wyrm'), o('Zombie', 'Zombie'),
];
/** 3×3 arrow pad, centre empty. */
export const MARKERS: (Opt & { arrow: string })[] = [
  { ...o('Top-Left', 'oben links'), arrow: '↖' }, { ...o('Top', 'oben'), arrow: '↑' }, { ...o('Top-Right', 'oben rechts'), arrow: '↗' },
  { ...o('Left', 'links'), arrow: '←' }, { ...o('', ''), arrow: '' }, { ...o('Right', 'rechts'), arrow: '→' },
  { ...o('Bottom-Left', 'unten links'), arrow: '↙' }, { ...o('Bottom', 'unten'), arrow: '↓' }, { ...o('Bottom-Right', 'unten rechts'), arrow: '↘' },
];
export const BAN: Opt[] = [o('Forbidden', 'Verboten'), o('Limited', 'Limitiert'), o('Semi-Limited', 'Semi-limitiert')];

const LISTS: Record<ListKey, { opts: Opt[]; prefix?: string }> = {
  kinds: { opts: KINDS }, monster: { opts: MONSTER }, ability: { opts: ABILITY }, spell: { opts: SPELL, prefix: 'Zauber' }, trap: { opts: TRAP, prefix: 'Falle' },
  attributes: { opts: ATTRIBUTES }, races: { opts: RACES }, markers: { opts: MARKERS, prefix: 'Link-Pfeil' }, ban: { opts: BAN },
};
const RANGES: Record<RangeKey, string> = { level: 'Stufe / Rang', atk: 'ATK', def: 'DEF', link: 'Link-Wert', scale: 'Pendelbereich' };

/** One removable chip per active value or range; label parts are German source texts (translate each), range text is literal. */
export interface FilterChip {
  key: ListKey | RangeKey | 'text';
  value?: string;
  parts: string[];
  range?: string;
}

export function filterChips(f: CardFilter): FilterChip[] {
  const chips: FilterChip[] = [];
  for (const key of Object.keys(LISTS) as ListKey[]) {
    const { opts, prefix } = LISTS[key];
    for (const v of f[key]) chips.push({ key, value: v, parts: [...(prefix ? [prefix] : []), opts.find((x) => x.value === v)?.label ?? v] });
  }
  for (const key of Object.keys(RANGES) as RangeKey[]) {
    const { min, max } = f[key];
    if (min === null && max === null) continue;
    chips.push({ key, parts: [RANGES[key]], range: min === max ? String(min) : min === null ? `≤ ${max}` : max === null ? `≥ ${min}` : `${min}–${max}` });
  }
  const text = f.text.trim();
  if (text) chips.push({ key: 'text', parts: ['Beschreibung'], range: `„${text}“` });
  return chips;
}

export function removeChip(f: CardFilter, c: FilterChip): CardFilter {
  if (c.value === undefined) return { ...f, [c.key]: EMPTY_FILTER[c.key as RangeKey | 'text'] };
  return { ...f, [c.key]: (f[c.key as ListKey] as string[]).filter((v) => v !== c.value) };
}
