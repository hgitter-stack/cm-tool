import { SavedDeck } from './saved-deck.model';
import { collectTags, filterDecks, relativeDate, sortDecks } from './saved-deck-filter';

const d = (name: string, tags: string[], createdAt: string, updatedAt: string): SavedDeck => ({
  id: name,
  name,
  tags,
  main: [],
  extra: [],
  side: [],
  createdAt,
  updatedAt,
  schemaVersion: 1,
});
const decks = [
  d('Snake-Eye', ['Fire', 'TCG'], '2026-01-01', '2026-03-01'),
  d('branded', ['TCG'], '2026-02-01', '2026-02-01'),
  d('Tenpai', ['fire', 'OCG'], '2026-03-01', '2026-01-15'),
];
const names = (x: SavedDeck[]) => x.map((v) => v.name);

describe('saved-deck-filter', () => {
  it('searches name and tags, case-insensitive substring', () => {
    expect(names(filterDecks(decks, 'SNAKE', []))).toEqual(['Snake-Eye']);
    expect(names(filterDecks(decks, 'ocg', []))).toEqual(['Tenpai']);
    expect(names(filterDecks(decks, '  ', []))).toHaveLength(3);
  });

  it('filters tags with AND', () => {
    expect(names(filterDecks(decks, '', ['FIRE']))).toEqual(['Snake-Eye', 'Tenpai']);
    expect(names(filterDecks(decks, '', ['fire', 'tcg']))).toEqual(['Snake-Eye']);
    expect(names(filterDecks(decks, 'tenpai', ['TCG']))).toEqual([]);
  });

  it('sorts by updated, created and name', () => {
    expect(names(sortDecks(decks, 'updated'))).toEqual(['Snake-Eye', 'branded', 'Tenpai']);
    expect(names(sortDecks(decks, 'created'))).toEqual(['Tenpai', 'branded', 'Snake-Eye']);
    expect(names(sortDecks(decks, 'name'))).toEqual(['branded', 'Snake-Eye', 'Tenpai']);
  });

  it('collects tags once per spelling', () => {
    expect(collectTags(decks)).toEqual(['Fire', 'OCG', 'TCG']);
  });

  it('formats relative dates in German', () => {
    const now = Date.parse('2026-12-11T12:00:00Z');
    expect(relativeDate('2026-12-11T11:59:50Z', now)).toBe('gerade eben');
    expect(relativeDate('2026-12-10T12:00:00Z', now)).toBe('gestern');
    expect(relativeDate('2026-12-08T12:00:00Z', now)).toBe('vor 3 Tagen');
  });
});
