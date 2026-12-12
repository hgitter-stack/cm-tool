import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { DECK_SECTIONS, Deck, DeckSection } from '../../../../shared/deck/deck.model';
import { WantsMode } from '../../../../shared/wants/wants-list.model';
import { Canonical, Owned, wantedFromDeck } from '../../../../shared/wants/wants-list.ops';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

export interface CreateWantsDialogData {
  deck: Deck;
  name: string;
  /** Sections preselected (as in the export panel). */
  include: Record<DeckSection, boolean>;
  /** Empty map = empty collection: "Nur fehlende" is disabled. */
  owned: Owned;
  canonical: Canonical;
}

export interface CreateWantsDialogResult {
  name: string;
  mode: WantsMode;
  sections: DeckSection[];
}

const LABELS: Record<DeckSection, string> = { main: 'Main', extra: 'Extra', side: 'Side' };

/** Name, "Nur fehlende Karten" or "Ganzes Deck", and sections for a new wants list, with a live count. */
@Component({
  selector: 'app-create-wants-dialog',
  imports: [TranslatePipe, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatRadioModule, MatCheckboxModule],
  template: `
    <h2 mat-dialog-title>{{ 'Als Wants-Liste speichern' | t }}</h2>
    <mat-dialog-content>
      <mat-form-field>
        <mat-label>Name</mat-label>
        <input matInput cdkFocusInitial [value]="name()" (input)="name.set($any($event.target).value)" (keydown.enter)="ok()" />
      </mat-form-field>
      <mat-radio-group class="modes" [attr.aria-label]="'Welche Karten' | t" [value]="mode()" (change)="mode.set($event.value)">
        <mat-radio-button value="missing" [disabled]="!hasCollection">{{ 'Nur fehlende Karten' | t }}</mat-radio-button>
        <mat-radio-button value="all">{{ 'Ganzes Deck' | t }}</mat-radio-button>
      </mat-radio-group>
      @if (!hasCollection) {
        <p class="hint">{{ 'Deine Sammlung ist leer, deshalb kommt das ganze Deck in die Liste.' | t }}</p>
      }
      <fieldset class="opts">
        <legend>{{ 'Bereiche' | t }}</legend>
        @for (s of sectionKeys; track s) {
          <mat-checkbox [checked]="sections()[s]" (change)="toggle(s, $event.checked)">{{ labels[s] }}</mat-checkbox>
        }
      </fieldset>
      <p class="count" aria-live="polite">{{ 'Ergibt {cards} Karten ({copies} Exemplare)' | t: preview() }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>{{ 'Abbrechen' | t }}</button>
      <button mat-flat-button type="button" [disabled]="!preview().cards" (click)="ok()">{{ 'Liste speichern' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    h2 { font-family: var(--cm-font-brand); }
    mat-form-field { width: 100%; }
    .modes { display: flex; flex-direction: column; gap: var(--cm-space-1); }
    .hint { margin: var(--cm-space-1) 0 0; color: var(--mat-sys-on-surface-variant); font-size: var(--cm-text-sm); }
    .opts { border: 0; padding: 0; margin: var(--cm-space-3) 0 0; display: flex; flex-wrap: wrap; gap: var(--cm-space-2); }
    .opts legend { font: 600 var(--cm-text-sm) var(--cm-font-body); color: var(--mat-sys-on-surface-variant); padding: 0; }
    .count { margin: var(--cm-space-3) 0 0; font: 600 var(--cm-text-sm) var(--cm-font-mono); }
  `,
})
export class CreateWantsDialog {
  protected readonly data = inject<CreateWantsDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<CreateWantsDialog, CreateWantsDialogResult>>(MatDialogRef);

  protected readonly sectionKeys = DECK_SECTIONS;
  protected readonly labels = LABELS;
  protected readonly hasCollection = this.data.owned.size > 0;
  protected readonly name = signal(this.data.name);
  protected readonly mode = signal<WantsMode>(this.hasCollection ? 'missing' : 'all');
  protected readonly sections = signal<Record<DeckSection, boolean>>({ ...this.data.include });

  protected readonly preview = computed(() => {
    const chosen = DECK_SECTIONS.filter((s) => this.sections()[s]);
    const w = wantedFromDeck(this.data.deck, chosen, this.mode(), this.data.owned, this.data.canonical);
    return { cards: w.size, copies: [...w.values()].reduce((a, b) => a + b, 0) };
  });

  protected toggle(s: DeckSection, on: boolean): void {
    this.sections.update((v) => ({ ...v, [s]: on }));
  }

  protected ok(): void {
    if (!this.preview().cards) return;
    this.ref.close({ name: this.name().trim() || this.data.name, mode: this.mode(), sections: DECK_SECTIONS.filter((s) => this.sections()[s]) });
  }
}
