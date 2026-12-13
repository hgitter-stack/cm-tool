import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CardNameService } from '../../core/cards/card-name.service';
import { collectionBackupFileName, createCollectionBackup, mergeCollections, parseCollectionBackup } from '../../core/collection/collection-backup';
import { CollectionStore } from '../../core/collection/collection.store';
import { StorageService } from '../../core/storage/storage.service';
import { classifyCard, kindColorVar } from '../../shared/deck/card-type';
import { CollectionSort, CollectionView, filterRows } from './collection-filter';
import { firstValueFrom } from 'rxjs';
import { CardSearch } from '../common/card-search/card-search';
import { CardFilter, matchesFilter } from '../../shared/cards/card-filter';
import { CardFlags } from '../../shared/ui/card-flags/card-flags';
import { ImportChoice, ImportDialog, ImportDialogData } from './components/import-dialog/import-dialog';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { openCardDetail } from '../common/card-detail/open-card-detail';
import { PageHeaderDirective } from '../../shared/ui/page-header/page-header.directive';
import { LanguageService } from '../../core/i18n/language.service';
import { previewPosition } from '../../shared/ui/card-preview/preview-position';

const VIEW_KEY = 'cmCollectionView';
const NO_COLOR = 'var(--mat-sys-outline)';

/** Route /sammlung: the cards I own, with search to add, filters, list or grid, and backup. */
@Component({
  selector: 'app-collection',
  imports: [
    TranslatePipe,
    PageHeaderDirective,
    CardSearch,
    CardFlags,
    NgTemplateOutlet,
    MatButtonModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatSelectModule,
  ],
  templateUrl: './collection.page.html',
  styleUrl: './collection.page.css',
})
export class CollectionPage {
  protected readonly i18n = inject(LanguageService);
  protected readonly store = inject(CollectionStore);
  private readonly cards = inject(CardNameService);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly storage = inject(StorageService);
  private readonly search = viewChild(CardSearch);

  /** Card details (text and stats) in a dialog. */
  protected detail(id: string): void {
    void openCardDetail(this.dialog, id);
  }

  protected readonly view = signal<CollectionView>(this.storage.read(VIEW_KEY) === 'grid' ? 'grid' : 'list');
  protected readonly sort = signal<CollectionSort>('name');
  /** Checked: name and extended filter of the search field filter the collection; unchecked: they search cards to add. */
  protected readonly local = signal(false);
  protected readonly criteria = signal<{ query: string; filter: CardFilter | undefined }>({ query: '', filter: undefined });
  protected readonly preview = signal<{ url: string; top: number; left: number } | null>(null);

  protected readonly sorts: { value: CollectionSort; label: string }[] = [
    { value: 'name', label: 'Name' },
    { value: 'count', label: 'Anzahl' },
    { value: 'added', label: 'Zuletzt hinzugefügt' },
  ];

  private readonly allRows = computed(() =>
    [...this.store.entries().values()].map((e) => {
      const info = this.cards.infoOf(e.cardId);
      const kind = classifyCard(info?.frameType).kind;
      return {
        id: e.cardId,
        count: e.count,
        addedAt: e.addedAt,
        name: info?.name,
        nameDe: info?.nameDe,
        type: info?.type ?? '',
        kind,
        color: kindColorVar(kind) ?? NO_COLOR,
        thumb: info?.imageUrlSmall,
        image: info?.imageUrl,
        info,
      };
    }),
  );
  private readonly active = computed(() => (this.local() ? this.criteria() : { query: '', filter: undefined }));
  protected readonly rows = computed(() => {
    const { query, filter } = this.active();
    const rows = filter ? this.allRows().filter((r) => matchesFilter(r.info, filter)) : this.allRows();
    return filterRows(rows, query, [], this.sort());
  });
  protected readonly filtering = computed(() => !!this.active().query || !!this.active().filter);

  constructor() {
    void this.store.load().then(() => {
      if (this.store.loaded() && this.store.isEmpty()) setTimeout(() => this.search()?.focus());
    });
    // names and images: the cache has the searched cards already; lookup only fetches what is missing
    effect(() => {
      const ids = [...this.store.entries().keys()];
      // second step: cards cached before link arrows and OCG info were stored (filter and badges need them)
      if (ids.length) untracked(() => void this.cards.lookup(ids).then(() => this.cards.ensureRegionInfo(ids)));
    });
  }

  protected setView(v: CollectionView): void {
    this.view.set(v);
    this.storage.write(VIEW_KEY, v);
  }

  protected resetFilter(): void {
    this.search()?.reset();
  }

  protected nameOf(id: string): string {
    return this.cards.nameOf(id) ?? this.i18n.t('Karte {id}', { id });
  }

  protected add(id: string): Promise<void> {
    return this.run(async () => {
      const before = this.store.ownedCount(id);
      const now = await this.store.add(id);
      this.undoable(this.i18n.t('{name}: jetzt {n}×', { name: this.nameOf(id), n: now }), () => this.store.setCount(id, before));
    });
  }

  protected step(id: string, delta: number): Promise<void> {
    return this.run(async () => {
      const before = this.store.ownedCount(id);
      if (before + delta <= 0) return this.remove(id);
      await this.store.setCount(id, before + delta);
    });
  }

  protected remove(id: string): Promise<void> {
    return this.run(async () => {
      const gone = await this.store.remove(id);
      if (gone) this.undoable(this.i18n.t('{name} entfernt.', { name: this.nameOf(id) }), () => this.store.restore(gone));
    });
  }

  protected exportBackup(): void {
    download(JSON.stringify(createCollectionBackup(this.store.entries().values()), null, 2), collectionBackupFileName(), 'application/json');
  }

  protected async importBackup(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = ''; // same file can be picked again
    if (!file) return;
    const backup = parseCollectionBackup(await file.text().catch(() => ''));
    if (!backup) return this.error(this.i18n.t('Das ist keine Sicherung einer Sammlung aus cm-tool.'));
    await this.store.load();
    const current = [...this.store.entries().values()];
    const choice = await firstValueFrom(
      this.dialog
        .open<ImportDialog, ImportDialogData, ImportChoice>(ImportDialog, { data: { incoming: backup.entries.length, current: current.length }, width: '480px', maxWidth: '95vw' })
        .afterClosed(),
    );
    if (!choice) return;
    await this.run(async () => {
      await this.store.replaceAll(choice === 'merge' ? mergeCollections(current, backup.entries) : backup.entries);
      const skipped = backup.invalid ? this.i18n.t(', {n} fehlerhafte Einträge übersprungen', { n: backup.invalid }) : '';
      const n = backup.entries.length;
      this.info(this.i18n.t(choice === 'merge' ? '{n} Karten zusammengeführt{skipped}.' : '{n} Karten übernommen{skipped}.', { n, skipped }));
    });
  }

  /** Places the big image right of the hovered thumbnail, kept inside the viewport (never over the side navigation). Mouse only. */
  protected showPreview(url: string | undefined, row: EventTarget | null): void {
    if (!url || !(row instanceof HTMLElement)) return;
    const r = row.getBoundingClientRect();
    const { top, left } = previewPosition(r);
    this.preview.set({ url, top, left });
  }

  protected hidePreview(): void {
    this.preview.set(null);
  }

  protected undoable(text: string, undo: () => Promise<unknown>): void {
    const ref = this.snack.open(text, this.i18n.t('Rückgängig'), { duration: 5000, politeness: 'polite' });
    ref.onAction().subscribe(() => void this.run(undo));
  }

  protected async run(action: () => Promise<unknown>): Promise<void> {
    try {
      await action();
    } catch {
      this.error(this.store.error() ?? this.i18n.t('Das hat nicht geklappt. Der Speicher im Browser ist nicht erreichbar.'));
    }
  }

  protected info(text: string): void {
    this.snack.open(text, undefined, { duration: 3000, politeness: 'polite' });
  }

  protected error(text: string): void {
    this.snack.open(text, 'OK', { duration: 8000, politeness: 'assertive', panelClass: 'snack-error' });
  }
}

function download(text: string, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
