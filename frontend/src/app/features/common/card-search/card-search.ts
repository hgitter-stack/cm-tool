import { Component, ElementRef, afterRenderEffect, computed, effect, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { CdkConnectedOverlay, ConnectedPosition } from '@angular/cdk/overlay';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { catchError, debounceTime, distinctUntilChanged, from, map, of, startWith, switchMap } from 'rxjs';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CardFilter, EMPTY_FILTER, activeFilterCount, isFilterActive } from '../../../shared/cards/card-filter';
import { CardFlags } from '../../../shared/ui/card-flags/card-flags';
import { CardFilterPanel } from './card-filter-panel';
import { FilterChips } from './filter-chips';
import type { CardInfo } from '../../../shared/deck/deck.model';
import { classifyCard, kindColorVar } from '../../../shared/deck/card-type';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../core/i18n/language.service';

const MIN_CHARS = 3;
/** With a filter, up to this many hits are fetched, sorted and shown PAGE at a time. */
const FILTER_MAX = 300;
const PAGE = 30;
type SearchState = { status: 'idle' | 'loading' | 'done' | 'error'; ids: string[] };
/** Beside the hit, right first; centred on it. */
const PREVIEW_POSITIONS: ConnectedPosition[] = [
  { originX: 'end', originY: 'center', overlayX: 'start', overlayY: 'center' },
  { originX: 'start', originY: 'center', overlayX: 'end', overlayY: 'center' },
];
type SortKey = 'relevance' | 'name' | 'atk' | 'def' | 'level' | 'new';
const SORTS: { value: SortKey; label: string }[] = [
  { value: 'relevance', label: 'Treffer' }, { value: 'name', label: 'Name' }, { value: 'atk', label: 'ATK' },
  { value: 'def', label: 'DEF' }, { value: 'level', label: 'Stufe' }, { value: 'new', label: 'Neueste' },
];

/**
 * Name search. `menu` (default): autocomplete; Enter or click picks a card, the field clears and keeps focus for the next one.
 * `list`: hits stay visible below the field; Enter picks the first hit, each click adds one more and the query stays.
 * `filterable` (list mode): the plus opens the extended filter; with a filter the name may be empty. Filters are not stored.
 * `local`: no API search; name and filter only go out through `criteria`, for the page to filter its own cards.
 */
@Component({
  selector: 'app-card-search',
  imports: [TranslatePipe, CdkConnectedOverlay, CardFlags, CardFilterPanel, FilterChips, MatAutocompleteModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <mat-form-field class="field" subscriptSizing="dynamic">
      @if (filterable()) {
        <button matIconPrefix type="button" class="filter-btn" [class.on]="filterOpen()" [attr.aria-expanded]="filterOpen()" [attr.aria-label]="'Erweiterter Filter' | t" [attr.title]="'Erweiterter Filter' | t" (click)="filterOpen.set(!filterOpen())">
          <mat-icon>{{ filterOpen() ? 'close' : 'add' }}</mat-icon>
          @if (filterCount()) {
            <span class="count" aria-hidden="true">{{ filterCount() }}</span>
          }
        </button>
      } @else {
        <mat-icon matPrefix>add</mat-icon>
      }
      <mat-label>{{ (local() ? 'In der Sammlung filtern' : 'Karte hinzufügen') | t }}</mat-label>
      <input
        #input
        matInput
        type="search"
        autocomplete="off"
        [placeholder]="(local() ? 'Kartenname auf Deutsch oder Englisch' : 'Kartenname auf Deutsch oder Englisch, ab 3 Zeichen') | t"
        [disabled]="disabled()"
        [value]="query()"
        (input)="query.set(input.value)"
        [matAutocomplete]="auto"
        [matAutocompleteDisabled]="mode() === 'list'"
        (keydown.enter)="enter($event)"
      />
      <mat-autocomplete #auto="matAutocomplete" autoActiveFirstOption (optionSelected)="pick($event.option.value)" (closed)="preview.set(null)">
        @for (h of hits(); track h.id) {
          <mat-option [value]="h.id" (mouseenter)="showPreview(h.info, $event)" (mouseleave)="preview.set(null)">
            <span class="hit" [style.--stripe]="h.color">
              @if (h.thumb) {
                <img [src]="h.thumb" alt="" width="24" height="35" loading="lazy" />
              } @else {
                <span class="noimg" aria-hidden="true"></span>
              }
              <span class="names">
                <span class="name">{{ h.nameDe ?? h.name }}</span>
                @if (h.nameDe) {
                  <span class="en" lang="en">{{ h.name }}</span>
                }
              </span>
              <span class="type">{{ h.type }}</span>
            </span>
          </mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
    <ng-content select="[searchExtra]" />
    @if (filterOpen()) {
      @defer {
        <app-card-filter-panel class="panel" [(filter)]="filter" />
      }
    }
    @if (filterCount()) {
      <app-filter-chips class="active" [(filter)]="filter" />
    }
    <p class="hint" aria-live="polite">{{ hint() }}</p>
    @if (mode() === 'list' && hits().length) {
      <label class="sort">{{ 'Sortieren' | t }}
        <select [value]="sort()" (change)="sort.set($any($event.target).value)">
          @for (o of sorts; track o.value) {
            <option [value]="o.value" [selected]="o.value === sort()">{{ o.label | t }}</option>
          }
        </select>
      </label>
      <ul class="list" [attr.aria-label]="'Suchergebnisse' | t" (wheel)="preview.set(null)">
        @for (h of hits(); track h.id) {
          <li>
            <button type="button" class="hit pick" [style.--stripe]="h.color" (click)="pick(h.id)" (mouseenter)="showPreview(h.info, $event)" (mouseleave)="preview.set(null)" (focus)="showPreview(h.info, $event)" (blur)="preview.set(null)" [attr.aria-label]="('Hinzufügen' | t) + ': ' + (h.nameDe ?? h.name)">
              <span class="tw">
                @if (h.thumb) {
                  <img [src]="h.thumb" alt="" width="34" height="50" loading="lazy" />
                } @else {
                  <span class="noimg" aria-hidden="true"></span>
                }
                <app-card-flags [info]="h.info" />
              </span>
              <span class="names">
                <span class="name">{{ h.nameDe ?? h.name }}</span>
                @if (h.nameDe) {
                  <span class="en" lang="en">{{ h.name }}</span>
                }
                <span class="en">{{ h.type }}@if (h.stats) { · {{ h.stats }} }</span>
              </span>
              <mat-icon aria-hidden="true">add</mat-icon>
            </button>
          </li>
        }
      </ul>
      @if (allHits().length > hits().length) {
        <button mat-button type="button" class="more" (click)="shown.set(shown() + page)">{{ 'Mehr anzeigen ({n} weitere)' | t: { n: allHits().length - hits().length } }}</button>
      }
    }
    @if (preview(); as p) {
      <ng-template cdkConnectedOverlay [cdkConnectedOverlayOrigin]="p.origin" [cdkConnectedOverlayOpen]="true" [cdkConnectedOverlayPositions]="previewPositions" cdkConnectedOverlayPush [cdkConnectedOverlayViewportMargin]="8" cdkConnectedOverlayPanelClass="card-preview-pane" (detach)="preview.set(null)">
        <div class="preview" aria-hidden="true">
          <img [src]="p.url" alt="" loading="lazy" />
          @if (p.text) {
            <p>{{ p.text }}</p>
          }
        </div>
      </ng-template>
    }
  `,
  styles: `
    :host { display: block; }
    .field { width: 100%; }
    .hint { margin: var(--cm-space-1) 0 0; min-height: 1.4em; font-size: var(--cm-text-sm); color: var(--mat-sys-on-surface-variant); }
    .hit { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; align-items: center; gap: var(--cm-space-3); padding-left: var(--cm-space-2); border-left: 4px solid var(--stripe); }
    .hit img, .noimg { display: block; width: 24px; height: 35px; border-radius: 2px; object-fit: cover; background: var(--mat-sys-surface-container-highest); }
    .names { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
    .name, .en { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .en { font-size: var(--cm-text-sm); color: var(--mat-sys-on-surface-variant); }
    .type { font-size: var(--cm-text-sm); color: var(--mat-sys-on-surface-variant); white-space: nowrap; }
    @media (max-width: 560px) { .type { display: none; } }
    :host(.capped) .list { max-height: 50vh; overflow-y: auto; padding: var(--cm-space-1); border-radius: 8px; background: var(--mat-sys-surface-container); }
    :host(.capped) .hint { min-height: 0; }
    :host(.capped) .hint:empty { display: none; }
    .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    /* all: unset also drops .hit's grid and stripe, so set them again */
    .pick { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: var(--cm-space-3); width: 100%; cursor: pointer; padding: var(--cm-space-1) var(--cm-space-2); border-inline-start: 4px solid var(--stripe); border-radius: 4px; }
    .pick img, .pick .noimg { width: 34px; height: 50px; }
    .pick:hover { background: var(--mat-sys-surface-container-high); }
    .pick:focus-visible { outline: 3px solid var(--mat-sys-primary); outline-offset: -3px; }
    .pick mat-icon { color: var(--mat-sys-primary); }
    .tw { position: relative; display: block; }
    .filter-btn { all: unset; position: relative; display: grid; place-items: center; width: 40px; height: 40px; margin-inline: 4px; border-radius: 50%; cursor: pointer; }
    .filter-btn:hover, .filter-btn.on { background: var(--mat-sys-secondary-container); }
    .filter-btn:focus-visible { outline: 3px solid var(--mat-sys-primary); }
    .count { position: absolute; top: 2px; right: 0; min-width: 16px; height: 16px; border-radius: 8px; font: 700 10px/16px var(--cm-font-mono); text-align: center; color: var(--mat-sys-on-primary); background: var(--mat-sys-primary); }
    .panel { display: flex; margin-top: var(--cm-space-2); }
    .active { margin-top: var(--cm-space-2); }
    .sort { display: flex; align-items: center; justify-content: flex-end; gap: var(--cm-space-2); margin-bottom: var(--cm-space-1); font-size: var(--cm-text-sm); color: var(--mat-sys-on-surface-variant); }
    .more { align-self: flex-start; margin-top: var(--cm-space-2); }
    /* the side padding is the gap to the hit */
    .preview { display: flex; flex-direction: column; gap: var(--cm-space-2); width: 300px; max-height: calc(100vh - 16px); padding-inline: 12px; }
    .preview img { flex: none; width: 100%; aspect-ratio: 59 / 86; border-radius: 12px; background: var(--mat-sys-surface-container-highest); box-shadow: 0 18px 40px rgb(0 0 0 / 0.45), 0 0 0 1px var(--mat-sys-outline-variant); }
    .preview p { min-height: 0; overflow: hidden; margin: 0; padding: var(--cm-space-2) var(--cm-space-3); border: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; background: var(--mat-sys-surface-container); color: var(--mat-sys-on-surface); font-size: var(--cm-text-sm); line-height: 1.4; white-space: pre-line; }
    @media (hover: none) { .preview { display: none; } }
    .sort select { font: inherit; color: var(--mat-sys-on-surface); background: transparent; border: 1px solid var(--mat-sys-outline); border-radius: 6px; padding: 2px 4px; }
  `,
})
export class CardSearch {
  protected readonly i18n = inject(LanguageService);
  private readonly cards = inject(CardNameService);
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');
  readonly disabled = input(false);
  readonly mode = input<'menu' | 'list'>('menu');
  readonly filterable = input(false);
  readonly local = input(false);
  /** Name and active filter as typed, for local filtering. */
  readonly criteria = output<{ query: string; filter: CardFilter | undefined }>();
  protected readonly filterOpen = signal(false);
  protected readonly filter = signal<CardFilter>(EMPTY_FILTER);
  protected readonly sort = signal<SortKey>('relevance');
  protected readonly sorts = SORTS;
  protected readonly filterCount = computed(() => activeFilterCount(this.filter()));
  /** What to ask the API; the filter counts only where it can be opened. */
  private readonly request = computed(() => {
    const f = this.filterable() && isFilterActive(this.filter()) ? this.filter() : undefined;
    return { q: this.query().trim(), f, newest: this.sort() === 'new', local: this.local() };
  });
  /** Emits the canonical passcode of the picked card. */
  readonly picked = output<string>();

  protected readonly query = signal('');
  private readonly state = toSignal(
    toObservable(this.request).pipe(
      debounceTime(300),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      // switchMap drops answers to older queries
      switchMap(({ q, f, newest, local }) =>
        local || (q.length < MIN_CHARS && !f)
          ? of<SearchState>({ status: 'idle', ids: [] })
          : from(this.cards.search(q, f ? FILTER_MAX : this.mode() === 'list' ? PAGE : 20, f, newest ? 'new' : undefined)).pipe(
              map((ids): SearchState => ({ status: 'done', ids })),
              catchError(() => of<SearchState>({ status: 'error', ids: [] })),
              startWith<SearchState>({ status: 'loading', ids: [] }),
            ),
      ),
    ),
    { initialValue: { status: 'idle', ids: [] } as SearchState },
  );

  constructor() {
    effect(() => {
      const { q, f } = this.request();
      this.criteria.emit({ query: q, filter: f });
    });
    // from hit to hit the overlay stays open and moves before the new text renders, so place it again with its new height
    afterRenderEffect(() => {
      if (this.preview()) this.previewOverlay()?.overlayRef?.updatePosition();
    });
  }

  protected readonly page = PAGE;
  /** Hits shown in list mode; grows with "Mehr anzeigen", back to one page on every new answer. */
  protected readonly shown = linkedSignal({ source: () => this.state(), computation: () => PAGE });
  protected readonly hits = computed(() => (this.mode() === 'list' ? this.allHits().slice(0, this.shown()) : this.allHits()));
  protected readonly allHits = computed(() => {
    const hits = this.state().ids.map((id) => {
      const info = this.cards.infoOf(id);
      // German name only where it differs from the English one
      const nameDe = info?.nameDe && info.nameDe !== info.name ? info.nameDe : undefined;
      const stats = info?.atk !== undefined ? `${info.atk} / ${info.def ?? (info.linkval !== undefined ? 'LINK-' + info.linkval : '–')}` : '';
      return { id, info, name: info?.name ?? id, nameDe, type: info?.type ?? '', stats, thumb: info?.imageUrlSmall, color: kindColorVar(classifyCard(info?.frameType).kind) ?? 'transparent' };
    });
    const s = this.sort();
    if (s === 'name') return [...hits].sort((a, b) => (a.nameDe ?? a.name).localeCompare(b.nameDe ?? b.name));
    if (s === 'atk' || s === 'def' || s === 'level') return [...hits].sort((a, b) => (b.info?.[s] ?? -1) - (a.info?.[s] ?? -1));
    return hits;
  });

  private readonly previewOverlay = viewChild(CdkConnectedOverlay);
  protected readonly previewPositions = PREVIEW_POSITIONS;
  /** Big card beside the hovered or focused hit; gone as soon as the hits change. */
  protected readonly preview = linkedSignal<string, { origin: Element; url: string; text?: string } | null>({
    source: () => this.hits().map((h) => h.id).join(),
    computation: () => null,
  });

  protected readonly hint = computed(() => {
    const s = this.state();
    if (s.status === 'loading') return this.i18n.t('Suche…');
    if (s.status === 'error') return this.i18n.t('Suche gerade nicht möglich. Bist du online?');
    if (s.status === 'done' && s.ids.length > PAGE && this.mode() === 'list')
      return this.i18n.t('{n} Treffer', { n: s.ids.length >= FILTER_MAX ? FILTER_MAX + '+' : s.ids.length });
    if (s.status === 'done' && !s.ids.length)
      return this.i18n.t(this.request().f ? 'Keine Karte passt zu Name und Filter.' : 'Keine Karte gefunden. Suche nach dem deutschen oder englischen Namen.');
    return '';
  });

  /** Empties the name and the extended filter. */
  reset(): void {
    this.query.set('');
    this.filter.set(EMPTY_FILTER);
    this.input().nativeElement.value = '';
  }

  focus(): void {
    this.input().nativeElement.focus();
  }

  protected showPreview(info: CardInfo | undefined, e: Event): void {
    const url = info?.imageUrl ?? info?.imageUrlSmall;
    if (url) this.preview.set({ origin: e.currentTarget as Element, url, text: info?.descDe ?? info?.desc });
  }

  protected enter(e: Event): void {
    const first = this.hits()[0];
    if (this.mode() !== 'list' || this.local() || !first) return;
    e.preventDefault();
    this.picked.emit(first.id);
  }

  protected pick(id: string): void {
    this.picked.emit(id);
    if (this.mode() === 'list') return;
    this.query.set('');
    this.input().nativeElement.value = '';
    this.focus();
  }
}
