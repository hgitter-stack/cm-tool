import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CardNameService } from '../../core/cards/card-name.service';
import { CurrentDeckService } from '../../core/deck/current-deck.service';
import { DECK_REPOSITORY } from '../../core/storage/deck-repository';
import { CardInfo, Deck } from '../../shared/deck/deck.model';
import { TestingPage } from './testing.page';

const db: Record<string, CardInfo> = {
  '1': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect' },
  '2': { name: 'Called by the Grave', type: 'Spell Card', frameType: 'spell' },
  '3': { name: 'Accesscode Talker', type: 'Link Monster', frameType: 'link' },
  '4': { name: 'Infinite Impermanence', type: 'Trap Card', frameType: 'trap' },
};
const main = ['1', '1', '1', '2', '2', '4', '4', '4'];
const deck: Deck = { name: 'Test.ydk', main, extra: ['3'], side: ['3'] };

describe('TestingPage', () => {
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
    const fixture = TestBed.createComponent(TestingPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label)) as HTMLButtonElement;
    const click = async (label: string) => {
      button(label).click();
      await fixture.whenStable();
    };
    const hand = () => [...el.querySelectorAll('.hand .card-name')].map((n) => n.textContent!.trim());
    /** Rest as name -> count, summed over the rows. */
    const rest = () => {
      const out: Record<string, number> = {};
      el.querySelectorAll('.rest li').forEach((li) => {
        out[li.querySelector('.name')!.textContent!.trim()] = parseInt(li.querySelector('.qty')!.textContent!, 10);
      });
      return out;
    };
    return { el, button, click, hand, rest };
  };

  const total = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

  it('shows an empty state without a deck', async () => {
    const { el } = await render(null);
    expect(el.textContent).toContain('Noch kein Deck gewählt');
    expect(el.querySelector('.hand')).toBeNull();
  });

  it('draws 5 cards from the Main Deck only and lists the rest', async () => {
    const { hand, rest } = await render(deck);
    expect(hand()).toHaveLength(5);
    expect(hand()).not.toContain('Accesscode Talker');
    expect(total(rest())).toBe(3);
    expect(rest()['Accesscode Talker']).toBeUndefined();
    // hand and rest together are exactly the Main Deck
    const all = [...hand()];
    for (const [name, n] of Object.entries(rest())) all.push(...Array(n).fill(name));
    expect(all.sort()).toEqual(main.map((id) => db[id].name).sort());
  });

  it('+1 draws one more card until the deck is empty', async () => {
    const { hand, rest, click, button } = await render(deck);
    await click('+1');
    expect(hand()).toHaveLength(6);
    expect(total(rest())).toBe(2);
    await click('+1');
    await click('+1');
    expect(hand()).toHaveLength(8);
    expect(button('+1').disabled).toBe(true);
  });

  it('"Neue Hand" goes back to 5 cards', async () => {
    const { hand, click } = await render(deck);
    await click('+1');
    await click('Neue Hand');
    expect(hand()).toHaveLength(5);
  });

  it('draws a random hand', async () => {
    const { el, click } = await render({ ...deck, main: Array.from({ length: 40 }, (_, i) => String((i % 4) + 1)) });
    const first = el.querySelector('.hand')!.textContent;
    let changed = false;
    for (let i = 0; i < 10 && !changed; i++) {
      await click('Neue Hand');
      changed = el.querySelector('.hand')!.textContent !== first;
    }
    expect(changed).toBe(true);
  });
});
