import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { CurrentDeckService } from '../../../../core/deck/current-deck.service';
import { DECK_REPOSITORY, DeckRepository } from '../../../../core/storage/deck-repository';
import { SavedDeck } from '../../../../shared/deck/saved-deck.model';
import { SaveDeckDialogData, SaveDeckDialogResult } from '../../../../shared/ui/save-deck-dialog/save-deck-dialog';
import { SaveDeckButton } from './save-deck-button';

describe('SaveDeckButton', () => {
  const render = async (results: (SaveDeckDialogResult | undefined)[]) => {
    const data = new Map<string, SavedDeck>();
    const repo: DeckRepository = {
      list: async () => [...data.values()],
      get: async (id) => data.get(id),
      save: async (d) => void data.set(d.id, d),
      delete: async (id) => void data.delete(id),
    };
    const opened: SaveDeckDialogData[] = [];
    const messages: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: DECK_REPOSITORY, useValue: repo },
        { provide: MatDialog, useValue: { open: (_: unknown, c: { data: SaveDeckDialogData }) => (opened.push(c.data), { afterClosed: () => of(results.shift()) }) } },
        { provide: MatSnackBar, useValue: { open: (m: string) => messages.push(m) } },
      ],
    });
    const current = TestBed.inject(CurrentDeckService);
    current.deck.set({ name: 'Snake-Eye.ydk', main: ['1'], extra: [], side: [] });
    const fixture = TestBed.createComponent(SaveDeckButton);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const click = async () => {
      const n = opened.length;
      el.querySelector('button')!.click();
      // the dialog is imported lazily, so wait for open() instead of a fixed time
      for (let i = 0; i < 200 && opened.length === n; i++) await new Promise((r) => setTimeout(r, 10));
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    };
    return { fixture, el, data, opened, messages, current, click };
  };

  it('saves, shows the badge, and asks again after another deck with the same name is loaded', async () => {
    const { el, data, opened, messages, current, click, fixture } = await render([
      { mode: 'new', name: 'Snake-Eye', tags: ['Fire'] },
      { mode: 'overwrite', name: 'Snake-Eye', tags: ['Fire', 'TCG'] },
    ]);
    await click();
    expect(opened[0]).toMatchObject({ name: 'Snake-Eye', conflictName: undefined });
    expect(data.size).toBe(1);
    expect(messages).toEqual(['„Snake-Eye“ gespeichert.']);
    expect(el.textContent).toContain('Gespeichert');

    current.deck.set({ name: 'Snake-Eye.ydk', main: ['2'], extra: [], side: [] });
    await fixture.whenStable();
    expect(el.querySelector('button')?.textContent).toContain('Deck speichern');
    await click();
    expect(opened[1]).toMatchObject({ conflictName: 'Snake-Eye', allTags: ['Fire'] });
    expect(data.size).toBe(1);
    expect([...data.values()][0]).toMatchObject({ main: ['2'], tags: ['Fire', 'TCG'] });
  });

  it('does nothing when the dialog is cancelled', async () => {
    const { data, click, el } = await render([undefined]);
    await click();
    expect(data.size).toBe(0);
    expect(el.querySelector('button')?.textContent).toContain('Deck speichern');
  });
});
