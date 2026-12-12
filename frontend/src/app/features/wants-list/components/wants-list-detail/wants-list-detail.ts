import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { CardNameService } from '../../../../core/cards/card-name.service';
import { CollectionStore } from '../../../../core/collection/collection.store';
import { WantsListsStore } from '../../../../core/wants/wants-lists.store';
import { classifyCard, kindColorVar } from '../../../../shared/deck/card-type';
import { cardmarketWants } from '../../../../shared/export/cardmarket-wants';
import { ExportPanel } from '../../../../shared/ui/export-panel/export-panel';
import { WantsListItem } from '../../../../shared/wants/wants-list.model';
import { SyncResult, openItems, openOf, progress } from '../../../../shared/wants/wants-list.ops';
import { BackLink } from '../../../common/back-link/back-link';
import { openCardDetail } from '../../../common/card-detail/open-card-detail';
import { CardSearch } from '../../../common/card-search/card-search';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../../core/i18n/language.service';

interface Row {
  item: WantsListItem;
  name: string;
  nameEn?: string;
  thumb?: string;
  color: string;
  /** Copies not yet in the collection (ticked or not). */
  left: number;
  owned: number;
}

/** One saved wants list: tick off, move to the collection, edit by hand, sync with the deck, export the open cards. */
@Component({
  selector: 'app-wants-list-detail',
  imports: [TranslatePipe, RouterLink, BackLink, CardSearch, ExportPanel, MatButtonModule, MatCheckboxModule, MatIconModule, MatMenuModule],
  templateUrl: './wants-list-detail.html',
  styleUrl: './wants-list-detail.css',
})
export class WantsListDetail {
  protected readonly i18n = inject(LanguageService);
  private readonly store = inject(WantsListsStore);
  private readonly cards = inject(CardNameService);
  private readonly collection = inject(CollectionStore);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);

  /** Card details (text and stats) in a dialog. */
  protected detail(id: string): void {
    void openCardDetail(this.dialog, id);
  }

  private readonly router = inject(Router);

  readonly listId = input.required<string>();

  protected readonly list = computed(() => this.store.get(this.listId()));
  protected readonly progress = computed(() => {
    const l = this.list();
    return l ? progress(l) : null;
  });
  /** Copies not yet in the collection. */
  protected readonly remaining = computed(() => {
    const p = this.progress();
    return p ? p.total - p.done : 0;
  });
  protected readonly editingName = signal(false);
  protected readonly confirmAll = signal(false);
  protected readonly sync = signal<SyncResult | null>(null);
  protected readonly busy = signal(false);

  /** Open cards first (in list order), cards already in the collection at the end. */
  protected readonly rows = computed<{ open: Row[]; done: Row[] }>(() => {
    const l = this.list();
    const out = { open: [] as Row[], done: [] as Row[] };
    if (!l) return out;
    for (const item of l.items) {
      const info = this.cards.infoOf(item.cardId);
      const row: Row = {
        item,
        name: info?.nameDe ?? info?.name ?? this.i18n.t('Karte {id}', { id: item.cardId }),
        nameEn: info?.nameDe ? info.name : undefined,
        thumb: info?.imageUrlSmall,
        color: kindColorVar(classifyCard(info?.frameType).kind) ?? 'transparent',
        left: item.qty - item.done,
        owned: this.collection.ownedCount(item.cardId),
      };
      (row.left > 0 ? out.open : out.done).push(row);
    }
    return out;
  });

  /** Cardmarket list of copies still to buy (not ticked, not done). */
  protected readonly exportText = computed(() => {
    const l = this.list();
    if (!l) return '';
    const main = openItems(l).flatMap((i) => Array<string>(openOf(i)).fill(i.cardId));
    return cardmarketWants.render({ deck: { name: l.name, main, extra: [], side: [] }, sections: ['main'], merge: true, nameOf: this.cards.nameOf });
  });
  protected readonly include = signal({ main: true, extra: false, side: false });
  protected readonly merge = signal(true);

  constructor() {
    void this.collection.load();
    // names and pictures for the list's cards
    effect(() => {
      const ids = this.list()?.items.map((i) => i.cardId) ?? [];
      if (ids.length) untracked(() => void this.cards.lookup(ids));
    });
    // a different list closes open confirmations
    effect(() => {
      this.listId();
      untracked(() => {
        this.sync.set(null);
        this.confirmAll.set(false);
        this.editingName.set(false);
      });
    });
  }

  protected async rename(value: string): Promise<void> {
    this.editingName.set(false);
    await this.guard(() => this.store.rename(this.listId(), value));
  }

  protected toggle(r: Row, on: boolean): Promise<unknown> {
    return this.guard(() => this.store.setChecked(this.listId(), r.item.cardId, on ? r.left : 0));
  }

  protected step(r: Row, delta: number): Promise<unknown> {
    return this.guard(() => this.store.setChecked(this.listId(), r.item.cardId, r.item.checked + delta));
  }

  protected qty(r: Row, delta: number): Promise<unknown> {
    return this.guard(() => this.store.setQty(this.listId(), r.item.cardId, r.item.qty + delta));
  }

  protected remove(r: Row): Promise<unknown> {
    return this.guard(() => this.store.removeCard(this.listId(), r.item.cardId));
  }

  protected add(cardId: string): Promise<unknown> {
    return this.guard(() => this.store.addCard(this.listId(), cardId));
  }

  protected async reopen(r: Row): Promise<void> {
    await this.guard(() => this.store.reopen(this.listId(), r.item.cardId));
    this.info(this.i18n.t('{name} ist wieder offen und wurde aus der Sammlung genommen.', { name: r.name }));
  }

  protected async moveChecked(): Promise<void> {
    const n = await this.guard(() => this.store.moveToCollection(this.listId(), 'checked'));
    if (n) this.info(this.i18n.t(n === 1 ? '1 Karte zur Sammlung hinzugefügt.' : '{n} Karten zur Sammlung hinzugefügt.', { n }));
  }

  protected async moveAll(): Promise<void> {
    this.confirmAll.set(false);
    const n = await this.guard(() => this.store.moveToCollection(this.listId(), 'all'));
    if (n) this.info(this.i18n.t(n === 1 ? '1 Karte zur Sammlung hinzugefügt. Die Liste ist erledigt.' : '{n} Karten zur Sammlung hinzugefügt. Die Liste ist erledigt.', { n }));
  }

  protected async previewSync(): Promise<void> {
    const r = await this.guard(() => this.store.previewSync(this.listId()));
    if (!r) return;
    if (!r.added.length && !r.unneeded.length) {
      this.info(this.i18n.t('Die Liste passt schon zum Deck.'));
      return;
    }
    this.sync.set(r);
  }

  protected async applySync(removeUnneeded: boolean): Promise<void> {
    this.sync.set(null);
    await this.guard(() => this.store.sync(this.listId(), removeUnneeded));
    this.info(this.i18n.t('Liste mit dem Deck abgeglichen.'));
  }

  protected count(xs: { qty: number }[]): number {
    return xs.reduce((n, x) => n + x.qty, 0);
  }

  protected async duplicate(): Promise<void> {
    const c = await this.guard(() => this.store.duplicate(this.listId()));
    if (c) void this.router.navigate(['/deck'], { queryParams: { ansicht: 'listen', liste: c.id } });
  }

  protected async delete(): Promise<void> {
    const old = await this.guard(() => this.store.remove(this.listId()));
    if (!old) return;
    void this.router.navigate(['/deck'], { queryParams: { ansicht: 'listen' } });
    const ref = this.snack.open(this.i18n.t('„{name}“ gelöscht.', { name: old.name }), this.i18n.t('Rückgängig'), { duration: 6000, politeness: 'polite' });
    ref.onAction().subscribe(() => void this.store.restore(old));
  }

  /** Runs a change; a failed write shows a message instead of breaking the view. */
  private async guard<T>(fn: () => Promise<T>): Promise<T | undefined> {
    this.busy.set(true);
    try {
      return await fn();
    } catch {
      this.snack.open(this.i18n.t('Speichern hat nicht geklappt. Läuft der Datenserver?'), 'OK', { duration: 8000, politeness: 'assertive', panelClass: 'snack-error' });
      return undefined;
    } finally {
      this.busy.set(false);
    }
  }

  private info(text: string): void {
    this.snack.open(text, undefined, { duration: 3000, politeness: 'polite' });
  }
}
