import { BreakpointObserver } from '@angular/cdk/layout';
import { of } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App shell', () => {
  beforeEach(() => localStorage.clear());
  beforeEach(() => TestBed.configureTestingModule({ imports: [App], providers: [provideRouter(routes)] }));

  it('lists Deck and the placeholder pages in the navigation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const labels = [...fixture.nativeElement.querySelectorAll('.side-nav .label')].map((e: Element) => e.textContent?.trim());
    expect(labels).toEqual(['Wants', 'Preise', 'Gespeicherte Decks', 'Sammlung', 'Testing', 'Rechner']);
  });

  it('has a skip link to the main content', async () => {
    const fixture = TestBed.createComponent(App);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    (fixture.nativeElement.querySelector('.skip') as HTMLAnchorElement).click();
    expect(document.activeElement?.id).toBe('inhalt');
  });

  it('shows the page heading in the top toolbar, not in the page body', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/sammlung');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('mat-toolbar h1')?.textContent?.trim()).toBe('Sammlung');
    expect(el.querySelector('main h1')).toBeNull();
    expect(el.querySelectorAll('h1').length).toBe(1);
  });

  it('toggles the theme', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const toggle = fixture.nativeElement.querySelector('mat-toolbar button:last-child') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect(document.documentElement.dataset['theme']).toBe('light');
  });
});

describe('App shell on phones', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: true, breakpoints: {} }) } },
      ],
    }),
  );

  it('shows a bottom navigation with short labels instead of the side navigation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const labels = [...el.querySelectorAll('.bottom-nav a span')].map((e) => e.textContent);
    expect(labels).toEqual(['Wants', 'Preise', 'Decks', 'Sammlung', 'Testing', 'Rechner']);
    expect(el.querySelector('mat-sidenav')?.classList).not.toContain('mat-drawer-opened');
  });
});
