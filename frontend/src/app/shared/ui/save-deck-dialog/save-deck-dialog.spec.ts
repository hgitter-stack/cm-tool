import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SaveDeckDialog, SaveDeckDialogData } from './save-deck-dialog';

describe('SaveDeckDialog', () => {
  const render = async (data: Partial<SaveDeckDialogData> = {}) => {
    const closed: unknown[] = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { title: 'Deck speichern', name: 'Snake-Eye', tags: ['Fire'], allTags: ['Fire', 'TCG'], ...data } },
        { provide: MatDialogRef, useValue: { close: (v: unknown) => closed.push(v) } },
      ],
    });
    const fixture = TestBed.createComponent(SaveDeckDialog);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label))!;
    return { fixture, el, closed, button };
  };

  it('saves a new deck with name and tags', async () => {
    const { fixture, el, closed } = await render();
    expect(el.querySelector('mat-chip-row')?.textContent).toContain('Fire');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(closed).toEqual([{ mode: 'new', name: 'Snake-Eye', tags: ['Fire'] }]);
  });

  it('asks overwrite or new first when the deck exists', async () => {
    const { fixture, el, closed, button } = await render({ conflictName: 'Snake-Eye' });
    expect(el.textContent).toContain('„Snake-Eye“ ist schon gespeichert.');
    expect(el.querySelector('form')).toBeNull();
    button('Als neues Deck').click();
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('input[name=name]')!.value).toBe('Snake-Eye (Kopie)');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(closed).toEqual([{ mode: 'new', name: 'Snake-Eye (Kopie)', tags: ['Fire'] }]);
  });

  it('overwrites keeping the name', async () => {
    const { fixture, el, closed, button } = await render({ conflictName: 'Snake-Eye' });
    button('Überschreiben').click();
    await fixture.whenStable();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(closed).toEqual([{ mode: 'overwrite', name: 'Snake-Eye', tags: ['Fire'] }]);
  });
});
