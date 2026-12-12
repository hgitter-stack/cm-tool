import { Component, output, signal, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Deck } from '../../../../shared/deck/deck.model';
import { parseDeckText, parseYdk } from '../../../../shared/deck/deck-parser';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../../core/i18n/language.service';

/** Drop zone, file picker and paste field. Emits the parsed deck. */
@Component({
  selector: 'div[app-deck-upload]',
  imports: [TranslatePipe, MatButtonModule, MatIconModule],
  templateUrl: './deck-upload.html',
  styleUrl: './deck-upload.css',
  host: {
    '[class.over]': 'over()',
    '(dragenter)': 'dragOver($event)',
    '(dragover)': 'dragOver($event)',
    '(dragleave)': 'dragEnd($event)',
    '(drop)': 'dropped($event)',
  },
})
export class DeckUpload {
  protected readonly i18n = inject(LanguageService);
  readonly loaded = output<Deck>();
  readonly failed = output<string>();
  protected readonly over = signal(false);

  protected dragOver(e: DragEvent): void {
    e.preventDefault();
    this.over.set(true);
  }

  protected dragEnd(e: DragEvent): void {
    e.preventDefault();
    this.over.set(false);
  }

  protected dropped(e: DragEvent): void {
    this.dragEnd(e);
    const f = e.dataTransfer?.files[0];
    if (f) void this.readFile(f);
  }

  protected picked(input: HTMLInputElement): void {
    const f = input.files?.[0];
    if (f) void this.readFile(f);
  }

  protected pasted(text: string): void {
    if (!text.trim()) return;
    try {
      this.loaded.emit(parseDeckText(text));
    } catch {
      this.failed.emit(this.i18n.t('Konnte den Text nicht lesen.'));
    }
  }

  private async readFile(f: File): Promise<void> {
    this.loaded.emit(parseYdk(await f.text(), f.name));
  }
}
