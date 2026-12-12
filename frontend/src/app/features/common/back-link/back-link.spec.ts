import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BackLink } from './back-link';

describe('BackLink', () => {
  it('links back with an accessible name', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(BackLink);
    fixture.componentRef.setInput('to', '/decks');
    fixture.componentRef.setInput('label', 'Gespeicherte Decks');
    await fixture.whenStable();
    const a = (fixture.nativeElement as HTMLElement).querySelector('a')!;
    expect(a.getAttribute('href')).toBe('/decks');
    expect(a.getAttribute('aria-label')).toBe('Zurück zu Gespeicherte Decks');
    expect(a.textContent).toContain('Gespeicherte Decks');
  });
});
