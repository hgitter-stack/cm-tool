import { TestBed } from '@angular/core/testing';
import { DistributionBar } from './distribution-bar';

describe('DistributionBar', () => {
  it('renders one segment per non-empty entry and describes them for screen readers', async () => {
    const fixture = TestBed.createComponent(DistributionBar);
    fixture.componentRef.setInput('label', 'Main Deck');
    fixture.componentRef.setInput('segments', [
      { label: 'Effekt', count: 3, color: 'red' },
      { label: 'Falle', count: 0, color: 'blue' },
      { label: 'Zauber', count: 2, color: 'green' },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const segs = [...el.querySelectorAll<HTMLElement>('.seg')];
    expect(segs.map((s) => s.style.flexGrow)).toEqual(['3', '2']);
    expect(el.querySelector('.bar')?.getAttribute('aria-label')).toBe('Main Deck: Effekt 3, Zauber 2');
  });
});
