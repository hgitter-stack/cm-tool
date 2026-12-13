import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CurrentDeckService } from '../../../core/deck/current-deck.service';
import { SavedDecksStore } from '../../../core/saved-decks/saved-decks.store';
import { validateDeck } from '../../../shared/deck/deck-edit';
import { Deck } from '../../../shared/deck/deck.model';
import { sameCards, toDeck, toSavedDeck } from '../../../shared/deck/saved-deck.mapper';
// type-only: the dialog is loaded on demand (see README „Bundle-Größe“)
import type { SaveDeckDialog, SaveDeckDialogData, SaveDeckDialogResult } from '../../../shared/ui/save-deck-dialog/save-deck-dialog';
import { BackLink } from '../../common/back-link/back-link';
import { DeckEditBar } from '../../common/deck-edit-bar/deck-edit-bar';
import { DeckEdit, DeckList } from '../../common/deck-list/deck-list';
import { copyYdke, downloadDeckBackup, downloadYdk } from '../deck-export';
import { PageHeaderDirective } from '../../../shared/ui/page-header/page-header.directive';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../core/i18n/language.service';

const EMPTY: Deck = { name: 'Neues Deck', main: [], extra: [], side: [] };
const ALL = { main: true, extra: true, side: true };

/** Routes /decks/neu and /decks/<id>: build or change a deck, then save it to "Gespeicherte Decks". */
@Component({
  selector: 'app-deck-editor',
  imports: [TranslatePipe, RouterLink, PageHeaderDirective, BackLink, MatButtonModule, MatCardModule, MatDividerModule, MatIconModule, MatMenuModule, DeckEditBar, DeckList],
  templateUrl: './deck-editor.page.html',
  styleUrl: './deck-editor.page.css',
  host: { '(window:beforeunload)': 'warnOnUnload($event)' },
})
export class DeckEditorPage {
  protected readonly i18n = inject(LanguageService);
  private readonly store = inject(SavedDecksStore);
  private readonly cards = inject(CardNameService);
  private readonly current = inject(CurrentDeckService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);

  /** Route param of /decks/<id>; undefined on /decks/neu. */
  readonly id = input<string | undefined>(undefined);
  /** ?aus=wants prefills a new deck with the deck loaded in the Wants tab. */
  readonly aus = input<string | undefined>(undefined);

  protected readonly include = ALL;
  protected readonly ready = signal(false);
  protected readonly notFound = signal(false);
  protected readonly deck = signal<Deck>(EMPTY);
  protected readonly tags = signal<string[]>([]);
  /** Last saved state; the deck is dirty while it differs. */
  private readonly base = signal<{ deck: Deck; tags: string[] }>({ deck: EMPTY, tags: [] });

  protected readonly warnings = computed(() => validateDeck(this.deck(), this.cards.nameOf, (de, p) => this.i18n.t(de, p), (id) => this.cards.infoOf(id)?.banTcg));
  protected readonly dirty = computed(() => {
    const { deck, tags } = this.base();
    return !sameCards(deck, this.deck()) || deck.name !== this.deck().name || tags.join('\n') !== this.tags().join('\n');
  });

  constructor() {
    // the editor routes have no route title (that would add them to the navigation)
    const title = inject(Title);
    effect(() => {
      const t = (de: string) => this.i18n.t(de);
      if (this.notFound()) title.setTitle(`${t('Deck nicht gefunden')} · ${t('Gespeicherte Decks')}`);
      else if (this.ready()) title.setTitle(`${this.id() ? this.deck().name : t('Neues Deck')} · ${t('Gespeicherte Decks')}`);
    });
    effect(() => {
      const id = this.id();
      const aus = this.aus();
      untracked(() => void this.init(id, aus));
    });
  }

  private async init(id: string | undefined, aus: string | undefined): Promise<void> {
    await this.store.load();
    let deck: Deck = { ...EMPTY, name: this.i18n.t(EMPTY.name) };
    let tags: string[] = [];
    if (id) {
      const saved = this.store.get(id);
      if (!saved) {
        this.notFound.set(true);
        return;
      }
      deck = toDeck(saved);
      tags = saved.tags;
      this.base.set({ deck, tags });
    } else {
      const wants = aus === 'wants' ? this.current.deck() : null;
      if (wants) deck = { ...wants, name: wants.name.replace(/\.ydk$/i, '') };
      this.base.set({ deck: EMPTY, tags: [] }); // a prefilled new deck counts as unsaved
    }
    this.deck.set(deck);
    this.tags.set(tags);
    this.ready.set(true);
    const ids = [...deck.main, ...deck.extra, ...deck.side];
    void this.cards.lookup(ids).then(() => this.cards.ensureRegionInfo(ids));
  }

  protected applyEdit(e: DeckEdit | Deck): void {
    const before = this.deck();
    const next = 'deck' in e ? e.deck : e;
    this.deck.set(next);
    if ('removed' in e && e.removed) {
      this.snack
        .open(this.i18n.t('{n} entfernt.', { n: e.removed }), this.i18n.t('Rückgängig'), { duration: 6000, politeness: 'polite' })
        .onAction()
        .subscribe(() => this.deck.set(before));
    }
  }

  /** Name and tags; for a new deck this is also the save step. */
  private async askNameAndTags(title: string, confirmLabel: string, conflictName?: string): Promise<SaveDeckDialogResult | undefined> {
    await this.store.load();
    const { SaveDeckDialog: dialogType } = await import('../../../shared/ui/save-deck-dialog/save-deck-dialog');
    const ref = this.dialog.open<SaveDeckDialog, SaveDeckDialogData, SaveDeckDialogResult>(dialogType, {
      data: { title: this.i18n.t(title), name: this.deck().name, tags: this.tags(), allTags: this.store.allTags(), confirmLabel: this.i18n.t(confirmLabel), conflictName },
      width: '480px',
      maxWidth: '95vw',
    });
    return firstValueFrom(ref.afterClosed());
  }

  protected async editMeta(): Promise<void> {
    const r = await this.askNameAndTags('Name und Tags', 'Übernehmen');
    if (!r) return;
    this.deck.update((d) => ({ ...d, name: r.name }));
    this.tags.set(r.tags);
  }

  protected async save(): Promise<void> {
    const id = this.id();
    try {
      if (id) {
        const saved = await this.store.overwrite(id, this.deck(), this.deck().name, this.tags());
        this.afterSave(saved.id);
        return;
      }
      const r = await this.askNameAndTags('Deck speichern', 'Speichern', this.store.findByName(this.deck().name)?.name);
      if (!r) return;
      const existing = r.mode === 'overwrite' ? this.store.findByName(this.deck().name) : undefined;
      const deck = { ...this.deck(), name: r.name };
      const saved = existing
        ? await this.store.overwrite(existing.id, deck, r.name, r.tags)
        : await this.store.saveNew(deck, r.name, r.tags);
      this.deck.set(deck);
      this.tags.set(r.tags);
      this.afterSave(saved.id);
      void this.router.navigate(['/decks', saved.id], { replaceUrl: true });
    } catch {
      this.error(this.store.error() ?? this.i18n.t('Speichern hat nicht geklappt. Ist der Speicher voll?'));
    }
  }

  private afterSave(id: string): void {
    this.base.set({ deck: this.deck(), tags: this.tags() });
    // keep the Wants tab in step if it shows this saved deck
    if (this.current.savedId() === id) this.current.edit(this.deck());
    this.snack.open(this.i18n.t('„{name}“ gespeichert.', { name: this.deck().name }), undefined, { duration: 3000, politeness: 'polite' });
  }

  protected openInWants(): void {
    const deck = this.deck();
    this.current.deck.set(deck);
    const id = this.id();
    this.current.savedFrom.set(id && !this.dirty() ? { id, deck } : null);
    void this.router.navigate(['/deck']);
  }

  protected downloadYdk(): Promise<void> {
    return downloadYdk(this.deck());
  }

  protected async copyYdke(): Promise<void> {
    try {
      await copyYdke(this.deck());
      this.snack.open(this.i18n.t('ydke-Link kopiert.'), undefined, { duration: 3000, politeness: 'polite' });
    } catch {
      this.error(this.i18n.t('Kopieren hat nicht geklappt. Der Browser erlaubt keinen Zugriff auf die Zwischenablage.'));
    }
  }

  protected downloadJson(): Promise<void> {
    const now = new Date().toISOString();
    const saved = this.id() ? this.store.get(this.id()!) : undefined;
    return downloadDeckBackup(
      toSavedDeck(this.deck(), { id: saved?.id ?? crypto.randomUUID(), name: this.deck().name, tags: this.tags(), createdAt: saved?.createdAt ?? now, updatedAt: now }),
    );
  }

  /** canDeactivate: ask before leaving with unsaved changes. */
  canLeave(): boolean {
    return !this.dirty() || confirm(this.i18n.t('Du hast ungespeicherte Änderungen. Seite trotzdem verlassen?'));
  }

  protected warnOnUnload(e: BeforeUnloadEvent): void {
    if (this.dirty()) e.preventDefault();
  }

  private error(text: string): void {
    this.snack.open(text, 'OK', { duration: 8000, politeness: 'assertive', panelClass: 'snack-error' });
  }
}
