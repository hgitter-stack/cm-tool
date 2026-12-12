import { TestBed } from '@angular/core/testing';
import { CardNameService } from '../../../core/cards/card-name.service';
import { DeckEditBar } from './deck-edit-bar';

const info: Record<string, { name: string; frameType: string }> = {
  '1': { name: 'Ash Blossom', frameType: 'effect' },
  '2': { name: 'Accesscode Talker', frameType: 'link' },
};

describe('DeckEditBar', () => {
  it('puts extra deck monsters into Extra, others into Main, or everything into Side', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: CardNameService, useValue: { infoOf: (id: string) => info[id], search: async () => [] } }],
    });
    const fixture = TestBed.createComponent(DeckEditBar);
    let deck = { name: 'd', main: [] as string[], extra: [] as string[], side: [] as string[] };
    fixture.componentRef.setInput('deck', deck);
    fixture.componentInstance.edited.subscribe((d) => {
      deck = d;
      fixture.componentRef.setInput('deck', d);
    });
    await fixture.whenStable();
    const bar = fixture.componentInstance as unknown as { add(id: string): void; toSide: { set(v: boolean): void } };
    bar.add('1');
    bar.add('2');
    bar.toSide.set(true);
    bar.add('2');
    expect(deck).toEqual({ name: 'd', main: ['1'], extra: ['2'], side: ['2'] });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Accesscode Talker ins Side Deck gelegt.');
  });
});
