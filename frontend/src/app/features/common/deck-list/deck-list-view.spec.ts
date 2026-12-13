import { TestBed } from '@angular/core/testing';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CardInfo, Deck } from '../../../shared/deck/deck.model';
import { DeckList } from './deck-list';

const db: Record<string, CardInfo> = {
  '1': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect', imageUrlSmall: 'ash.jpg' },
  '2': { name: 'Called by the Grave', type: 'Spell Card', frameType: 'spell', imageUrlSmall: 'cbtg.jpg' },
};
const deck: Deck = { name: 'd', main: ['2', '1', '1'], extra: [], side: [] };

describe('DeckList view', () => {
  beforeEach(() => localStorage.removeItem('cmDeckView'));

  async function setup() {
    TestBed.configureTestingModule({
      providers: [{ provide: CardNameService, useValue: { infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name, canonicalId: (id: string) => id } }],
    });
    const fixture = TestBed.createComponent(DeckList);
    fixture.componentRef.setInput('deck', deck);
    fixture.componentRef.setInput('include', { main: true, extra: true, side: true });
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('starts as a list and switches to a remembered grid with images and counts', async () => {
    const { fixture, el } = await setup();
    expect(el.querySelector('.rows.grid')).toBeNull();
    el.querySelector<HTMLButtonElement>('.views button[aria-label="Raster"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.rows.grid')).not.toBeNull();
    expect([...el.querySelectorAll('.rows.grid .thumb')].map((i) => i.getAttribute('src'))).toEqual(['cbtg.jpg', 'ash.jpg']);
    expect([...el.querySelectorAll('.rows.grid .qty')].map((q) => q.textContent?.trim())).toEqual(['1×', '2×']);
    expect(localStorage.getItem('cmDeckView')).toBe('"grid"');
  });

  it('opens in the grid when it was chosen before', async () => {
    localStorage.setItem('cmDeckView', '"grid"');
    const { el } = await setup();
    expect(el.querySelector('.rows.grid')).not.toBeNull();
  });
});
