import { TestBed } from '@angular/core/testing';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CardInfo, Deck } from '../../../shared/deck/deck.model';
import { DeckList } from './deck-list';

const db: Record<string, CardInfo> = {
  '1': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect', imageUrl: 'full/1.jpg', imageUrlSmall: 'small/1.jpg' },
  '2': { name: 'Called by the Grave', type: 'Spell Card', frameType: 'spell' },
};
const deck: Deck = { name: 'd', main: ['1', '1', '2', '404'], extra: [], side: ['2'] };

describe('DeckList', () => {
  const render = async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: CardNameService, useValue: { infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name, canonicalId: (id: string) => id } }],
    });
    const fixture = TestBed.createComponent(DeckList);
    fixture.componentRef.setInput('deck', deck);
    fixture.componentRef.setInput('include', { main: true, extra: true, side: false });
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('shows a panel per non-empty section and marks excluded ones', async () => {
    const { el } = await render();
    const panels = [...el.querySelectorAll('.panel')];
    expect(panels.map((p) => p.querySelector('h2')?.textContent)).toEqual(['Main Deck', 'Side Deck']);
    expect(panels[1].classList).toContain('off');
    expect(panels[1].textContent).toContain('nicht im Export');
  });

  it('renders rows with type stripe, thumbnail and unknown cards', async () => {
    const { el } = await render();
    const rows = [...el.querySelectorAll<HTMLElement>('.panel:first-of-type .rows li')];
    expect(rows.map((r) => r.querySelector('.name')?.textContent)).toEqual(['Ash Blossom', 'Called by the Grave', 'Unbekannt']);
    expect(rows[0].querySelector('.qty')?.textContent).toBe('2×');
    expect(rows[0].style.getPropertyValue('--stripe')).toBe('var(--cm-card-effect)');
    expect(rows[0].querySelector('img')?.getAttribute('src')).toBe('small/1.jpg');
    expect(rows[1].querySelector('img')).toBeNull();
    expect(rows[2].classList).toContain('miss');
    expect(rows[2].querySelector('.type')?.textContent).toBe('404');
  });

  it('shows the big image on hover and hides it again', async () => {
    const { fixture, el } = await render();
    const row = el.querySelector<HTMLElement>('.rows li')!;
    row.dispatchEvent(new Event('mouseenter'));
    await fixture.whenStable();
    expect(el.querySelector('.preview')?.getAttribute('src')).toBe('full/1.jpg');
    row.dispatchEvent(new Event('mouseleave'));
    await fixture.whenStable();
    expect(el.querySelector('.preview')).toBeNull();
  });

  it('shows owned/needed only when a collection is given', async () => {
    const { fixture, el } = await render();
    expect(el.querySelector('.own')).toBeNull();
    fixture.componentRef.setInput('owned', new Map([['1', { needed: 2, owned: 5 }], ['2', { needed: 2, owned: 0 }], ['404', { needed: 1, owned: 0 }]]));
    await fixture.whenStable();
    const own = [...el.querySelectorAll('.panel:first-of-type .own')];
    expect(own.map((o) => o.textContent)).toEqual(['2/2', '0/2', '0/1']);
    expect(own[0].classList).toContain('full');
    expect(own[1].classList).toContain('none');
  });

  it('keeps rows out of the tab order', async () => {
    const { el } = await render();
    expect(el.querySelectorAll('.rows li[tabindex]').length).toBe(0);
  });

  it('does not open a preview for cards without image', async () => {
    const { fixture, el } = await render();
    el.querySelectorAll('.rows li')[1].dispatchEvent(new Event('mouseenter'));
    await fixture.whenStable();
    expect(el.querySelector('.preview')).toBeNull();
  });
});
