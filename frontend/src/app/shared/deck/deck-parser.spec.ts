import { parseDeckText, parseYdk, parseYdke } from './deck-parser';

/** Encodes passcodes the way ydke:// does: little-endian uint32, base64. */
const enc = (ids: number[]) =>
  btoa(String.fromCharCode(...ids.flatMap((n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255])));

describe('parseYdk', () => {
  it('splits main, extra and side and keeps order and duplicates', () => {
    const text = '#created by x\n#main\n46986414\n46986414\n89631139\n#extra\n44508094\n!side\n14558127\n';
    expect(parseYdk(text, 'a.ydk')).toEqual({
      name: 'a.ydk',
      main: ['46986414', '46986414', '89631139'],
      extra: ['44508094'],
      side: ['14558127'],
    });
  });

  it('handles CRLF, whitespace, case-insensitive headers and blank lines', () => {
    const d = parseYdk('  #MAIN \r\n\r\n 123 \r\n#Extra\r\n456\r\n!Side\r\n789');
    expect([d.main, d.extra, d.side]).toEqual([['123'], ['456'], ['789']]);
  });

  it('defaults to main before any header', () => {
    expect(parseYdk('111\n222').main).toEqual(['111', '222']);
  });

  it('strips leading zeros and trailing text after the number', () => {
    expect(parseYdk('#main\n00012345\n678 -- comment').main).toEqual(['12345', '678']);
  });

  it('ignores comments, other ! lines and non-numeric lines', () => {
    expect(parseYdk('#main\n#comment 1\n!other\nabc\n42').main).toEqual(['42']);
  });

  it('defaults the name to "Deck"', () => {
    expect(parseYdk('').name).toBe('Deck');
    expect(parseYdk('', '').name).toBe('Deck');
  });

  it('returns an empty deck for empty input', () => {
    expect(parseYdk('')).toEqual({ name: 'Deck', main: [], extra: [], side: [] });
  });
});

describe('parseYdke', () => {
  it('decodes all three sections', () => {
    const url = `ydke://${enc([46986414, 46986414])}!${enc([44508094])}!${enc([14558127])}!`;
    expect(parseYdke(url)).toEqual({
      name: 'ydke-Deck',
      main: ['46986414', '46986414'],
      extra: ['44508094'],
      side: ['14558127'],
    });
  });

  it('reads passcodes as unsigned', () => {
    expect(parseYdke(`ydke://${enc([4294967295])}!!`).main).toEqual(['4294967295']);
  });

  it('treats missing or empty sections as empty', () => {
    expect(parseYdke(`ydke://${enc([1])}`)).toEqual({ name: 'ydke-Deck', main: ['1'], extra: [], side: [] });
    expect(parseYdke('ydke://!!').main).toEqual([]);
  });

  it('ignores trailing bytes that do not make a full passcode', () => {
    const bytes = String.fromCharCode(1, 0, 0, 0, 9, 9);
    expect(parseYdke(`ydke://${btoa(bytes)}!!`).main).toEqual(['1']);
  });

  it('throws on invalid base64', () => {
    expect(() => parseYdke('ydke://***!!')).toThrow();
  });
});

describe('parseDeckText', () => {
  it('detects ydke links case-insensitively and trims', () => {
    expect(parseDeckText(`  YDKE://${enc([7])}!!  `).main).toEqual(['7']);
  });

  it('parses everything else as ydk text named "Eingefügtes Deck"', () => {
    const d = parseDeckText('#main\n5\n');
    expect(d.name).toBe('Eingefügtes Deck');
    expect(d.main).toEqual(['5']);
  });
});
