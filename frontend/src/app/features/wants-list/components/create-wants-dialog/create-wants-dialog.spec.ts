import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { CreateWantsDialog, CreateWantsDialogData } from './create-wants-dialog';

const deck = { name: 'D', main: ['1', '1', '2'], extra: ['3'], side: ['4'] };

function setup(owned: Record<string, number>) {
  const close = vi.fn();
  const data: CreateWantsDialogData = {
    deck,
    name: 'D',
    include: { main: true, extra: true, side: false },
    owned: new Map(Object.entries(owned)),
    canonical: (id) => id,
  };
  TestBed.configureTestingModule({ providers: [{ provide: MAT_DIALOG_DATA, useValue: data }, { provide: MatDialogRef, useValue: { close } }] });
  const f = TestBed.createComponent(CreateWantsDialog);
  f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  return { f, el, close };
}

describe('CreateWantsDialog', () => {
  it('preselects only missing cards and counts them', () => {
    const { el, close } = setup({ 1: 2 });
    expect(el.querySelector('.count')?.textContent).toContain('2 Karten (2 Exemplare)');
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Liste speichern'))!.click();
    expect(close).toHaveBeenCalledWith({ name: 'D', mode: 'missing', sections: ['main', 'extra'] });
  });

  it('uses the whole deck when the collection is empty', () => {
    const { el } = setup({});
    expect(el.textContent).toContain('Deine Sammlung ist leer');
    expect(el.querySelector('.count')?.textContent).toContain('3 Karten (4 Exemplare)');
  });
});
