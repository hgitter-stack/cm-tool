import { Component, computed, effect, inject, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CardNameService } from '../../core/cards/card-name.service';
import { SavedDecksStore } from '../../core/saved-decks/saved-decks.store';
import { parseYdk } from '../../shared/deck/deck-parser';
import { SavedDeckSort, relativeDate } from '../../shared/deck/saved-deck-filter';
import { toSavedDeck } from '../../shared/deck/saved-deck.mapper';
import { SavedDeck } from '../../shared/deck/saved-deck.model';
import { copyYdke, downloadAllBackup, downloadDeckBackup, downloadYdk } from './deck-export';
// type-only: dialog and backup code are loaded on demand (see README „Bundle-Größe“)
import type {
  SaveDeckDialog,
  SaveDeckDialogData,
  SaveDeckDialogResult,
} from '../../shared/ui/save-deck-dialog/save-deck-dialog';
import { PageHeaderDirective } from '../../shared/ui/page-header/page-header.directive';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { LanguageService } from '../../core/i18n/language.service';
const backupCode = () => import('../../shared/deck/deck-backup');

/** Route /decks: list of saved decks with search, tag filter, sort, row menu, export and import. */
@Component({
  selector: 'app-saved-decks',
  imports: [TranslatePipe, 
    RouterLink,
    PageHeaderDirective,
    MatButtonModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatSelectModule,
  ],
  templateUrl: './saved-decks.page.html',
  styleUrl: './saved-decks.page.css',
})
export class SavedDecksPage {
  protected readonly i18n = inject(LanguageService);
  protected readonly store = inject(SavedDecksStore);
  private readonly cards = inject(CardNameService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);

  protected readonly sorts: { value: SavedDeckSort; label: string }[] = [
    { value: 'updated', label: 'Zuletzt geändert' },
    { value: 'name', label: 'Name' },
    { value: 'created', label: 'Erstellt' },
  ];
  protected readonly rows = computed(() =>
    this.store.filtered().map((d) => ({
      deck: d,
      thumb: d.coverCardId ? this.cards.infoOf(d.coverCardId)?.imageUrlSmall : undefined,
      changed: relativeDate(d.updatedAt, Date.now(), this.i18n.formatLang()),
    })),
  );
  protected readonly filtering = computed(() => !!this.store.query().trim() || this.store.selectedTags().length > 0);

  constructor() {
    void this.store.load();
    // cover images: the card cache already has most of them; lookup only fetches what is missing
    effect(() => {
      const ids = this.store.decks().flatMap((d) => (d.coverCardId ? [d.coverCardId] : []));
      if (ids.length) untracked(() => void this.cards.lookup(ids));
    });
  }

  protected toggleTag(tag: string): void {
    this.store.selectedTags.update((t) => (t.includes(tag) ? t.filter((x) => x !== tag) : [...t, tag]));
  }

  protected resetFilter(): void {
    this.store.query.set('');
    this.store.selectedTags.set([]);
  }

  protected open(d: SavedDeck): void {
    void this.router.navigate(['/deck'], { queryParams: { saved: d.id } });
  }

  protected async edit(d: SavedDeck, title: string): Promise<void> {
    const { SaveDeckDialog: dialogType } = await import('../../shared/ui/save-deck-dialog/save-deck-dialog');
    const ref = this.dialog.open<SaveDeckDialog, SaveDeckDialogData, SaveDeckDialogResult>(dialogType, {
      data: { title: this.i18n.t(title), name: d.name, tags: d.tags, allTags: this.store.allTags(), confirmLabel: this.i18n.t('Übernehmen') },
      width: '480px',
      maxWidth: '95vw',
    });
    const r = await firstValueFrom(ref.afterClosed());
    if (!r) return;
    await this.run(async () => {
      if (r.name !== d.name) await this.store.rename(d.id, r.name);
      if (r.tags.join('\n') !== d.tags.join('\n')) await this.store.setTags(d.id, r.tags);
    });
  }

  protected duplicate(d: SavedDeck): Promise<void> {
    return this.run(async () => {
      const c = await this.store.duplicate(d.id);
      this.info(this.i18n.t('„{name}“ angelegt.', { name: c.name }));
    });
  }

  protected remove(d: SavedDeck): Promise<void> {
    return this.run(async () => {
      const gone = await this.store.remove(d.id);
      const ref = this.snack.open(this.i18n.t('„{name}“ gelöscht.', { name: gone.name }), this.i18n.t('Rückgängig'), { duration: 6000, politeness: 'polite' });
      ref.onAction().subscribe(() => void this.run(() => this.store.restore(gone)));
    });
  }

  protected downloadYdk(d: SavedDeck): Promise<void> {
    return downloadYdk(d);
  }

  protected downloadJson(d: SavedDeck): Promise<void> {
    return downloadDeckBackup(d);
  }

  protected async copyYdke(d: SavedDeck): Promise<void> {
    try {
      await copyYdke(d);
      this.info(this.i18n.t('ydke-Link kopiert.'));
    } catch {
      this.error(this.i18n.t('Kopieren hat nicht geklappt. Der Browser erlaubt keinen Zugriff auf die Zwischenablage.'));
    }
  }

  protected async exportAll(): Promise<void> {
    await downloadAllBackup(this.store.decks());
  }

  protected async importFiles(input: HTMLInputElement): Promise<void> {
    const files = [...(input.files ?? [])];
    input.value = ''; // same file can be picked again
    if (!files.length) return;
    const { mergeDecks, parseBackup } = await backupCode();
    let broken = 0;
    const incoming: SavedDeck[] = [];
    const now = new Date().toISOString();
    for (const f of files) {
      const text = await f.text().catch(() => '');
      if (/\.ydk$/i.test(f.name)) {
        const name = f.name.replace(/\.ydk$/i, '');
        const deck = parseYdk(text, name);
        if (deck.main.length + deck.extra.length + deck.side.length) incoming.push(toSavedDeck(deck, { id: crypto.randomUUID(), name, tags: [], createdAt: now }));
        else broken++;
      } else {
        const backup = parseBackup(text);
        if (backup) {
          incoming.push(...backup.decks);
          broken += backup.invalid;
        } else broken++;
      }
    }
    await this.store.load();
    const m = mergeDecks(this.store.decks(), incoming);
    await this.run(async () => {
      for (const d of m.save) await this.store.restore(d);
      this.info(this.i18n.t('{a} importiert, {b} aktualisiert, {c} übersprungen', { a: m.imported, b: m.updated, c: m.skipped + broken }));
    });
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    try {
      await action();
    } catch {
      this.error(this.store.error() ?? this.i18n.t('Das hat nicht geklappt. Der Speicher im Browser ist nicht erreichbar.'));
    }
  }

  private info(text: string): void {
    this.snack.open(text, undefined, { duration: 3000, politeness: 'polite' });
  }

  private error(text: string): void {
    this.snack.open(text, 'OK', { duration: 8000, politeness: 'assertive', panelClass: 'snack-error' });
  }
}
