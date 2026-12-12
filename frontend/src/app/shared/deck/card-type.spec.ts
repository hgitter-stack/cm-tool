import { CARD_KINDS, categoryOf, classifyCard, kindColorVar } from './card-type';

describe('classifyCard', () => {
  it.each([
    ['normal', 'normal', 'monster'],
    ['effect', 'effect', 'monster'],
    ['ritual', 'ritual', 'monster'],
    ['fusion', 'fusion', 'monster'],
    ['synchro', 'synchro', 'monster'],
    ['xyz', 'xyz', 'monster'],
    ['link', 'link', 'monster'],
    ['spell', 'spell', 'spell'],
    ['trap', 'trap', 'trap'],
    ['token', 'token', 'other'],
    ['skill', 'skill', 'other'],
  ] as const)('maps %s to %s / %s', (frame, kind, category) => {
    expect(classifyCard(frame)).toEqual({ kind, category, pendulum: false });
  });

  it.each(['normal_pendulum', 'effect_pendulum', 'ritual_pendulum'])('main-deck %s becomes pendulum', (frame) => {
    expect(classifyCard(frame)).toEqual({ kind: 'pendulum', category: 'monster', pendulum: true });
  });

  it.each([
    ['fusion_pendulum', 'fusion'],
    ['synchro_pendulum', 'synchro'],
    ['xyz_pendulum', 'xyz'],
  ] as const)('extra-deck %s keeps its frame %s', (frame, kind) => {
    expect(classifyCard(frame)).toEqual({ kind, category: 'monster', pendulum: true });
  });

  it('is case-insensitive', () => {
    expect(classifyCard('XYZ').kind).toBe('xyz');
  });

  it.each([undefined, '', 'banana', 'pendulum', 'unknown', 'spell_pendulum', 'link_pendulum', '_pendulum', 'constructor_pendulum'])('maps %s to unknown', (frame) => {
    expect(classifyCard(frame)).toEqual({ kind: 'unknown', category: 'other', pendulum: false });
  });
});

describe('categoryOf / kindColorVar', () => {
  it('gives every kind a category', () => {
    for (const k of CARD_KINDS) expect(['monster', 'spell', 'trap', 'other']).toContain(categoryOf(k));
  });

  it('points to the --cm-card token, except skill and unknown', () => {
    expect(kindColorVar('xyz')).toBe('var(--cm-card-xyz)');
    expect(kindColorVar('pendulum')).toBe('var(--cm-card-pendulum)');
    expect(kindColorVar('skill')).toBeUndefined();
    expect(kindColorVar('unknown')).toBeUndefined();
  });
});
