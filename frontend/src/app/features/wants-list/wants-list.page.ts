import { Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { CardNameService } from '../../core/cards/card-name.service';
import { missingBySection, ownedCountFor } from '../../core/collection/collection-matching';
import { CollectionStore } from '../../core/collection/collection.store';
import { CurrentDeckService } from '../../core/deck/current-deck.service';
import { StorageService } from '../../core/storage/storage.service';
import { SavedDecksStore } from '../../core/saved-decks/saved-decks.store';
import { DECK_SECTIONS, Deck, DeckSection } from '../../shared/deck/deck.model';
import { toDeck } from '../../shared/deck/saved-deck.mapper';
import { cardmarketWants } from '../../shared/export/cardmarket-wants';
import { Router, RouterLink } from '@angular/router';
import { WantsListsStore } from '../../core/wants/wants-lists.store';
import { MyLists } from './components/my-lists/my-lists';
// type-only: the dialog code is loaded on click (see README „Bundle-Größe“)
import type { CreateWantsDialog, CreateWantsDialogData, CreateWantsDialogResult } from './components/create-wants-dialog/create-wants-dialog';
import { DeckList } from '../common/deck-list/deck-list';
import { DeckUpload } from './components/deck-upload/deck-upload';
import { SaveDeckButton } from './components/save-deck-button/save-deck-button';
import { ExportPanel } from '../../shared/ui/export-panel/export-panel';
import { PageHeaderDirective } from '../../shared/ui/page-header/page-header.directive';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { LanguageService } from '../../core/i18n/language.service';

const ONLY_MISSING_KEY = 'cmWantsOnlyMissing';

@Component({
  selector: 'app-wants-list',
  imports: [TranslatePipe, RouterLink, PageHeaderDirective, MyLists, DeckUpload, DeckList, ExportPanel, SaveDeckButton, MatButtonModule, MatIconModule, MatSlideToggleModule, MatTooltipModule],
  templateUrl: './wants-list.page.html',
  styleUrl: './wants-list.page.css',
})
export class WantsListPage {
  protected readonly i18n = inject(LanguageService);
  private readonly cards = inject(CardNameService);
  private readonly snack = inject(MatSnackBar);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly current = inject(CurrentDeckService);
  private readonly saved = inject(SavedDecksStore);
  private readonly collection = inject(CollectionStore);
  private readonly storage = inject(StorageService);
  private readonly wants = inject(WantsListsStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  /** Shared so the prices tab can price the loaded deck. */
  protected readonly deck = this.current.deck;
  /** ?saved=<id> opens a saved deck (bound by the router). */
  readonly savedId = input<string | undefined>(undefined, { alias: 'saved' });
  /** ?ansicht=listen shows "Meine Listen", anything else the quick (Blitz) view. */
  readonly view = input<string | undefined>(undefined, { alias: 'ansicht' });
  /** ?liste=<id> opens a saved wants list. */
  readonly listId = input<string | undefined>(undefined, { alias: 'liste' });
  protected readonly mode = computed<'blitz' | 'listen'>(() => (this.view() === 'listen' || (!this.view() && this.listId()) ? 'listen' : 'blitz'));
  protected readonly loading = signal(false);
  protected readonly include = signal<Record<DeckSection, boolean>>({ main: true, extra: true, side: false });
  protected readonly merge = signal(true);
  /** Editing happens in the deck editor: the saved deck, or a new one prefilled with this deck. */
  protected readonly editorLink = computed(() => {
    const id = this.current.savedId();
    return id ? { path: ['/decks', id], query: {} } : { path: ['/decks', 'neu'], query: { aus: 'wants' } };
  });
  /** "Nur fehlende Karten"; only takes effect while the collection is not empty. */
  protected readonly onlyMissing = signal(this.storage.read(ONLY_MISSING_KEY) === true);
  protected readonly hasCollection = computed(() => this.collection.available);

  /** Owned/needed per canonical passcode for the row indicator; null while the collection is empty. */
  protected readonly owned = computed(() => {
    const deck = this.deck();
    return deck && this.hasCollection() ? ownedCountFor(deck, this.collection.ownedCounts(), this.cards.canonicalId) : null;
  });
  /** The deck reduced to the copies not owned (Main first, then Extra, then Side). */
  private readonly missingDeck = computed(() => {
    const deck = this.deck();
    return deck && this.hasCollection() ? { ...deck, ...missingBySection(deck, this.collection.ownedCounts(), this.cards.canonicalId) } : null;
  });
  /** "Dir fehlen X von Y Karten", over the sections in the export. */
  protected readonly missingCount = computed(() => {
    const deck = this.deck();
    const missing = this.missingDeck();
    if (!deck || !missing) return null;
    const sections = DECK_SECTIONS.filter((s) => this.include()[s]);
    const n = (d: Deck) => sections.reduce((sum, s) => sum + d[s].length, 0);
    return { missing: n(missing), total: n(deck) };
  });

  protected readonly title = computed(() => this.deck()?.name.replace(/\.ydk$/i, '') ?? '');
  protected readonly exportText = computed(() => {
    const deck = (this.onlyMissing() && this.missingDeck()) || this.deck();
    if (!deck) return '';
    const sections = DECK_SECTIONS.filter((s) => this.include()[s]);
    return cardmarketWants.render({ deck, sections, merge: this.merge(), nameOf: this.cards.nameOf });
  });

  constructor() {
    void this.collection.load();
    effect(() => {
      const id = this.savedId();
      if (id && id !== untracked(this.current.savedId)) untracked(() => void this.openSaved(id));
    });
  }

  private async openSaved(id: string): Promise<void> {
    await this.saved.load();
    const s = this.saved.get(id);
    if (!s) {
      this.setStatus(this.saved.error() ?? this.i18n.t('Dieses gespeicherte Deck gibt es nicht mehr.'), true);
      return;
    }
    const d = toDeck(s);
    await this.load(d);
    this.current.savedFrom.set({ id, deck: d });
  }

  protected async load(d: Deck): Promise<void> {
    const all = [...d.main, ...d.extra, ...d.side];
    if (!all.length) {
      this.setStatus(this.i18n.t('In der Datei wurden keine Karten gefunden. Ist es wirklich eine .ydk?'), true);
      return;
    }
    this.loading.set(true);
    await this.cards.lookup(all, (done, total) => this.setStatus(this.i18n.t('Kartennamen werden geladen… {done} von {total}', { done, total }), false, 0));
    this.loading.set(false);
    const miss = all.filter((id) => !this.cards.nameOf(id)).length;
    this.setStatus(
      miss
        ? this.i18n.t('{n} Karte(n) konnten nicht gefunden werden (rot markiert). Ist der Rechner online?', { n: miss })
        : this.i18n.t('{n} Karten eingelesen.', { n: all.length }),
      miss > 0,
    );
    this.deck.set(d);
    this.focusAfterRender('h1');
  }

  /** "Als Wants-Liste speichern": asks name, only-missing or whole deck, and sections; then opens the new list. */
  protected async saveAsWants(): Promise<void> {
    const deck = this.deck();
    if (!deck) return;
    await this.collection.load();
    const { CreateWantsDialog: dialogType } = await import('./components/create-wants-dialog/create-wants-dialog');
    const ref = this.dialog.open<CreateWantsDialog, CreateWantsDialogData, CreateWantsDialogResult>(dialogType, {
      data: { deck, name: this.title(), include: this.include(), owned: this.collection.ownedCounts(), canonical: this.cards.canonicalId },
      width: '480px',
      maxWidth: '95vw',
    });
    const r = await firstValueFrom(ref.afterClosed());
    if (!r) return;
    try {
      const list = await this.wants.createFromDeck(deck, { ...r, savedDeckId: this.current.savedId() ?? undefined });
      void this.router.navigate(['/deck'], { queryParams: { ansicht: 'listen', liste: list.id } });
      this.setStatus(this.i18n.t('Wants-Liste „{name}“ gespeichert.', { name: list.name }));
    } catch {
      this.setStatus(this.wants.error() ?? this.i18n.t('Speichern hat nicht geklappt. Läuft der Datenserver?'), true);
    }
  }

  protected reset(): void {
    this.deck.set(null);
    this.focusAfterRender('[app-deck-upload] button');
  }

  protected setOnlyMissing(on: boolean): void {
    this.onlyMissing.set(on);
    this.storage.write(ONLY_MISSING_KEY, on);
  }

  /** The focused element disappears when the view switches, so move focus to the new view. */
  private focusAfterRender(selector: string): void {
    afterNextRender(
      // the h1 is rendered in the app toolbar (*appPageHeader), outside this host
      () => (this.host.nativeElement.querySelector<HTMLElement>(selector) ?? document.querySelector<HTMLElement>(selector))?.focus(),
      { injector: this.injector },
    );
  }

  /** duration 0 keeps the message open until the next one replaces it. */
  protected setStatus(text: string, err = false, duration = err ? 8000 : 3000): void {
    this.snack.open(text, err ? 'OK' : undefined, {
      duration: duration || undefined,
      politeness: err ? 'assertive' : 'polite',
      panelClass: err ? 'snack-error' : undefined,
    });
  }
}
