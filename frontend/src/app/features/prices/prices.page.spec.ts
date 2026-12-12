import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CardNameService } from '../../core/cards/card-name.service';
import { PRICE_SOURCE, PriceInfo } from '../../core/cards/price-source';
import { CurrentDeckService } from '../../core/deck/current-deck.service';
import { LanguageService } from '../../core/i18n/language.service';
import { UsdEurRateService } from '../../core/rates/usd-eur-rate.service';
import { DECK_REPOSITORY } from '../../core/storage/deck-repository';
import { CardInfo, Deck } from '../../shared/deck/deck.model';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { DeckPicker } from '../common/deck-picker/deck-picker';
import { PricesPage } from './prices.page';
import { selectionStorageKey } from './price-selection';

const db: Record<string, CardInfo> = {
  '1': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect' },
  '2': { name: 'Called by the Grave', type: 'Spell Card', frameType: 'spell' },
  '3': { name: 'Accesscode Talker', type: 'Link Monster', frameType: 'link' },
  '4': { name: 'OCG Only', type: 'Effect Monster', frameType: 'effect', tcgReleased: false },
  '5': { name: 'Pot of Greed', type: 'Spell Card', frameType: 'spell', tcgReleased: true, banTcg: 'Forbidden' },
  '6': { name: 'Squeeze, the New Moon of Raise Moon', type: 'Effect Monster', frameType: 'effect', tcgReleased: true },
};
const at = '2026-12-11T10:00:00Z';
const prices = new Map<string, PriceInfo>([['6', { eur: 0.5, usd: 13.43, fetchedAt: at }], ['1', { eur: 2.5, usd: null, fetchedAt: at }], ['2', { eur: null, usd: null, fetchedAt: at }], ['3', { eur: 10, usd: null, fetchedAt: at }]]);
const deck: Deck = { name: 'Test.ydk', main: ['1', '1', '1', '2'], extra: ['3'], side: [] };
const savedDeck: SavedDeck = {
  id: 's1', name: 'Gespeichert', tags: ['TCG'], main: ['3'], extra: [], side: ['1'],
  createdAt: at, updatedAt: at, schemaVersion: 1,
};

describe('PricesPage', () => {
  beforeEach(() => localStorage.clear());

  const render = async (d: Deck | null, saved: SavedDeck[] = [], savedFrom?: string) => {
    const calls: unknown[] = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CardNameService, useValue: { infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name } },
        { provide: PRICE_SOURCE, useValue: { getPrices: (...a: unknown[]) => (calls.push(a), of(prices)) } },
        { provide: MatSnackBar, useValue: { open: () => undefined } },
        { provide: DECK_REPOSITORY, useValue: { list: () => Promise.resolve(saved) } },
        { provide: UsdEurRateService, useValue: { rate: signal({ rate: 0.9, date: '2026-12-10', source: 'live' }), load: () => Promise.resolve() } },
      ],
    });
    TestBed.inject(CurrentDeckService).deck.set(d);
    if (d && savedFrom) TestBed.inject(CurrentDeckService).savedFrom.set({ id: savedFrom, deck: d });
    const fixture = TestBed.createComponent(PricesPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const text = (sel: string) => el.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (b: Element | null | undefined) => {
      (b as HTMLElement).click();
      await fixture.whenStable();
    };
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label));
    /** Picks like the autocomplete does: through the picker's model. */
    const pick = async (v: string) => {
      fixture.debugElement.query(By.directive(DeckPicker)).componentInstance.value.set(v);
      await fixture.whenStable();
    };
    return { fixture, el, text, click, button, calls, pick };
  };

  it('shows an empty state with a link to the Deck tab', async () => {
    const { el, text } = await render(null);
    expect(text('.empty-title')).toBe('Noch kein Deck geladen');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/deck');
  });

  it('turns the hidden Yiddish mode on with Shift + "admin" and off with Shift + "goyim", only with Shift held', async () => {
    await render(null);
    const i18n = TestBed.inject(LanguageService);
    const type = (keys: string, shiftKey = true) => {
      for (const key of keys) document.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey }));
    };
    type('admin', false);
    type('ADMI');
    type('x', false);
    type('N');
    expect(i18n.lang()).toBe('de');
    type('GOYIM');
    expect(i18n.lang()).toBe('de');
    type('ADMIN');
    expect(i18n.lang()).toBe('yi');
    type('ADMIN');
    expect(i18n.lang()).toBe('yi');
    type('goyim', false);
    expect(i18n.lang()).toBe('yi');
    type('GOYIM');
    expect(i18n.lang()).toBe('de');
  });

  it('prices the loaded deck: totals, source note and missing prices', async () => {
    const { text, calls } = await render(deck);
    expect(calls).toEqual([[['1', '1', '1', '2', '3'], { force: false }]]);
    expect(text('h1')).toBe('Test');
    expect(text('.big')).toBe('17,50 €');
    expect(text('.of')).toBe('für 5 von 5 Karten');
    expect(text('.source')).toContain('Richtwert: günstigster Cardmarket-Preis über alle Versionen laut YGOPRODeck, Stand');
    expect(text('.warn')).toBe('warning 1 Karte ohne Preis, Summe ist unvollständig');
  });

  it('updates the sum from checkboxes, steppers and select all/none, and saves the selection', async () => {
    const { el, text, click, button } = await render(deck);
    await click(el.querySelector('[aria-label="Eine weniger"]')); // Ash 3 -> 2
    expect(text('.big')).toBe('15,00 €');
    expect(text('.of')).toBe('für 4 von 5 Karten');
    expect(el.querySelector('mat-checkbox')?.classList).toContain('mat-mdc-checkbox-checked');
    await click(el.querySelectorAll<HTMLInputElement>('mat-checkbox input')[2]); // Accesscode off
    expect(text('.big')).toBe('5,00 €');
    expect(JSON.parse(localStorage.getItem(selectionStorageKey(deck))!)).toEqual({ main: { '1': 2, '2': 1 }, extra: { '3': 0 }, side: {} });
    await click(button('Alle abwählen'));
    expect(text('.big')).toBe('0,00 €');
    expect(button('Wants-Liste erstellen')?.disabled).toBe(true);
    await click(button('Alle anwählen'));
    expect(text('.big')).toBe('17,50 €');
  });

  it('restores a saved selection for the same deck', async () => {
    localStorage.setItem(selectionStorageKey(deck), JSON.stringify({ main: { '1': 1 } }));
    const { text } = await render(deck);
    expect(text('.of')).toBe('für 3 von 5 Karten');
  });

  it('sorts by price and disables "Was ich habe abwählen" without a collection', async () => {
    const { el, click, button } = await render(deck);
    await click([...el.querySelectorAll('mat-button-toggle button')].find((b) => b.textContent?.includes('Preis')));
    expect([...el.querySelectorAll('.panel')[0].querySelectorAll('.name')].map((n) => n.textContent)).toEqual(['Ash Blossom', 'Called by the Grave']);
    expect(button('Was ich habe abwählen')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('links each card to Cardmarket with the saved filters', async () => {
    localStorage.setItem('cmPriceFilters', JSON.stringify({ sellerCountry: 7, language: 3, minCondition: 2 }));
    const { el } = await render(deck);
    const link = el.querySelector<HTMLAnchorElement>('a.cm')!;
    expect(link.getAttribute('aria-label')).toBe('Ash Blossom auf Cardmarket (neuer Tab)');
    expect(Object.fromEntries(new URL(link.href).searchParams)).toEqual({ searchString: 'Ash Blossom', sellerCountry: '7', language: '3', minCondition: '2' });
    expect(el.querySelectorAll('mat-select').length).toBe(3);
  });

  it('offers saved decks in the empty state and prices one without touching the Wants tab', async () => {
    const { el, text, pick, calls } = await render(null, [savedDeck]);
    expect(text('.empty p')).toContain('oder wähle unten ein gespeichertes Deck');
    expect(el.querySelector('.empty app-deck-picker input')).not.toBeNull();
    await pick('s1');
    expect(text('h1')).toBe('Gespeichert');
    expect(text('.eyebrow')).toBe('Preise · gespeichertes Deck');
    expect(text('.of')).toBe('für 2 von 2 Karten');
    expect(calls.at(-1)).toEqual([['3', '1'], { force: false }]);
    expect(TestBed.inject(CurrentDeckService).deck()).toBeNull();
    expect(localStorage.getItem('cmPriceSelection:saved:s1')).not.toBeNull();
  });

  it('switches between the Wants tab deck and a saved deck', async () => {
    const { text, pick } = await render(deck, [savedDeck]);
    expect(text('h1')).toBe('Test');
    await pick('s1');
    expect(text('h1')).toBe('Gespeichert');
    await pick('current');
    expect(text('h1')).toBe('Test');
    expect(TestBed.inject(CurrentDeckService).deck()).toBe(deck);
  });

  it('opens with the deck picked last time, and falls back when that saved deck is gone', async () => {
    localStorage.setItem('cmPricesDeck', JSON.stringify('s1'));
    const a = await render(deck, [savedDeck]);
    expect(a.text('h1')).toBe('Gespeichert');
    TestBed.resetTestingModule();
    localStorage.setItem('cmPricesDeck', JSON.stringify('gone'));
    const b = await render(deck, [savedDeck]);
    await b.fixture.whenStable();
    expect(b.text('h1')).toBe('Test');
    expect(JSON.parse(localStorage.getItem('cmPricesDeck')!)).toBe('current');
  });

  it('keys the selection by saved id when the Wants deck came from a saved deck', async () => {
    localStorage.setItem('cmPriceSelection:saved:s9', JSON.stringify({ main: { '1': 1 } }));
    const { text } = await render(deck, [], 's9');
    expect(text('.of')).toBe('für 3 von 5 Karten');
  });

  it('hides the deck picker while there are no saved decks', async () => {
    const { el } = await render(deck);
    expect(el.querySelector('app-deck-picker input')).toBeNull();
  });

  it('leaves OCG-only cards out and flags forbidden ones', async () => {
    const { el, text } = await render({ name: 'T', main: ['1', '4', '5'], extra: [], side: [] });
    expect(text('.of')).toBe('für 2 von 2 Karten');
    expect(text('.warn.info')).toContain('1 Karte ist nicht im TCG erschienen');
    const rows = [...el.querySelectorAll('li')];
    expect(rows[1].textContent).toContain('nicht im TCG');
    expect(rows[1].querySelector<HTMLInputElement>('input[type=checkbox]')?.disabled).toBe(true);
    expect(rows[1].querySelector('a.cm')).toBeNull();
    expect(rows[2].textContent).toContain('verboten (TCG)');
    expect(rows[2].querySelector<HTMLInputElement>('input[type=checkbox]')?.disabled).toBe(false);
  });

  it('counts a likely JP-print price with the converted TCGplayer price', async () => {
    const { el, text } = await render({ name: 'T', main: ['6'], extra: [], side: [] });
    expect(text('.big')).toBe('12,09 €'); // 13.43 $ * 0.9
    expect(text('.warn.info')).toContain('1 Karte hat vermutlich einen JP-Print als Cardmarket-Preis');
    expect(text('.warn.info')).toContain('1 $ = 0,9 € (EZB-Kurs vom 10.12.2026)');
    expect(el.querySelector('li')?.textContent).toContain('vermutlich JP-Print');
    expect(el.querySelector('li .alt')?.textContent?.replace(/\s/g, ' ')).toBe('Cardmarket 0,50 € · TCGplayer 13,43 $ ≈ 12,09 €');
  });

  it('refetches ignoring the cache with "Preise aktualisieren"', async () => {
    const { click, button, calls } = await render(deck);
    await click(button('Preise aktualisieren'));
    expect(calls.at(-1)).toEqual([['1', '1', '1', '2', '3'], { force: true }]);
  });
});
