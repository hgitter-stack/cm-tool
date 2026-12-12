import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { catchError, debounceTime, distinctUntilChanged, from, map, of, startWith, switchMap } from 'rxjs';
import { CardNameService } from '../../../core/cards/card-name.service';
import { classifyCard, kindColorVar } from '../../../shared/deck/card-type';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../core/i18n/language.service';

const MIN_CHARS = 3;
type SearchState = { status: 'idle' | 'loading' | 'done' | 'error'; ids: string[] };

/** Name search with autocomplete. Enter or click picks a card; the field clears and keeps focus for the next one. */
@Component({
  selector: 'app-card-search',
  imports: [TranslatePipe, MatAutocompleteModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <mat-form-field class="field" subscriptSizing="dynamic">
      <mat-icon matPrefix>add</mat-icon>
      <mat-label>{{ 'Karte hinzufügen' | t }}</mat-label>
      <input
        #input
        matInput
        type="search"
        autocomplete="off"
        [placeholder]="'Kartenname auf Deutsch oder Englisch, ab 3 Zeichen' | t"
        [disabled]="disabled()"
        [value]="query()"
        (input)="query.set(input.value)"
        [matAutocomplete]="auto"
      />
      <mat-autocomplete #auto="matAutocomplete" autoActiveFirstOption (optionSelected)="pick($event.option.value)">
        @for (h of hits(); track h.id) {
          <mat-option [value]="h.id">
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
    <p class="hint" aria-live="polite">{{ hint() }}</p>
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
  `,
})
export class CardSearch {
  protected readonly i18n = inject(LanguageService);
  private readonly cards = inject(CardNameService);
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');
  readonly disabled = input(false);
  /** Emits the canonical passcode of the picked card. */
  readonly picked = output<string>();

  protected readonly query = signal('');
  private readonly state = toSignal(
    toObservable(this.query).pipe(
      map((q) => q.trim()),
      debounceTime(300),
      distinctUntilChanged(),
      // switchMap drops answers to older queries
      switchMap((q) =>
        q.length < MIN_CHARS
          ? of<SearchState>({ status: 'idle', ids: [] })
          : from(this.cards.search(q)).pipe(
              map((ids): SearchState => ({ status: 'done', ids })),
              catchError(() => of<SearchState>({ status: 'error', ids: [] })),
              startWith<SearchState>({ status: 'loading', ids: [] }),
            ),
      ),
    ),
    { initialValue: { status: 'idle', ids: [] } as SearchState },
  );

  protected readonly hits = computed(() =>
    this.state().ids.map((id) => {
      const info = this.cards.infoOf(id);
      // German name only where it differs from the English one
      const nameDe = info?.nameDe && info.nameDe !== info.name ? info.nameDe : undefined;
      return { id, name: info?.name ?? id, nameDe, type: info?.type ?? '', thumb: info?.imageUrlSmall, color: kindColorVar(classifyCard(info?.frameType).kind) ?? 'transparent' };
    }),
  );

  protected readonly hint = computed(() => {
    const s = this.state();
    if (s.status === 'loading') return this.i18n.t('Suche…');
    if (s.status === 'error') return this.i18n.t('Suche gerade nicht möglich. Bist du online?');
    if (s.status === 'done' && !s.ids.length) return this.i18n.t('Keine Karte gefunden. Suche nach dem deutschen oder englischen Namen.');
    return '';
  });

  focus(): void {
    this.input().nativeElement.focus();
  }

  protected pick(id: string): void {
    this.picked.emit(id);
    this.query.set('');
    this.input().nativeElement.value = '';
    this.focus();
  }
}
