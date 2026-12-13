import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CurrentDeckService } from '../../../core/deck/current-deck.service';
import { DECK_REPOSITORY, DeckRepository } from '../../../core/storage/deck-repository';
import { SavedDeck } from '../../../shared/deck/saved-deck.model';
import { DeckEditorPage } from './deck-editor.page';

const saved: SavedDeck = { id: 's1', name: 'Snake-Eye', tags: ['Fire'], main: ['1'], extra: [], side: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 1 };

describe('DeckEditorPage', () => {
  const render = async (inputs: { id?: string; aus?: string }, dialogResult?: unknown, before?: () => void) => {
    const data = new Map([[saved.id, saved]]);
    const repo: DeckRepository = { list: async () => [...data.values()], get: async (id) => data.get(id), save: async (d) => void data.set(d.id, d), delete: async (id) => void data.delete(id) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DECK_REPOSITORY, useValue: repo },
        { provide: CardNameService, useValue: { lookup: async () => undefined, ensureRegionInfo: async () => undefined, search: async () => [], infoOf: () => undefined, nameOf: () => undefined, canonicalId: (id: string) => id } },
        { provide: MatSnackBar, useValue: { open: () => ({ onAction: () => of() }) } },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(dialogResult) }) } },
      ],
    });
    before?.();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(DeckEditorPage);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 20));
    await fixture.whenStable();
    const page = fixture.componentInstance as unknown as {
      deck(): { name: string; main: string[] };
      dirty(): boolean;
      applyEdit(d: unknown): void;
      save(): Promise<void>;
      canLeave(): boolean;
    };
    return { fixture, el: fixture.nativeElement as HTMLElement, data, page, navigate };
  };

  it('edits a saved deck and overwrites it on save', async () => {
    const { el, data, page } = await render({ id: 's1' });
    expect(el.querySelector('h1')?.textContent).toBe('Snake-Eye');
    expect(document.title).toBe('Snake-Eye · Gespeicherte Decks');
    expect(el.querySelector('app-back-link a')?.getAttribute('href')).toBe('/decks');
    expect(page.dirty()).toBe(false);
    page.applyEdit({ ...page.deck(), main: ['1', '2'] });
    expect(page.dirty()).toBe(true);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(page.canLeave()).toBe(false);
    await page.save();
    expect(data.get('s1')).toMatchObject({ main: ['1', '2'], tags: ['Fire'], createdAt: saved.createdAt });
    expect(page.dirty()).toBe(false);
    expect(page.canLeave()).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('saves a new deck prefilled from the Wants tab and opens it by id', async () => {
    const { page, data, navigate } = await render({ aus: 'wants' }, { mode: 'new', name: 'Tenpai', tags: ['TCG'] }, () =>
      TestBed.inject(CurrentDeckService).deck.set({ name: 'Tenpai.ydk', main: ['5'], extra: [], side: [] }),
    );
    expect(page.deck()).toMatchObject({ name: 'Tenpai', main: ['5'] });
    expect(page.dirty()).toBe(true);
    await page.save();
    const created = [...data.values()].find((d) => d.name === 'Tenpai')!;
    expect(created).toMatchObject({ main: ['5'], tags: ['TCG'] });
    expect(navigate).toHaveBeenCalledWith(['/decks', created.id], { replaceUrl: true });
  });

  it('starts empty on /decks/neu and reports unknown ids', async () => {
    const empty = await render({});
    expect(empty.page.deck()).toMatchObject({ name: 'Neues Deck', main: [] });
    expect(empty.page.dirty()).toBe(false);
    TestBed.resetTestingModule();
    const missing = await render({ id: 'nope' });
    expect(missing.el.textContent).toContain('Deck nicht gefunden');
  });
});
