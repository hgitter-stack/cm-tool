import type { CardInfo } from '../deck/deck.model';
import { EMPTY_FILTER, activeFilterCount, filterParams, isFilterActive, matchesFilter } from './card-filter';

const ash: CardInfo = { name: 'Ash Blossom', type: 'Tuner Monster', frameType: 'effect', attribute: 'FIRE', race: 'Zombie', level: 3, atk: 0, def: 1800, banTcg: undefined };
const accesscode: CardInfo = { name: 'Accesscode Talker', type: 'Link Monster', frameType: 'link', attribute: 'DARK', race: 'Cyberse', linkval: 4, atk: 2300, linkmarkers: ['Top', 'Bottom-Left', 'Bottom', 'Bottom-Right'] };
const cbtg: CardInfo = { name: 'Called by the Grave', type: 'Spell Card', frameType: 'spell', race: 'Quick-Play', banTcg: 'Limited' };
const solemn: CardInfo = { name: 'Solemn Judgment', type: 'Trap Card', frameType: 'trap', race: 'Counter' };

describe('card filter', () => {
  it('is inactive when empty and counts used groups', () => {
    expect(isFilterActive(EMPTY_FILTER)).toBe(false);
    expect(filterParams(EMPTY_FILTER)).toEqual({});
    expect(activeFilterCount({ ...EMPTY_FILTER, kinds: ['spell'], atk: { min: 1000, max: null } })).toBe(2);
  });

  it('treats monster filters without a kind as monsters only', () => {
    const f = { ...EMPTY_FILTER, attributes: ['FIRE'] };
    expect(matchesFilter(ash, f)).toBe(true);
    expect(matchesFilter(accesscode, f)).toBe(false);
    expect(matchesFilter(cbtg, f)).toBe(false);
    expect(filterParams(f)).toMatchObject({ attribute: 'fire' });
    expect(filterParams(f)['type']).toContain('Link Monster');
  });

  it('checks ranges on both ends, sends one bound to the API', () => {
    const f = { ...EMPTY_FILTER, atk: { min: 2000, max: 2500 } };
    expect(matchesFilter(accesscode, f)).toBe(true);
    expect(matchesFilter(ash, f)).toBe(false);
    expect(filterParams(f)).toMatchObject({ atk: 'gte2000' });
    expect(filterParams({ ...EMPTY_FILTER, level: { min: null, max: 4 } })).toMatchObject({ level: 'lte4' });
    expect(filterParams({ ...EMPTY_FILTER, atk: { min: 0, max: 500 } })).toMatchObject({ atk: 'lte500' });
    expect(filterParams({ ...EMPTY_FILTER, link: { min: 4, max: 4 }, scale: { min: 1, max: 3 }, markers: ['Top', 'Bottom'] })).toMatchObject({ link: '4', scale: 'gte1', linkmarker: 'Top,Bottom' });
  });

  it('filters spell and trap kinds and sends race only when every kind narrows by race', () => {
    const f = { ...EMPTY_FILTER, kinds: ['spell', 'trap'] as const, spell: ['Quick-Play'] };
    expect(matchesFilter(cbtg, { ...f, kinds: [...f.kinds] })).toBe(true);
    expect(matchesFilter(solemn, { ...f, kinds: [...f.kinds] })).toBe(true);
    expect(filterParams({ ...f, kinds: [...f.kinds] })).toEqual({ type: 'Spell Card,Trap Card' });
    expect(filterParams({ ...f, kinds: [...f.kinds], trap: ['Counter'] })).toEqual({ type: 'Spell Card,Trap Card', race: 'Quick-Play,Counter' });
  });

  it('matches text in the English or German description', () => {
    const f = { ...EMPTY_FILTER, text: ' Negate ' };
    expect(isFilterActive(f)).toBe(true);
    expect(isFilterActive({ ...EMPTY_FILTER, text: '  ' })).toBe(false);
    expect(activeFilterCount(f)).toBe(1);
    expect(filterParams(f)).toEqual({ desc: 'Negate' });
    expect(matchesFilter({ ...cbtg, desc: 'Banish it, and NEGATE its effects.' }, f)).toBe(true);
    expect(matchesFilter({ ...ash, desc: 'Draw 1 card.' }, f)).toBe(false);
    expect(matchesFilter({ ...ash, desc: 'Draw 1 card.', descDe: 'Ziehe 1 Karte.' }, { ...EMPTY_FILTER, text: 'ziehe' })).toBe(true);
    expect(matchesFilter(ash, f)).toBe(false);
  });

  it('matches monster groups, link arrows and banlist status', () => {
    expect(matchesFilter(ash, { ...EMPTY_FILTER, monster: ['tuner'] })).toBe(true);
    expect(matchesFilter(ash, { ...EMPTY_FILTER, monster: ['link'] })).toBe(false);
    expect(matchesFilter(ash, { ...EMPTY_FILTER, monster: ['effect'], ability: ['tuner'] })).toBe(true);
    expect(matchesFilter(ash, { ...EMPTY_FILTER, monster: ['synchro'], ability: ['tuner'] })).toBe(false);
    expect(filterParams({ ...EMPTY_FILTER, monster: ['synchro'], ability: ['tuner'] })).toEqual({ type: 'Synchro Tuner Monster' });
    expect(matchesFilter(accesscode, { ...EMPTY_FILTER, markers: ['Top', 'Bottom'] })).toBe(true);
    expect(matchesFilter(accesscode, { ...EMPTY_FILTER, markers: ['Left'] })).toBe(false);
    const ban = { ...EMPTY_FILTER, ban: ['Limited', 'Forbidden'] };
    expect(matchesFilter(cbtg, ban)).toBe(true);
    expect(matchesFilter(solemn, ban)).toBe(false);
    expect(filterParams(ban)).toEqual({ banlist: 'tcg' });
  });
});
