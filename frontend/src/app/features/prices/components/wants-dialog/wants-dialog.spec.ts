import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { CardNameService } from '../../../../core/cards/card-name.service';
import { Deck } from '../../../../shared/deck/deck.model';
import { initialSelection } from '../../price-selection';
import { WantsDialog } from './wants-dialog';

const names: Record<string, string> = { '1': 'Ash Blossom', '2': 'Called by the Grave', '3': 'Accesscode Talker' };
const deck: Deck = { name: 'd', main: ['1', '1', '1', '2'], extra: ['3'], side: ['1'] };
let ocgOnly = new Set<string>();
const cards = { nameOf: (id: string) => names[id], infoOf: (id: string) => ({ tcgReleased: !ocgOnly.has(id) }) };

describe('WantsDialog', () => {
  beforeEach(() => (ocgOnly = new Set()));

  const render = async (selection = initialSelection(deck)) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { deck, selection } },
        { provide: CardNameService, useValue: cards },
      ],
    });
    const fixture = TestBed.createComponent(WantsDialog);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, text: () => el.querySelector<HTMLTextAreaElement>('textarea')!.value };
  };

  it('exports only selected cards and chosen counts', async () => {
    const sel = initialSelection(deck);
    sel.main['1'] = 1;
    sel.main['2'] = 0;
    const { text } = await render(sel);
    expect(text()).toBe('2 Ash Blossom\n1 Accesscode Talker');
    expect(text()).not.toContain('Called by the Grave');
  });

  it('uses the same export options as the Deck tab', async () => {
    const { fixture, el, text } = await render();
    expect(text()).toBe('4 Ash Blossom\n1 Called by the Grave\n1 Accesscode Talker');
    const boxes = el.querySelectorAll<HTMLInputElement>('mat-checkbox input');
    boxes[3].click(); // "Doppelte zusammenfassen" off
    await fixture.whenStable();
    expect(text()).toBe('3 Ash Blossom\n1 Called by the Grave\n1 Accesscode Talker\n1 Ash Blossom');
    boxes[2].click(); // Side off
    await fixture.whenStable();
    expect(text()).not.toContain('\n1 Ash Blossom');
  });

  it('explains the Cardmarket filters and shows the chosen ones, without putting them into the list', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { deck, selection: initialSelection(deck), filters: { sellerCountry: 7, language: 3, minCondition: 2 } } },
        { provide: CardNameService, useValue: cards },
      ],
    });
    const fixture = TestBed.createComponent(WantsDialog);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.filters strong')?.textContent).toBe('Deutsch · ab Near Mint (NM) · Verkäufer aus Deutschland');
    expect(el.querySelector('.filters')?.textContent).toContain('Shopping Wizard');
    expect(el.querySelector('textarea')!.value).not.toContain('Deutsch');
  });

  it('leaves OCG-only cards out even when selected', async () => {
    ocgOnly = new Set(['3']);
    const { text } = await render();
    expect(text()).not.toContain('Accesscode Talker');
    expect(text()).toContain('Ash Blossom');
  });
});
