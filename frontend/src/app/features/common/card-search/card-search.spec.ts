import { DeferBlockState, TestBed } from '@angular/core/testing';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CardSearch } from './card-search';

const info: Record<string, { name: string; nameDe?: string; type: string; frameType: string }> = {
  '1': { name: 'Ash Blossom & Joyous Spring', nameDe: 'Aschblüte & Freudiger Frühling', type: 'Effect Monster', frameType: 'effect' },
  '2': { name: 'Ash Blossom Token', type: 'Token', frameType: 'token' },
};

describe('CardSearch list mode', () => {
  it('keeps hits visible, adds on click and on Enter, keeps the query', async () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [{ provide: CardNameService, useValue: { search: async () => ['1', '2'], infoOf: (id: string) => info[id] } }],
    });
    const fixture = TestBed.createComponent(CardSearch);
    fixture.componentRef.setInput('mode', 'list');
    const picked: string[] = [];
    fixture.componentInstance.picked.subscribe((id) => picked.push(id));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input')!;
    input.value = 'ash';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(350);
    fixture.detectChanges();
    const hits = [...el.querySelectorAll<HTMLButtonElement>('.list button')];
    expect(hits.map((b) => b.querySelector('.name')?.textContent)).toEqual(['Aschblüte & Freudiger Frühling', 'Ash Blossom Token']);
    hits[1].click();
    hits[1].click();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(picked).toEqual(['2', '2', '1']);
    fixture.detectChanges();
    expect(input.value).toBe('ash');
    expect(el.querySelectorAll('.list button').length).toBe(2);
    vi.useRealTimers();
  });

  it('searches by filter alone, shows removable chips and sorts hits', async () => {
    vi.useFakeTimers();
    const calls: unknown[][] = [];
    const db: Record<string, { name: string; type: string; frameType: string; atk?: number }> = {
      a: { name: 'Alpha', type: 'Effect Monster', frameType: 'effect', atk: 1000 },
      b: { name: 'Beta', type: 'Effect Monster', frameType: 'effect', atk: 3000 },
    };
    TestBed.configureTestingModule({
      providers: [{ provide: CardNameService, useValue: { search: async (...args: unknown[]) => (calls.push(args), ['a', 'b']), infoOf: (id: string) => db[id] } }],
    });
    const fixture = TestBed.createComponent(CardSearch);
    fixture.componentRef.setInput('mode', 'list');
    fixture.componentRef.setInput('filterable', true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('.filter-btn')!.click();
    fixture.detectChanges();
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    fixture.detectChanges();
    const chip = (label: string) => [...el.querySelectorAll<HTMLButtonElement>('app-card-filter-panel .chip')].find((b) => b.textContent?.trim() === label)!;
    chip('FEUER').click();
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(350);
    fixture.detectChanges();
    expect(calls.at(-1)?.[0]).toBe('');
    expect(calls.at(-1)?.[2]).toMatchObject({ attributes: ['FIRE'] });
    expect(el.querySelector('.count')?.textContent).toBe('1');
    const names = () => [...el.querySelectorAll('.list .name')].map((n) => n.textContent);
    expect(names()).toEqual(['Alpha', 'Beta']);
    const select = el.querySelector<HTMLSelectElement>('.sort select')!;
    select.value = 'atk';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(names()).toEqual(['Beta', 'Alpha']);
    el.querySelector<HTMLButtonElement>('app-filter-chips .achip')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.achip')).toBeNull();
    expect(el.querySelector('.count')).toBeNull();
    vi.useRealTimers();
  });

  it('shows the big card beside a hovered or focused hit and hides it again', async () => {
    vi.useFakeTimers();
    const card = { name: 'Alpha', type: 'Effect Monster', frameType: 'effect', imageUrl: 'full/a.jpg', imageUrlSmall: 'small/a.jpg', desc: 'Draw 1 card.' };
    TestBed.configureTestingModule({
      providers: [{ provide: CardNameService, useValue: { search: async (q: string) => (q === 'alpha' ? ['a', 'b'] : []), infoOf: (id: string) => ({ ...card, imageUrl: `full/${id}.jpg` }) } }],
    });
    const fixture = TestBed.createComponent(CardSearch);
    fixture.componentRef.setInput('mode', 'list');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input')!;
    const type = async (q: string) => {
      input.value = q;
      input.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(350);
      fixture.detectChanges();
    };
    const preview = () => document.querySelector('.card-preview-pane .preview');
    const fire = (type: string, target: Element) => {
      target.dispatchEvent(new Event(type));
      fixture.detectChanges();
    };
    await type('alpha');
    const hit = el.querySelector('.pick')!;
    expect(preview()).toBeNull();
    for (const [on, off, target] of [['mouseenter', 'mouseleave', hit], ['focus', 'blur', hit], ['mouseenter', 'wheel', el.querySelector('.list')!]] as const) {
      fire(on, hit);
      expect(preview()?.querySelector('img')?.getAttribute('src')).toBe('full/a.jpg');
      expect(preview()?.textContent).toContain('Draw 1 card.');
      fire(off, target);
      expect(preview()).toBeNull();
    }
    const other = el.querySelectorAll('.pick')[1];
    fire('mouseenter', hit);
    hit.dispatchEvent(new Event('mouseleave'));
    fire('mouseenter', other);
    expect([...document.querySelectorAll('.card-preview-pane img')].map((i) => i.getAttribute('src'))).toEqual(['full/b.jpg']);
    await type('nothing');
    expect(preview()).toBeNull();
    vi.useRealTimers();
  });
});
