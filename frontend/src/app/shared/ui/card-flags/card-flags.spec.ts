import { TestBed } from '@angular/core/testing';
import type { CardInfo } from '../../deck/deck.model';
import { CardFlags, regionOnly } from './card-flags';

const base: CardInfo = { name: 'x', type: 'Spell Card', frameType: 'spell' };

describe('CardFlags', () => {
  it('marks OCG-only cards, never TCG-only', () => {
    expect(regionOnly({ ...base, tcgReleased: false })).toBe('OCG');
    expect(regionOnly({ ...base, tcgReleased: true, ocgReleased: false })).toBeNull(); // no TCG badge: the API's OCG data lags behind
    expect(regionOnly({ ...base, tcgReleased: true, ocgReleased: true })).toBeNull();
    expect(regionOnly({ ...base, tcgReleased: true })).toBeNull();
  });

  it('shows the banlist mark and the region', async () => {
    const fixture = TestBed.createComponent(CardFlags);
    fixture.componentRef.setInput('info', { ...base, banTcg: 'Limited', tcgReleased: false });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ban')?.textContent).toBe('1');
    expect(el.querySelector('.ban')?.getAttribute('aria-label')).toBe('Limitiert (TCG)');
    expect(el.querySelector('.region')?.getAttribute('aria-label')).toBe('Nur im OCG');
    expect(el.querySelector('.region')?.textContent).toBe('OCG');
    fixture.componentRef.setInput('info', base);
    await fixture.whenStable();
    expect(el.textContent?.trim()).toBe('');
  });
});
