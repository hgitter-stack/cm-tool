import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';
import { CurrentDeckService } from '../../../../core/deck/current-deck.service';
import { SavedDecksStore } from '../../../../core/saved-decks/saved-decks.store';
import { sameCards } from '../../../../shared/deck/saved-deck.mapper';
// type-only: the dialog code is loaded on click (see README „Bundle-Größe“)
import type {
  SaveDeckDialog,
  SaveDeckDialogData,
  SaveDeckDialogResult,
} from '../../../../shared/ui/save-deck-dialog/save-deck-dialog';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../../core/i18n/language.service';

/** "Deck speichern" in the Deck tab header; shows a "Gespeichert" badge while the loaded deck equals its saved copy. */
@Component({
  selector: 'app-save-deck-button',
  imports: [TranslatePipe, MatButtonModule, MatIconModule],
  template: `
    @if (isSaved()) {
      <span class="badge" role="status"><mat-icon>bookmark_added</mat-icon>{{ 'Gespeichert' | t }}</span>
    } @else {
      <button mat-flat-button type="button" (click)="save()"><mat-icon>bookmark_add</mat-icon>{{ 'Deck speichern' | t }}</button>
    }
  `,
  styles: `
    :host { display: contents; }
    .badge {
      display: inline-flex; align-items: center; gap: var(--cm-space-1); min-height: var(--cm-touch);
      padding: 0 var(--cm-space-3); border: 1px solid var(--mat-sys-outline-variant); border-radius: var(--cm-radius-control);
      color: var(--mat-sys-on-surface-variant); font: 600 var(--cm-text-sm) var(--cm-font-body);
    }
    .badge mat-icon { color: var(--mat-sys-primary); }
  `,
})
export class SaveDeckButton {
  protected readonly i18n = inject(LanguageService);
  private readonly current = inject(CurrentDeckService);
  private readonly store = inject(SavedDecksStore);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly isSaved = computed(() => {
    const id = this.current.savedId();
    const saved = id ? this.store.get(id) : undefined;
    const deck = this.current.deck();
    return !!saved && !!deck && sameCards(saved, deck);
  });

  protected async save(): Promise<void> {
    const deck = this.current.deck();
    if (!deck) return;
    await this.store.load();
    const error = this.store.error();
    if (error) {
      this.snack.open(error, 'OK', { duration: 8000, politeness: 'assertive', panelClass: 'snack-error' });
      return;
    }
    const name = deck.name.replace(/\.ydk$/i, '');
    const fromId = this.current.savedId();
    const existing = (fromId ? this.store.get(fromId) : undefined) ?? this.store.findByName(name);
    const { SaveDeckDialog: dialogType } = await import('../../../../shared/ui/save-deck-dialog/save-deck-dialog');
    const ref = this.dialog.open<SaveDeckDialog, SaveDeckDialogData, SaveDeckDialogResult>(dialogType, {
      data: { title: this.i18n.t('Deck speichern'), name: existing?.name ?? name, tags: existing?.tags ?? [], allTags: this.store.allTags(), conflictName: existing?.name },
      width: '480px',
      maxWidth: '95vw',
    });
    const r = await firstValueFrom(ref.afterClosed());
    if (!r) return;
    try {
      const saved =
        r.mode === 'overwrite' && existing
          ? await this.store.overwrite(existing.id, deck, r.name, r.tags)
          : await this.store.saveNew(deck, r.name, r.tags);
      this.current.savedFrom.set({ id: saved.id, deck });
      this.snack.open(this.i18n.t('„{name}“ gespeichert.', { name: saved.name }), undefined, { duration: 3000, politeness: 'polite' });
    } catch {
      this.snack.open(this.i18n.t('Speichern hat nicht geklappt. Ist der Speicher voll?'), 'OK', { duration: 8000, politeness: 'assertive', panelClass: 'snack-error' });
    }
  }
}
