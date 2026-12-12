import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CardNameService } from '../../core/cards/card-name.service';
import { CurrentDeckService } from '../../core/deck/current-deck.service';
import { COLLECTION_REPOSITORY } from '../../core/storage/collection-repository';
import { DECK_REPOSITORY } from '../../core/storage/deck-repository';
import { CardInfo } from '../../shared/deck/deck.model';
import { WantsListPage } from './wants-list.page';

const db: Record<string, CardInfo> = { '1': { name: 'Ash Blossom', type: 'Effect Monster', frameType: 'effect' } };

describe('WantsListPage', () => {
  // the open deck is stored now; start every test without one
  beforeEach(() => localStorage.clear());
  let messages: string[];

  const render = async () => {
    messages = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: CardNameService,
          useValue: { lookup: () => Promise.resolve(), infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name },
        },
        { provide: MatSnackBar, useValue: { open: (m: string) => messages.push(m) } },
      ],
    });
    const fixture = TestBed.createComponent(WantsListPage);
    document.body.appendChild(fixture.nativeElement); // focus() needs an attached element
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  const paste = async (fixture: { whenStable(): Promise<unknown> }, el: HTMLElement, text: string) => {
    el.querySelector('textarea')!.value = text;
    el.querySelector<HTMLButtonElement>('details button')!.click();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };

  it('starts with the drop zone', async () => {
    const { el } = await render();
    expect(el.querySelector('[app-deck-upload]')).not.toBeNull();
    expect(el.querySelector('[app-deck-list]')).toBeNull();
  });

  it('loads a pasted deck: header, panels, export text and a snackbar', async () => {
    const { fixture, el } = await render();
    await paste(fixture, el, '#main\n1\n1\n404');
    expect(el.querySelector('h1')?.textContent).toBe('Eingefügtes Deck');
    expect(el.querySelector('.meta')?.textContent).toContain('3 Main');
    expect(el.querySelector<HTMLTextAreaElement>('.txt')?.value).toBe('2 Ash Blossom');
    expect(messages.at(-1)).toBe('1 Karte(n) konnten nicht gefunden werden (rot markiert). Ist der Rechner online?');
    expect(document.activeElement).toBe(el.querySelector('h1'));
  });

  it('reports an empty deck via snackbar and stays on the drop zone', async () => {
    const { fixture, el } = await render();
    await paste(fixture, el, '#main\n');
    expect(messages).toEqual(['In der Datei wurden keine Karten gefunden. Ist es wirklich eine .ydk?']);
    expect(el.querySelector('[app-deck-list]')).toBeNull();
  });

  it('goes back to the drop zone with "Anderes Deck"', async () => {
    const { fixture, el } = await render();
    await paste(fixture, el, '#main\n1');
    el.querySelector<HTMLButtonElement>('.head button')!.click();
    await fixture.whenStable();
    expect(el.querySelector('[app-deck-upload]')).not.toBeNull();
    expect(document.activeElement?.textContent).toContain('Datei auswählen');
  });
});

describe('WantsListPage ?saved=<id>', () => {
  // the open deck is stored now; start every test without one
  beforeEach(() => localStorage.clear());
  it('opens a saved deck and marks it as saved', async () => {
    const saved = { id: 's1', name: 'Gespeichert 1', tags: [], main: ['1'], extra: [], side: [], createdAt: '', updatedAt: '', schemaVersion: 1 };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CardNameService, useValue: { lookup: () => Promise.resolve(), infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name } },
        { provide: MatSnackBar, useValue: { open: () => undefined } },
        { provide: DECK_REPOSITORY, useValue: { list: async () => [saved] } },
      ],
    });
    const fixture = TestBed.createComponent(WantsListPage);
    fixture.componentRef.setInput('saved', 's1');
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toBe('Gespeichert 1');
    expect(TestBed.inject(CurrentDeckService).savedId()).toBe('s1');
    expect(el.querySelector('.head')?.textContent).toContain('Gespeichert');
  });
});

describe('WantsListPage with a collection', () => {
  it('shows owned counts and can export only the missing cards', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: CardNameService,
          useValue: { lookup: () => Promise.resolve(), infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name, canonicalId: (id: string) => id },
        },
        { provide: MatSnackBar, useValue: { open: () => undefined } },
        { provide: COLLECTION_REPOSITORY, useValue: { getAll: async () => [{ cardId: '1', count: 1, addedAt: '', updatedAt: '' }] } },
      ],
    });
    const fixture = TestBed.createComponent(WantsListPage);
    await fixture.whenStable();
    TestBed.inject(CurrentDeckService).deck.set({ name: 'd', main: ['1', '1'], extra: [], side: [] });
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const txt = () => el.querySelector<HTMLTextAreaElement>('.txt')!.value;
    expect(el.querySelector('.own')?.textContent).toBe('1/2');
    expect(el.querySelector('.missing-count')?.textContent).toBe('Dir fehlen 1 von 2 Karten');
    expect(txt()).toBe('2 Ash Blossom');
    el.querySelector<HTMLButtonElement>('mat-slide-toggle button')!.click();
    await fixture.whenStable();
    expect(txt()).toBe('1 Ash Blossom');
    expect(localStorage.getItem('cmWantsOnlyMissing')).toBe('true');
  });
});

describe('WantsListPage editor links', () => {
  // the open deck is stored now; start every test without one
  beforeEach(() => localStorage.clear());
  it('links to a new deck in the editor and, for a loaded deck, to the editor prefilled from Wants', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CardNameService, useValue: { lookup: () => Promise.resolve(), infoOf: (id: string) => db[id], nameOf: (id: string) => db[id]?.name, canonicalId: (id: string) => id } },
        { provide: MatSnackBar, useValue: { open: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(WantsListPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const link = (text: string) => [...el.querySelectorAll('a')].find((a) => a.textContent?.includes(text))?.getAttribute('href');
    expect(link('Neues Deck erstellen')).toBe('/decks/neu');
    TestBed.inject(CurrentDeckService).deck.set({ name: 'd', main: ['1'], extra: [], side: [] });
    await fixture.whenStable();
    expect(link('Im Editor öffnen')).toBe('/decks/neu?aus=wants');
    expect(el.querySelector('button[aria-label^="Entfernen"]')).toBeNull();
  });
});
