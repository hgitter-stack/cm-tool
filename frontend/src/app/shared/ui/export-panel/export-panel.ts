import { Component, input, model, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { DeckSection } from '../../deck/deck.model';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

/** The finished list with export options, copy button and Cardmarket instructions. */
@Component({
  selector: 'aside[app-export-panel]',
  imports: [TranslatePipe, MatCardModule, MatButtonModule, MatCheckboxModule, MatIconModule],
  templateUrl: './export-panel.html',
  styleUrl: './export-panel.css',
})
export class ExportPanel {
  readonly text = input.required<string>();
  readonly include = model.required<Record<DeckSection, boolean>>();
  readonly merge = model.required<boolean>();
  /** false hides Main/Extra/Side and "Doppelte zusammenfassen" (e.g. a saved wants list, which has no sections). */
  readonly showOptions = input(true);
  protected readonly copied = signal('');
  protected readonly options: { key: DeckSection; label: string }[] = [
    { key: 'main', label: 'Main' },
    { key: 'extra', label: 'Extra' },
    { key: 'side', label: 'Side' },
  ];

  protected setInclude(s: DeckSection, on: boolean): void {
    this.include.update((v) => ({ ...v, [s]: on }));
  }

  protected async copy(area: HTMLTextAreaElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.text());
    } catch {
      // clipboard API blocked (e.g. no permission): fall back to selection copy
      area.select();
      document.execCommand('copy');
    }
    this.copied.set('Kopiert ✓'); // translated in the template
    setTimeout(() => this.copied.set(''), 2500);
  }
}
