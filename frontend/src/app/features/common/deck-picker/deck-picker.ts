import { Component, computed, inject, input, model, signal } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { SavedDecksStore } from '../../../core/saved-decks/saved-decks.store';
import { filterDecks, sortDecks } from '../../../shared/deck/saved-deck-filter';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../core/i18n/language.service';

/** Value of the picker: the Wants tab's deck, or a saved deck's id. */
export const CURRENT_DECK = 'current';

/**
 * Picks a deck (prices, testing): the one loaded in the Wants tab, or a saved deck.
 * A searchable autocomplete, so long lists stay usable. Hidden while there are no saved decks.
 */
@Component({
  selector: 'app-deck-picker',
  imports: [TranslatePipe, MatAutocompleteModule, MatFormFieldModule, MatInputModule, MatIconModule],
  template: `
    @if (store.decks().length) {
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Deck</mat-label>
        <mat-icon matPrefix>search</mat-icon>
        <input
          matInput
          [matAutocomplete]="auto"
          [value]="typed() ?? selectedLabel()"
          [placeholder]="'Gespeichertes Deck suchen' | t"
          (input)="typed.set($any($event.target).value)"
          (focus)="$any($event.target).select()"
        />
        <mat-autocomplete #auto="matAutocomplete" [displayWith]="labelOf" (optionSelected)="pick($event.option.value)" (closed)="typed.set(null)">
          @if (currentName() !== null) {
            <mat-option [value]="current">{{ 'Aktuelles Deck aus Wants-Tab' | t }}: {{ currentName() }}</mat-option>
          }
          @for (d of options(); track d.id) {
            <mat-option [value]="d.id">
              {{ d.name }}
              @if (d.tags.length) {
                <span class="tags">{{ d.tags.join(', ') }}</span>
              }
            </mat-option>
          } @empty {
            <mat-option disabled>{{ 'Kein gespeichertes Deck passt' | t }}</mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>
    }
  `,
  styles: `
    :host { display: block; }
    mat-form-field { width: min(100%, 420px); }
    .tags { margin-left: var(--cm-space-2); font-size: var(--cm-text-sm); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class DeckPicker {
  protected readonly i18n = inject(LanguageService);
  protected readonly store = inject(SavedDecksStore);
  protected readonly current = CURRENT_DECK;
  /** Name of the Wants tab's deck, null if none is loaded. */
  readonly currentName = input<string | null>(null);
  readonly value = model<string | null>(null);

  /** Search text while typing; null shows the selected deck. */
  protected readonly typed = signal<string | null>(null);
  protected readonly options = computed(() => sortDecks(filterDecks(this.store.decks(), this.typed() ?? '', []), 'name'));
  /** Also what the autocomplete writes into the input after a pick. */
  protected readonly labelOf = (v: string | null): string => {
    if (v === CURRENT_DECK) return this.currentName() === null ? '' : this.i18n.t('Aktuelles Deck aus Wants-Tab');
    return (v && this.store.get(v)?.name) || '';
  };
  protected readonly selectedLabel = computed(() => this.labelOf(this.value()));

  constructor() {
    void this.store.load();
  }

  protected pick(v: string): void {
    this.value.set(v);
    this.typed.set(null);
  }
}
