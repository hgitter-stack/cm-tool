import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

export interface ImportDialogData {
  incoming: number;
  current: number;
}
export type ImportChoice = 'merge' | 'replace';

/** Merge or replace; replacing a non-empty collection asks once more. */
@Component({
  selector: 'app-import-dialog',
  imports: [TranslatePipe, MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>{{ 'Sammlung importieren' | t }}</h2>
    <mat-dialog-content>
      @if (!confirming()) {
        <p>{{ 'Die Datei enthält {n} verschiedene Karten.' | t: { n: data.incoming } }}</p>
        <p><strong>{{ 'Zusammenführen' | t }}:</strong> {{ 'Neue Karten kommen dazu, bei doppelten gewinnt die höhere Anzahl.' | t }}</p>
        <p><strong>{{ 'Ersetzen' | t }}:</strong> {{ 'Deine jetzige Sammlung wird durch die Datei ersetzt.' | t }}</p>
      } @else {
        <p>{{ 'Deine jetzige Sammlung mit {n} verschiedenen Karten wird gelöscht. Das lässt sich nicht rückgängig machen.' | t: { n: data.current } }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>{{ 'Abbrechen' | t }}</button>
      @if (!confirming()) {
        <button mat-stroked-button type="button" (click)="replace()">{{ 'Ersetzen' | t }}</button>
        <button mat-flat-button type="button" [mat-dialog-close]="'merge'" cdkFocusInitial>{{ 'Zusammenführen' | t }}</button>
      } @else {
        <button mat-flat-button type="button" [mat-dialog-close]="'replace'">{{ 'Ja, ersetzen' | t }}</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    h2 { font-family: var(--cm-font-brand); }
    p { margin: 0 0 var(--cm-space-2); }
  `,
})
export class ImportDialog {
  protected readonly data = inject<ImportDialogData>(MAT_DIALOG_DATA);
  protected readonly confirming = signal(false);
  private readonly ref = inject<MatDialogRef<ImportDialog, ImportChoice>>(MatDialogRef);

  protected replace(): void {
    if (this.data.current) this.confirming.set(true);
    else this.ref.close('replace');
  }
}
