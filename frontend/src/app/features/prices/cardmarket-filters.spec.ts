import { LANGUAGES, NO_FILTERS, cardmarketSearchUrl, describeFilters, restoreFilters } from './cardmarket-filters';

describe('cardmarket filters', () => {
  it('builds a search link with only the chosen filters', () => {
    expect(cardmarketSearchUrl('Ash Blossom & Joyous Spring', NO_FILTERS)).toBe(
      'https://www.cardmarket.com/de/YuGiOh/Products/Search?searchString=Ash+Blossom+%26+Joyous+Spring&language=1%2C3%2C2%2C5%2C4%2C8',
    );
    const url = new URL(cardmarketSearchUrl('X', { sellerCountry: 7, language: 3, minCondition: 2 }));
    expect(Object.fromEntries(url.searchParams)).toEqual({ searchString: 'X', sellerCountry: '7', language: '3', minCondition: '2' });
    expect(new URL(cardmarketSearchUrl('X', { ...NO_FILTERS, language: 1 })).searchParams.has('sellerCountry')).toBe(false);
  });

  it('only offers and searches TCG languages', () => {
    expect(LANGUAGES.map((l) => l.id).sort()).toEqual([1, 2, 3, 4, 5, 8]);
    expect(restoreFilters({ language: 7 }).language).toBeNull(); // Japanese, stored before the change
    expect(new URL(cardmarketSearchUrl('X', NO_FILTERS)).searchParams.get('language')).toBe('1,3,2,5,4,8');
  });

  it('restores only known ids from storage', () => {
    expect(restoreFilters({ sellerCountry: 7, language: 3, minCondition: 2 })).toEqual({ sellerCountry: 7, language: 3, minCondition: 2 });
    expect(restoreFilters({ sellerCountry: 999, language: '3', minCondition: null })).toEqual(NO_FILTERS);
    expect(restoreFilters('junk')).toEqual(NO_FILTERS);
    expect(restoreFilters(undefined)).toEqual(NO_FILTERS);
  });

  it('describes the filters in words', () => {
    expect(describeFilters({ sellerCountry: 7, language: 3, minCondition: 2 })).toBe('Deutsch · ab Near Mint (NM) · Verkäufer aus Deutschland');
    expect(describeFilters({ ...NO_FILTERS, minCondition: 3 })).toBe('ab Excellent (EX)');
    expect(describeFilters(NO_FILTERS)).toBe('');
  });
});
