import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CardInfo } from '../../../shared/deck/deck.model';
import { CardDetailDialog } from './card-detail.dialog';

const monster: CardInfo = {
  name: 'Dark Magician',
  type: 'Normal Monster',
  frameType: 'normal',
  imageUrl: 'https://images.ygoprodeck.com/images/cards/46986414.jpg',
  desc: 'The ultimate wizard in terms of attack and defense.',
  atk: 2500,
  def: 2100,
  level: 7,
  attribute: 'DARK',
  race: 'Spellcaster',
  archetype: 'Dark Magician',
};

describe('CardDetailDialog', () => {
  /** Renders the dialog; `after` runs once the loading promise has settled. */
  const render = async (info: CardInfo | undefined, ensureDetails = () => Promise.resolve()): Promise<HTMLElement> => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { id: '46986414' } },
        { provide: CardNameService, useValue: { infoOf: () => info, ensureDetails } },
      ],
    });
    const fixture = TestBed.createComponent(CardDetailDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const labels = (el: HTMLElement) => [...el.querySelectorAll('dt')].map((dt) => dt.textContent);

  it('shows name, effect text and stats of a card', async () => {
    const el = await render(monster);
    expect(el.querySelector('h2')?.textContent).toContain('Dark Magician');
    expect(el.querySelector('.desc')?.textContent).toContain('ultimate wizard');
    const values = Object.fromEntries([...el.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]));
    expect(values).toMatchObject({ ATK: '2500', DEF: '2100', Stufe: '7', Attribut: 'DARK' });
  });

  it('labels the level as Rang for Xyz monsters', async () => {
    const el = await render({ ...monster, type: 'XYZ Monster', level: 4 });
    expect(labels(el)).toContain('Rang');
    expect(labels(el)).not.toContain('Stufe');
  });

  it('shows the link value and no DEF for Link monsters', async () => {
    const el = await render({ name: 'Accesscode Talker', type: 'Link Monster', frameType: 'link', linkval: 3, atk: 2300 });
    expect(labels(el)).toEqual(expect.arrayContaining(['Link-Wert', 'ATK']));
    expect(labels(el)).not.toContain('DEF');
  });

  it('loads the text when the cache predates it', async () => {
    const ensure = vi.fn(() => Promise.resolve());
    const el = await render({ name: 'Old Cache', type: 'Spell Card', frameType: 'spell' }, ensure);
    expect(ensure).toHaveBeenCalledWith(['46986414']);
    expect(el.textContent).toContain('Kein Kartentext verfügbar.');
  });

  it('says so when the card is unknown', async () => {
    const el = await render(undefined);
    expect(el.textContent).toContain('Zu „46986414“ gibt es keine Kartendaten.');
  });
});
