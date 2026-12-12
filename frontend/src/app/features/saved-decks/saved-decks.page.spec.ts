import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { CardNameService } from '../../core/cards/card-name.service';
import { DECK_REPOSITORY, DeckRepository } from '../../core/storage/deck-repository';
import { createBackup } from '../../shared/deck/deck-backup';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { SavedDecksPage } from './saved-decks.page';

const d = (id: string, name: string, tags: string[], updatedAt = '2026-12-01T00:00:00.000Z'): SavedDeck => ({
  id,
  name,
  tags,
  main: ['1', '1'],
  extra: ['2'],
  side: [],
  coverCardId: '1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt,
  schemaVersion: 1,
});

describe('SavedDecksPage', () => {
  const render = async (initial: SavedDeck[], repoOverride?: Partial<DeckRepository>) => {
    const data = new Map(initial.map((x) => [x.id, x]));
    const repo: DeckRepository = {
      list: async () => [...data.values()],
      get: async (id) => data.get(id),
      save: async (x) => void data.set(x.id, x),
      delete: async (id) => void data.delete(id),
      ...repoOverride,
    };
    const messages: string[] = [];
    const undo = new Subject<void>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DECK_REPOSITORY, useValue: repo },
        { provide: CardNameService, useValue: { lookup: () => Promise.resolve(), infoOf: () => undefined } },
        { provide: MatSnackBar, useValue: { open: (m: string) => (messages.push(m), { onAction: () => undo }) } },
      ],
    });
    const fixture = TestBed.createComponent(SavedDecksPage);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    };
    await settle();
    const names = () => [...el.querySelectorAll('tbody .name')].map((n) => n.textContent?.trim());
    return { fixture, el, data, messages, undo, settle, names };
  };

  it('shows the empty state', async () => {
    const { el } = await render([]);
    expect(el.textContent).toContain('Noch keine Decks gespeichert.');
    expect(el.querySelector('table')).toBeNull();
  });

  it('lists decks with counts, filters by search and tags, and resets', async () => {
    const { el, settle, names } = await render([d('a', 'Snake-Eye', ['Fire'], '2026-12-02T00:00:00.000Z'), d('b', 'Branded', ['TCG'])]);
    expect(names()).toEqual(['Snake-Eye', 'Branded']);
    expect(el.querySelector('tbody .count')?.textContent?.trim()).toBe('2 · 1 · 0');
    const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'bran';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(names()).toEqual(['Branded']);
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(el.textContent).toContain('Keine Decks für diese Suche.');
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Filter zurücksetzen'))!.click();
    await settle();
    expect(names()).toHaveLength(2);
    el.querySelector<HTMLElement>('mat-chip-option .mdc-evolution-chip__action')!.click(); // "Fire"
    await settle();
    expect(names()).toEqual(['Snake-Eye']);
  });

  it('deletes with undo', async () => {
    const { fixture, data, messages, undo, settle, names } = await render([d('a', 'Snake-Eye', [])]);
    await (fixture.componentInstance as unknown as { remove(x: SavedDeck): Promise<void> }).remove(data.get('a')!);
    await settle();
    expect(messages).toEqual(['„Snake-Eye“ gelöscht.']);
    expect(data.size).toBe(0);
    expect(names()).toEqual([]);
    undo.next();
    await settle();
    expect(data.get('a')?.name).toBe('Snake-Eye');
    expect(names()).toEqual(['Snake-Eye']);
  });

  it('imports a backup and .ydk files, counting broken files', async () => {
    const { el, data, messages, settle } = await render([d('a', 'Alt', [], '2026-12-01T00:00:00.000Z')]);
    const files = [
      new File([JSON.stringify(createBackup([d('a', 'Neu', [], '2026-12-05T00:00:00.000Z'), d('b', 'B', [])]))], 'backup.json'),
      new File(['#main\n1\n2\n'], 'Tenpai.ydk'),
      new File(['#main\n'], 'leer.ydk'),
      new File(['kaputt'], 'x.json'),
    ];
    const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    input.dispatchEvent(new Event('change'));
    // import code is loaded lazily, so wait for the result message
    for (let i = 0; i < 200 && !messages.length; i++) await new Promise((r) => setTimeout(r, 10));
    await settle();
    expect(messages.at(-1)).toBe('2 importiert, 1 aktualisiert, 2 übersprungen');
    expect(data.get('a')?.name).toBe('Neu');
    expect([...data.values()].map((x) => x.name).sort()).toEqual(['B', 'Neu', 'Tenpai']);
  });

  it('explains unavailable storage instead of crashing', async () => {
    const { el } = await render([], { list: () => Promise.reject(new Error('private mode')) });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('nicht verfügbar');
  });
});
