import { TestBed } from '@angular/core/testing';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CardInfo, Deck } from '../../../shared/deck/deck.model';
import { DeckList } from './deck-list';

const db: Record<string, CardInfo> = {
  '1': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect' },
  '2': { name: 'Called by the Grave', type: 'Spell Card', frameType: 'spell' },
  '3': { name: 'Dark Magician', type: 'Normal Monster', frameType: 'normal' },
};
const deck: Deck = { name: 'd', main: ['2', '1', '1', '3'], extra: [], side: [] };

describe('DeckList order', () => {
  beforeEach(() => localStorage.removeItem('cmDeckOrder'));

  it('groups by type with headings, remembers the choice, leaves the deck untouched', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: CardNameService, useValue: { infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name, canonicalId: (id: string) => id } }],
    });
    const fixture = TestBed.createComponent(DeckList);
    fixture.componentRef.setInput('deck', deck);
    fixture.componentRef.setInput('include', { main: true, extra: true, side: true });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const names = () => [...el.querySelectorAll('.rows .name')].map((n) => n.textContent);
    expect(names()).toEqual(['Called by the Grave', 'Ash Blossom', 'Dark Magician']);
    [...el.querySelectorAll<HTMLButtonElement>('.order button')].find((b) => b.textContent?.trim() === 'Typ')!.click();
    await fixture.whenStable();
    expect(names()).toEqual(['Dark Magician', 'Ash Blossom', 'Called by the Grave']);
    expect([...el.querySelectorAll('.group')].map((h) => h.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Normale Monster 1', 'Effektmonster 2', 'Zauber 1']);
    expect(localStorage.getItem('cmDeckOrder')).toBe('"type"');
    expect(deck.main).toEqual(['2', '1', '1', '3']);
  });
});
