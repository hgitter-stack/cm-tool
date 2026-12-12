import { COMMA, ENTER } from '@angular/cdk/keycodes';
import { Component, computed, inject, signal } from '@angular/core';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatChipInputEvent, MatChipsModule } from '@angular/material/chips';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { normalizeTags } from '../../deck/saved-deck.mapper';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../core/i18n/language.service';

export interface SaveDeckDialogData {
  title: string;
  name: string;
  tags: readonly string[];
  /** Tags already in use, offered as suggestions. */
  allTags: readonly string[];
  /** Set when this deck is already saved: the dialog first asks "overwrite or new". */
  conflictName?: string;
  confirmLabel?: string;
}

export interface SaveDeckDialogResult {
  mode: 'overwrite' | 'new';
  name: string;
  tags: string[];
}

/** Name and tags for a saved deck; asks "overwrite or new" first when the deck already exists. */
@Component({
  selector: 'app-save-deck-dialog',
  imports: [TranslatePipe, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatChipsModule, MatAutocompleteModule, MatIconModule],
  templateUrl: './save-deck-dialog.html',
  styles: `
    h2 { font-family: var(--cm-font-brand); }
    .choice { display: grid; gap: var(--cm-space-3); margin-top: var(--cm-space-4); }
    .choice button { min-height: var(--cm-touch); justify-content: flex-start; }
    mat-form-field { width: 100%; }
  `,
})
export class SaveDeckDialog {
  protected readonly i18n = inject(LanguageService);
  protected readonly data = inject<SaveDeckDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<SaveDeckDialog, SaveDeckDialogResult>>(MatDialogRef);

  protected readonly mode = signal<'choose' | 'overwrite' | 'new'>(this.data.conflictName ? 'choose' : 'new');
  protected readonly name = signal(this.data.name);
  protected readonly tags = signal<string[]>([...this.data.tags]);
  protected readonly tagInput = signal('');
  protected readonly separators = [ENTER, COMMA];
  protected readonly suggestions = computed(() => {
    const q = this.tagInput().trim().toLowerCase();
    const have = this.tags().map((t) => t.toLowerCase());
    return this.data.allTags.filter((t) => !have.includes(t.toLowerCase()) && t.toLowerCase().includes(q));
  });

  protected choose(mode: 'overwrite' | 'new'): void {
    if (mode === 'new') this.name.set(this.i18n.t('{name} (Kopie)', { name: this.data.name }));
    this.mode.set(mode);
  }

  protected addTag(e: MatChipInputEvent): void {
    if (!e.value.trim()) return;
    this.tags.set(normalizeTags([...this.tags(), ...e.value.split(',')])); // pasted "a, b" too
    e.chipInput.clear();
    this.tagInput.set('');
  }

  protected pickTag(e: MatAutocompleteSelectedEvent, input: HTMLInputElement): void {
    this.tags.set(normalizeTags([...this.tags(), e.option.value as string]));
    input.value = '';
    this.tagInput.set('');
  }

  protected removeTag(tag: string): void {
    this.tags.update((list) => list.filter((t) => t !== tag));
  }

  protected submit(): void {
    const mode = this.mode();
    if (!this.name().trim() || mode === 'choose') return;
    this.ref.close({ mode, name: this.name().trim(), tags: this.tags() });
  }
}
