import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CardNameService } from '../../core/cards/card-name.service';
import { CurrentDeckService } from '../../core/deck/current-deck.service';
import { DECK_REPOSITORY } from '../../core/storage/deck-repository';
import { StorageService } from '../../core/storage/storage.service';
import { CardInfo, Deck } from '../../shared/deck/deck.model';
import { CalculatorPage } from './calculator.page';

const db: Record<string, CardInfo> = {
  '1': { name: 'Starter A', type: 'Effect Monster', frameType: 'effect' },
  '2': { name: 'Starter B', type: 'Effect Monster', frameType: 'effect' },
  '3': { name: 'Filler', type: 'Spell Card', frameType: 'spell' },
};
// 40 cards: 3 Starter A, 3 Starter B, 34 Filler
const main = [...Array(3).fill('1'), ...Array(3).fill('2'), ...Array(34).fill('3')];
const deck: Deck = { name: 'Test.ydk', main, extra: [], side: [] };

describe('CalculatorPage', () => {
  beforeEach(() => localStorage.clear());

  const render = async (d: Deck | null) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: CardNameService,
          useValue: { infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name, lookup: () => Promise.resolve() },
        },
        { provide: DECK_REPOSITORY, useValue: { list: () => Promise.resolve([]) } },
      ],
    });
    TestBed.inject(CurrentDeckService).deck.set(d);
    const fixture = TestBed.createComponent(CalculatorPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const click = async (sel: string, text?: string) => {
      const b = [...el.querySelectorAll<HTMLButtonElement>(sel)].find((x) => !text || x.textContent?.includes(text))!;
      b.click();
      await fixture.whenStable();
    };
    const type = async (input: HTMLInputElement, value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const big = () => el.querySelector('.big')?.textContent?.replace(/\s+/g, ' ').trim();
    return { el, click, type, big };
  };

  it('starts with a Starter group and asks for cards', async () => {
    const { el, big } = await render(deck);
    expect((el.querySelector('.group .name') as HTMLInputElement).value).toBe('Starter');
    expect(el.querySelector('.group .size')?.textContent).toContain('0 Karten');
    expect(big()).toBe('0,0 %');
  });

  it('computes the chance after picking cards and shows a bar per hit count', async () => {
    const { el, click, big } = await render(deck);
    await click('.chip', 'Starter A');
    await click('.chip', 'Starter B');
    expect(el.querySelector('.group .size')?.textContent).toContain('6 Karten');
    // 1 - C(34,5)/C(40,5) = 0.5771
    expect(big()).toBe('57,7 %');
    expect(el.querySelectorAll('.bar').length).toBe(6);
    expect(el.querySelectorAll('.bar.hit').length).toBe(5);
    expect(el.querySelector('.atleast strong')?.textContent?.replace(/\s+/g, ' ')).toBe('57,7 %');
  });

  it('switches to 6 cards for going second', async () => {
    const { click, big } = await render(deck);
    await click('.chip', 'Starter A');
    await click('.quick button', '6');
    // 1 - C(37,6)/C(40,6) = 0.3943
    expect(big()).toBe('39,4 %');
  });

  it('remembers groups per deck', async () => {
    const { click } = await render(deck);
    await click('.chip', 'Starter A');
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('cmCalc:'));
    expect(keys.length).toBe(1);
    const stored = TestBed.inject(StorageService).read(keys[0]) as { groups: { cards: string[] }[] };
    expect(stored.groups[0].cards).toEqual(['1']);
  });

  it('works with typed numbers when no deck is picked', async () => {
    const { el, type, big } = await render(null);
    expect(el.textContent).toContain('eigene Zahlen');
    await type(el.querySelector('.group .field.inline input') as HTMLInputElement, '3');
    expect(big()).toBe('33,8 %');
  });

  it('joins conditions with AND inside a block and blocks with OR', async () => {
    const groups = [
      { id: 'a', name: 'A', cards: ['1'], manual: null, chartMin: 1 },
      { id: 'b', name: 'B', cards: ['2'], manual: null, chartMin: 1 },
    ];
    const store = (blocks: unknown) => ({ drawn: 5, deckSize: null, groups, blocks });
    const orKey = await (async () => {
      const r = await render(deck);
      await r.click('.chip', 'Starter A');
      return Object.keys(localStorage).find((x) => x.startsWith('cmCalc:'))!;
    })();
    TestBed.resetTestingModule();

    localStorage.setItem(orKey, JSON.stringify(store([[{ groupId: 'a', op: 'min', count: 1 }], [{ groupId: 'b', op: 'min', count: 1 }]])));
    const or = await render(deck);
    expect(or.el.querySelectorAll('.joiner.or').length).toBe(1);
    expect(or.big()).toBe('57,7 %'); // A or B = any of the 6 starters
    TestBed.resetTestingModule();

    localStorage.setItem(orKey, JSON.stringify(store([[{ groupId: 'a', op: 'min', count: 1 }, { groupId: 'b', op: 'min', count: 1 }]])));
    const and = await render(deck);
    // P(A>=1 and B>=1) = 1 - 2*C(37,5)/C(40,5) + C(34,5)/C(40,5) = 0.0983
    expect(and.big()).toBe('9,8 %');
  });
});
