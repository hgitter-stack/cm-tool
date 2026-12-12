import { TestBed } from '@angular/core/testing';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CardInfo, Deck } from '../../../shared/deck/deck.model';
import { DeckEdit, DeckList } from './deck-list';

const db: Record<string, CardInfo> = {
  '1': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect' },
  '11': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect' }, // alternate artwork
  '9': { name: 'Accesscode Talker', type: 'Link Monster', frameType: 'link' },
};

describe('DeckList edit mode', () => {
  const render = async (deck: Deck) => {
    TestBed.configureTestingModule({
      providers: [{ provide: CardNameService, useValue: { infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name, canonicalId: (id: string) => id } }],
    });
    const fixture = TestBed.createComponent(DeckList);
    const edits: DeckEdit[] = [];
    fixture.componentInstance.edited.subscribe((e) => edits.push(e));
    fixture.componentRef.setInput('deck', deck);
    fixture.componentRef.setInput('include', { main: true, extra: true, side: true });
    fixture.componentRef.setInput('editing', true);
    fixture.componentRef.setInput('warnings', [{ section: 'main', text: 'Main Deck: 3 Karten, nötig sind mindestens 40.' }]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const btn = (label: string) => el.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`)!;
    return { el, edits, btn };
  };

  it('shows all sections, warnings, and edits rows across alternate artworks', async () => {
    const { el, edits, btn } = await render({ name: 'd', main: ['1', '11'], extra: [], side: [] });
    expect([...el.querySelectorAll('.panel h2')].map((h) => h.textContent)).toEqual(['Main Deck', 'Extra Deck', 'Side Deck']);
    expect(el.querySelector('.warnings')?.textContent).toContain('mindestens 40');
    btn('Ein Exemplar weniger').click();
    expect(edits[0]).toEqual({ deck: { name: 'd', main: ['1'], extra: [], side: [] }, removed: undefined });
    btn('Ein Exemplar mehr').click();
    expect(edits[1].deck.main).toEqual(['1', '1', '11']);
    btn('Ein Exemplar ins Side').click();
    expect(edits[2].deck).toMatchObject({ main: ['1'], side: ['11'] });
    btn('Entfernen').click();
    expect(edits[3]).toEqual({ deck: { name: 'd', main: [], extra: [], side: [] }, removed: 'Ash Blossom' });
  });

  it('moves Side cards back to Extra or Main by frame', async () => {
    const { edits, btn } = await render({ name: 'd', main: [], extra: [], side: ['9'] });
    btn('Ein Exemplar zurück ins Extra').click();
    expect(edits[0].deck).toMatchObject({ extra: ['9'], side: [] });
  });
});
