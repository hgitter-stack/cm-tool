import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { CardNameService } from '../../../../core/cards/card-name.service';
import { DECK_SECTIONS, Deck, DeckSection } from '../../../../shared/deck/deck.model';
import { cardmarketWants } from '../../../../shared/export/cardmarket-wants';
import { ExportPanel } from '../../../../shared/ui/export-panel/export-panel';
import { CardmarketFilters, NO_FILTERS, describeFilters } from '../../cardmarket-filters';
import { PriceSelection, selectionToWantsInput } from '../../price-selection';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../../core/i18n/language.service';

export interface WantsDialogData {
  deck: Deck;
  selection: PriceSelection;
  /** The filters chosen in the prices tab; the import text cannot carry them. */
  filters?: CardmarketFilters;
}

/** The Deck tab's export panel, fed with only the selected copies. */
@Component({
  selector: 'app-wants-dialog',
  imports: [TranslatePipe, MatDialogModule, MatButtonModule, MatIconModule, ExportPanel],
  template: `
    <div class="bar">
      <h2 mat-dialog-title>{{ 'Wants-Liste aus deiner Auswahl' | t }}</h2>
      <button mat-icon-button mat-dialog-close [attr.aria-label]="'Schließen' | t"><mat-icon>close</mat-icon></button>
    </div>
    <mat-dialog-content>
      <aside app-export-panel [text]="text()" [(include)]="include" [(merge)]="merge"></aside>
      <section class="filters" aria-labelledby="wants-filters">
        <h3 id="wants-filters">{{ 'Sprache, Zustand und Verkäuferland' | t }}</h3>
        @if (filterText) {
          <p>{{ 'Deine Filter aus dem Preise-Tab:' | t }} <strong>{{ filterText }}</strong></p>
        }
        <p>{{ 'Die Liste enthält nur Anzahl und Kartenname. Filter kommen beim Import nicht mit, du stellst sie danach auf Cardmarket ein:' | t }}</p>
        <ul>
          <li>{{ 'Sprache und Mindestzustand: in der Wants-Liste die Karten bearbeiten, für mehrere Karten auf einmal über die Sammelbearbeitung.' | t }}</li>
          <li>{{ 'Verkäuferland: beim Kaufen im Shopping Wizard die Länder der Verkäufer auswählen.' | t }}</li>
        </ul>
      </section>
    </mat-dialog-content>
  `,
  styles: `
    .bar { display: flex; align-items: center; justify-content: space-between; padding-inline-end: var(--cm-space-3); }
    h2 { font-family: var(--cm-font-brand); }
    .filters { margin-top: var(--cm-space-4); font-size: var(--cm-text-sm); color: var(--mat-sys-on-surface-variant); }
    .filters h3 { margin: 0 0 var(--cm-space-2); font: 700 var(--cm-text-body) var(--cm-font-brand); color: var(--mat-sys-on-surface); }
    .filters p, .filters ul { margin: 0 0 var(--cm-space-2); }
    .filters ul { padding-inline-start: 1.2em; }
    strong { color: var(--mat-sys-on-surface); }
  `,
})
export class WantsDialog {
  protected readonly i18n = inject(LanguageService);
  private readonly data = inject<WantsDialogData>(MAT_DIALOG_DATA);
  private readonly cards = inject(CardNameService);
  protected readonly filterText = describeFilters(this.data.filters ?? NO_FILTERS, (de, p) => this.i18n.t(de, p));
  /** Everything selected was picked on purpose, so all sections start included. */
  protected readonly include = signal<Record<DeckSection, boolean>>({ main: true, extra: true, side: true });
  protected readonly merge = signal(true);
  protected readonly text = computed(() =>
    cardmarketWants.render(
      selectionToWantsInput(this.data.deck, this.data.selection, {
        sections: DECK_SECTIONS.filter((s) => this.include()[s]),
        merge: this.merge(),
        nameOf: this.cards.nameOf,
      }, (id) => this.cards.infoOf(id)?.tcgReleased === false),
    ),
  );
}
