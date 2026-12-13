import { DeferBlockState, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CardNameService } from '../../core/cards/card-name.service';
import { CollectionEntry } from '../../core/collection/collection.model';
import { COLLECTION_REPOSITORY } from '../../core/storage/collection-repository';
import { CardInfo } from '../../shared/deck/deck.model';
import { CollectionPage } from './collection.page';

const db: Record<string, CardInfo> = {
  '1': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect', imageUrlSmall: 's/1.jpg' },
  '2': { name: 'Pot of Greed', type: 'Spell Card', frameType: 'spell' },
};
const e = (cardId: string, count: number): CollectionEntry => ({ cardId, count, addedAt: '2026-01-01', updatedAt: '2026-01-01' });

describe('CollectionPage', () => {
  const render = async (entries: CollectionEntry[]) => {
    const data = new Map(entries.map((x) => [x.cardId, x]));
    const snacks: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CardNameService,
          useValue: { lookup: async () => undefined, ensureRegionInfo: async () => undefined, search: async () => [], infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name, canonicalId: (id: string) => id },
        },
        { provide: MatSnackBar, useValue: { open: (m: string) => (snacks.push(m), { onAction: () => ({ subscribe: () => undefined }) }) } },
        {
          provide: COLLECTION_REPOSITORY,
          useValue: {
            getAll: async () => [...data.values()],
            upsert: async (x: CollectionEntry) => void data.set(x.cardId, x),
            remove: async (id: string) => void data.delete(id),
          },
        },
      ],
    });
    localStorage.clear();
    const fixture = TestBed.createComponent(CollectionPage);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    const settle = async () => {
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    };
    return { fixture, el: fixture.nativeElement as HTMLElement, data, snacks, settle };
  };

  it('filters the collection by name and extended filter when the checkbox is on', async () => {
    const { fixture, el, settle } = await render([e('1', 2), e('2', 1)]);
    const names = () => [...el.querySelectorAll('.rows li .name')].map((n) => n.textContent);
    el.querySelector<HTMLInputElement>('.toolbar mat-checkbox input')!.click();
    await settle();
    expect(el.querySelector('app-card-search mat-label')?.textContent).toContain('In der Sammlung filtern');
    el.querySelector<HTMLButtonElement>('app-card-search .filter-btn')!.click();
    await settle();
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    await settle();
    [...el.querySelectorAll<HTMLButtonElement>('app-card-filter-panel .chip')].find((b) => b.textContent?.trim() === 'Zauber')!.click();
    await settle();
    expect(names()).toEqual(['Pot of Greed']);
    el.querySelector<HTMLButtonElement>('app-filter-chips .achip')!.click();
    await settle();
    const input = el.querySelector<HTMLInputElement>('app-card-search input')!;
    input.value = 'ash';
    input.dispatchEvent(new Event('input'));
    await settle();
    expect(names()).toEqual(['Ash Blossom']);
    el.querySelector<HTMLInputElement>('.toolbar mat-checkbox input')!.click();
    await settle();
    expect(names()).toEqual(['Ash Blossom', 'Pot of Greed']);
  });

  it('shows the empty state', async () => {
    const { el } = await render([]);
    expect(el.textContent).toContain('Noch keine Karten.');
  });

  it('lists cards with counts, steps up and down, removes with a snackbar', async () => {
    const { el, data, snacks, settle } = await render([e('1', 2), e('2', 1)]);
    expect(el.querySelector('.meta')?.textContent).toContain('2 verschiedene Karten · 3 Karten gesamt');
    const rows = () => [...el.querySelectorAll('.rows li')];
    expect(rows().map((r) => r.querySelector('.name')?.textContent)).toEqual(['Ash Blossom', 'Pot of Greed']);
    rows()[0].querySelector<HTMLButtonElement>('[aria-label="Ein Ash Blossom mehr"]')!.click();
    await settle();
    expect(data.get('1')?.count).toBe(3);
    rows()[1].querySelector<HTMLButtonElement>('[aria-label="Ein Pot of Greed weniger"]')!.click();
    await settle();
    expect(data.has('2')).toBe(false);
    expect(snacks.at(-1)).toBe('Pot of Greed entfernt.');
    expect(rows()).toHaveLength(1);
  });

  it('shows the big image only when hovering the thumbnail, to its right', async () => {
    db['1'].imageUrl = 'full/1.jpg';
    const { el, fixture } = await render([e('1', 1)]);
    const li = el.querySelector<HTMLElement>('.rows li')!;
    li.dispatchEvent(new Event('mouseenter'));
    await fixture.whenStable();
    expect(el.querySelector('.preview')).toBeNull();
    const thumb = li.querySelector<HTMLImageElement>('.thumb')!;
    thumb.getBoundingClientRect = () => ({ left: 300, right: 334, top: 200, bottom: 250, width: 34, height: 50 }) as DOMRect;
    thumb.dispatchEvent(new Event('mouseenter'));
    await fixture.whenStable();
    const preview = el.querySelector<HTMLImageElement>('.preview')!;
    expect(preview.getAttribute('src')).toBe('full/1.jpg');
    expect(preview.style.left).toBe('346px');
    thumb.dispatchEvent(new Event('mouseleave'));
    await fixture.whenStable();
    expect(el.querySelector('.preview')).toBeNull();
  });

  it('switches to the grid and remembers it', async () => {
    const { el, fixture } = await render([e('1', 2)]);
    el.querySelector<HTMLButtonElement>('mat-button-toggle[value="grid"] button')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.grid .badge')?.textContent).toBe('2×');
    expect(localStorage.getItem('cmCollectionView')).toBe('"grid"');
  });
});
