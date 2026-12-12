import { PriceInfo } from '../../core/cards/price-source';
import { Deck } from '../../shared/deck/deck.model';
import { cardmarketWants } from '../../shared/export/cardmarket-wants';
import {
  applyOwned, computeTotals, unitPrice, withOverrides, initialSelection, restoreSelection, selectAll, selectionStorageKey, selectionToWantsInput, toCents,
} from './price-selection';

// a: Ash Blossom in main (3) and side (1); x only extra; n has no price
const deck: Deck = { name: 'd', main: ['a', 'b', 'a', 'n', 'a'], extra: ['x', 'x'], side: ['a', 'c'] };
const p = (eur: number | null, usd: number | null = null): PriceInfo => ({ eur, usd, fetchedAt: '2026-12-11T10:00:00Z' });
const prices = new Map([['a', p(0.1)], ['b', p(0.2)], ['x', p(12.35)], ['c', p(1)], ['n', p(null)]]);
const names: Record<string, string> = { a: 'Ash Blossom', b: 'Branded Fusion', x: 'Accesscode Talker', c: 'Called by the Grave', n: 'No Price' };

describe('price selection', () => {
  it('selects none with selectAll(false)', () => {
    expect(selectAll(deck, false)).toEqual({ main: { a: 0, b: 0, n: 0 }, extra: { x: 0 }, side: { a: 0, c: 0 } });
    expect(toCents(0.29)).toBe(29);
    expect(toCents(null)).toBeNull();
  });

  it('starts with every copy selected', () => {
    expect(initialSelection(deck)).toEqual({ main: { a: 3, b: 1, n: 1 }, extra: { x: 2 }, side: { a: 1, c: 1 } });
    expect(initialSelection({ name: 'e', main: [], extra: [], side: [] })).toEqual({ main: {}, extra: {}, side: {} });
  });

  describe('applyOwned', () => {
    it('deducts across sections, Main first, then Extra, then Side', () => {
      const sel = applyOwned(initialSelection(deck), (id) => ({ a: 3, x: 1 })[id] ?? 0);
      expect(sel).toEqual({ main: { a: 0, b: 1, n: 1 }, extra: { x: 1 }, side: { a: 1, c: 1 } });
    });

    it('spills over into Side when more is owned than Main holds', () => {
      expect(applyOwned(initialSelection(deck), (id) => (id === 'a' ? 4 : 0)).side['a']).toBe(0);
    });

    it('shares owned copies between alternate artworks of one card', () => {
      // a2 is an alternate artwork of a; owned(id) already resolves canonically, like CollectionStore.ownedCount
      const alt: Deck = { name: 'd', main: ['a', 'a2', 'a'], extra: [], side: ['a2'] };
      const canonical = (id: string) => (id === 'a2' ? 'a' : id);
      const sel = applyOwned(initialSelection(alt), (id) => (canonical(id) === 'a' ? 3 : 0), canonical);
      expect(sel).toEqual({ main: { a: 0, a2: 0 }, extra: {}, side: { a2: 1 } });
    });

    it('never goes below 0 when owning more than the deck needs', () => {
      const sel = applyOwned(initialSelection(deck), () => 99);
      expect(Object.values(sel).flatMap(Object.values).every((n) => n === 0)).toBe(true);
    });

    it('works from the current selection, not the deck counts, and ignores negative counts', () => {
      const start = initialSelection(deck);
      start.main['a'] = 1;
      expect(applyOwned(start, (id) => (id === 'a' ? 2 : -5))).toMatchObject({ main: { a: 0, b: 1 }, side: { a: 0 } });
    });
  });

  describe('computeTotals', () => {
    it('sums selected and total in cents, per section and overall', () => {
      const t = computeTotals(deck, prices, initialSelection(deck));
      // main 3*10 + 20 = 50, extra 2*1235 = 2470, side 10 + 100 = 110
      expect(t.bySection.main).toEqual({ selectedCents: 50, totalCents: 50, selectedCards: 5, totalCards: 5 });
      expect(t.bySection.extra.totalCents).toBe(2470);
      expect(t.bySection.side.totalCents).toBe(110);
      expect(t).toMatchObject({ selectedCents: 2630, totalCents: 2630, selectedCards: 9, totalCards: 9 });
    });

    it('leaves cards without a price out of the sum and counts them once', () => {
      const t = computeTotals(deck, new Map([...prices].filter(([id]) => id !== 'c')), initialSelection(deck));
      expect(t.missingPrice).toBe(2); // n (null) and c (missing), each once
      expect(t.bySection.side.totalCents).toBe(10);
    });

    it('counts partial selections and the same card separately per section', () => {
      const sel = initialSelection(deck);
      sel.main['a'] = 1;
      sel.extra['x'] = 0;
      const t = computeTotals(deck, prices, sel);
      expect(t.bySection.main).toMatchObject({ selectedCents: 30, selectedCards: 3 });
      expect(t.bySection.side.selectedCents).toBe(110);
      expect(t).toMatchObject({ selectedCents: 140, selectedCards: 5, totalCents: 2630 });
    });

    it('is zero for an empty selection or an empty deck', () => {
      const none = applyOwned(initialSelection(deck), () => 99);
      expect(computeTotals(deck, prices, none)).toMatchObject({ selectedCents: 0, selectedCards: 0, totalCents: 2630 });
      const empty: Deck = { name: 'e', main: [], extra: [], side: [] };
      expect(computeTotals(empty, prices, initialSelection(empty))).toMatchObject({ selectedCents: 0, totalCents: 0, missingPrice: 0 });
    });
  });

  describe('selectionToWantsInput', () => {
    const render = (sel = initialSelection(deck), merge = true) =>
      cardmarketWants.render(selectionToWantsInput(deck, sel, { sections: ['main', 'extra', 'side'], merge, nameOf: (id) => names[id] }));

    it('feeds the existing export with exactly the selected copies', () => {
      const sel = initialSelection(deck);
      sel.main['a'] = 2;
      sel.main['b'] = 0;
      sel.extra['x'] = 0;
      expect(render(sel)).toBe('3 Ash Blossom\n1 No Price\n1 Called by the Grave');
      expect(render(sel, false)).toBe('2 Ash Blossom\n1 No Price\n1 Ash Blossom\n1 Called by the Grave');
    });

    it('gives an empty list for an empty selection', () => {
      expect(render(applyOwned(initialSelection(deck), () => 99))).toBe('');
    });
  });

  describe('restoreSelection', () => {
    it('keeps valid stored counts and fills the rest with the full count', () => {
      const raw = { main: { a: 1, b: 7, n: -1 }, extra: { x: 1.5 }, side: 'junk' };
      expect(restoreSelection(deck, raw)).toEqual({ main: { a: 1, b: 1, n: 1 }, extra: { x: 2 }, side: { a: 1, c: 1 } });
      expect(restoreSelection(deck, null)).toEqual(initialSelection(deck));
    });
  });

  it('derives a stable storage key from the card list', () => {
    expect(selectionStorageKey(deck)).toBe(selectionStorageKey({ ...deck, name: 'other name' }));
    expect(selectionStorageKey(deck)).not.toBe(selectionStorageKey({ ...deck, side: ['c', 'a'] }));
    expect(selectionStorageKey(deck)).toMatch(/^cmPriceSelection:/);
    expect(selectionStorageKey(deck, 'abc')).toBe('cmPriceSelection:saved:abc');
    expect(selectionStorageKey(deck, 'abc')).toBe(selectionStorageKey({ ...deck, main: [] }, 'abc')); // id wins over cards
    expect(selectionStorageKey(deck, null)).toBe(selectionStorageKey(deck));
  });

  describe('OCG-only cards', () => {
    const ocg = (id: string) => id === 'x';

    it('leave totals, card counts and missing prices entirely', () => {
      const t = computeTotals(deck, prices, initialSelection(deck), ocg);
      expect(t.bySection.extra).toEqual({ selectedCents: 0, totalCents: 0, selectedCards: 0, totalCards: 0 });
      expect(t).toMatchObject({ selectedCents: 160, totalCents: 160, totalCards: 7, notTcg: 1, missingPrice: 1 });
      expect(computeTotals(deck, prices, initialSelection(deck)).notTcg).toBe(0);
    });

    it('never land in the wants list, even when selected', () => {
      const input = selectionToWantsInput(deck, initialSelection(deck), { sections: ['main', 'extra', 'side'], merge: true, nameOf: (id) => names[id] }, ocg);
      expect(input.deck.extra).toEqual([]);
      expect(input.deck.main).toEqual(['a', 'a', 'a', 'b', 'n']);
    });
  });

  describe('likely JP prices', () => {
    it('replaces a Cardmarket value far below the converted TCGplayer price', () => {
      // Squeeze: Cardmarket 0.50 € (DBGV-JP), TCGplayer 13.43 $
      expect(unitPrice(p(0.5, 13.43), 0.9)).toEqual({ cents: 1209, suspect: true });
      expect(unitPrice(p(0.5, 13.43), null)).toEqual({ cents: 50, suspect: false }); // no rate, no check
    });

    it('keeps Cardmarket when it is close, TCGplayer is cheap or a price is missing', () => {
      expect(unitPrice(p(0.52, 0.41), 0.9)).toEqual({ cents: 52, suspect: false });
      expect(unitPrice(p(0.4, 0.99), 0.9)).toEqual({ cents: 40, suspect: false }); // TCGplayer not above 1 $
      expect(unitPrice(p(3.96, 13.33), 0.9)).toEqual({ cents: 396, suspect: false }); // exactly 33 % of 12.00 € is not below
      expect(unitPrice(p(5, 11.18), 0.9212)).toEqual({ cents: 500, suspect: false }); // Carol: 5.00 € vs ≈ 10.30 €
      expect(unitPrice(p(null, 13.43), 0.9)).toEqual({ cents: null, suspect: false });
      expect(unitPrice(p(0.5, null), 0.9)).toEqual({ cents: 50, suspect: false });
      expect(unitPrice(undefined, 0.9)).toEqual({ cents: null, suspect: false });
    });

    it('counts replaced cards with the TCGplayer price in the totals', () => {
      const withJp = new Map(prices).set('b', p(0.2, 10));
      const t = computeTotals(deck, withJp, initialSelection(deck), undefined, 1);
      expect(t.replaced).toBe(1);
      expect(t.bySection.main.totalCents).toBe(30 + 1000);
      expect(computeTotals(deck, withJp, initialSelection(deck)).replaced).toBe(0);
    });
  });
});

describe('withOverrides', () => {
  const t = '2026-12-12T10:00:00Z';
  it('replaces prices by hand, also for cards without one, and keeps the rest', () => {
    const real = new Map<string, PriceInfo>([['a', { eur: 0.4, usd: 13, fetchedAt: t }], ['b', { eur: 2, usd: 2, fetchedAt: t }]]);
    const out = withOverrides(real, new Map([['a', 0], ['c', 1.5]]));
    expect(out.get('a')).toEqual({ eur: 0, usd: null, fetchedAt: t });
    expect(out.get('b')).toBe(real.get('b'));
    expect(out.get('c')).toEqual({ eur: 1.5, usd: null, fetchedAt: '' });
    expect(unitPrice(out.get('a'), 0.9)).toEqual({ cents: 0, suspect: false });
    expect(withOverrides(real, new Map())).toBe(real);
  });
});
