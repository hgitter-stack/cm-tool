import { Component, inject, input, output, signal } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { CardNameService } from '../../../core/cards/card-name.service';
import { addCard, isExtraDeckCard } from '../../../shared/deck/deck-edit';
import { Deck, DeckSection } from '../../../shared/deck/deck.model';
import { CardSearch } from '../card-search/card-search';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../core/i18n/language.service';

const LABELS: Record<DeckSection, string> = { main: 'Main Deck', extra: 'Extra Deck', side: 'Side Deck' };

/** Edit mode: add cards by name. Extra deck monsters go to Extra, everything else to Main, or all to Side. */
@Component({
  selector: 'app-deck-edit-bar',
  imports: [TranslatePipe, CardSearch, MatCheckboxModule],
  template: `
    <app-card-search (picked)="add($event)" />
    <mat-checkbox [checked]="toSide()" (change)="toSide.set($event.checked)">{{ 'Ins Side Deck legen' | t }}</mat-checkbox>
    <p class="status" role="status">{{ status() }}</p>
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 0 var(--cm-space-4); }
    mat-checkbox { margin-top: var(--cm-space-2); }
    .status { grid-column: 1 / -1; margin: 0; min-height: 1.4em; font-size: var(--cm-text-sm); color: var(--mat-sys-on-surface-variant); }
    @media (max-width: 560px) { :host { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class DeckEditBar {
  protected readonly i18n = inject(LanguageService);
  private readonly cards = inject(CardNameService);
  readonly deck = input.required<Deck>();
  readonly edited = output<Deck>();
  protected readonly toSide = signal(false);
  protected readonly status = signal('');

  protected add(id: string): void {
    const info = this.cards.infoOf(id);
    const section: DeckSection = this.toSide() ? 'side' : isExtraDeckCard(info?.frameType) ? 'extra' : 'main';
    this.edited.emit(addCard(this.deck(), section, id));
    this.status.set(this.i18n.t('{name} ins {section} gelegt.', { name: info?.name ?? id, section: LABELS[section] }));
  }
}
