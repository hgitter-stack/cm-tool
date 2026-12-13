import { Component, computed, inject, model } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../core/i18n/language.service';
import { CardFilter } from '../../../shared/cards/card-filter';
import { FilterChip, filterChips, removeChip } from './card-filter-options';

/** The active values of an extended filter as chips; a click removes that one value. Renders nothing when the filter is empty. */
@Component({
  selector: 'app-filter-chips',
  imports: [TranslatePipe],
  template: `
    @for (c of chips(); track c.key + (c.value ?? '')) {
      <button type="button" class="achip" (click)="remove(c)" [attr.aria-label]="('Filter entfernen' | t) + ': ' + label(c)">{{ label(c) }} <span aria-hidden="true">×</span></button>
    }
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; gap: 4px; }
    :host:empty { display: none; }
    .achip { all: unset; cursor: pointer; padding: 2px 8px; border-radius: 999px; font-size: var(--cm-text-sm); background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container); }
    .achip:focus-visible { outline: 3px solid var(--mat-sys-primary); }
  `,
  host: { role: 'group', '[attr.aria-label]': "i18n.t('Aktive Filter')" },
})
export class FilterChips {
  protected readonly i18n = inject(LanguageService);
  readonly filter = model.required<CardFilter>();
  protected readonly chips = computed(() => filterChips(this.filter()));

  protected label(c: FilterChip): string {
    return [...c.parts.map((p) => this.i18n.t(p)), ...(c.range ? [c.range] : [])].join(' ');
  }

  protected remove(c: FilterChip): void {
    this.filter.update((f) => removeChip(f, c));
  }
}
