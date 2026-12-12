import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

/** "← Übersicht" at the top left of a detail page; leave guards on the route still apply. */
@Component({
  selector: 'app-back-link',
  imports: [TranslatePipe, RouterLink, MatIconModule],
  template: `<a class="back" [routerLink]="to()" [queryParams]="query()" [attr.aria-label]="'Zurück zu {x}' | t: { x: label() }"><mat-icon class="rtl-flip" aria-hidden="true">arrow_back</mat-icon>{{ label() }}</a>`,
  styles: `
    :host { display: inline-block; }
    .back {
      display: inline-flex; align-items: center; gap: var(--cm-space-2);
      min-height: 44px; padding: 0 var(--cm-space-3) 0 var(--cm-space-2); margin-left: calc(-1 * var(--cm-space-2));
      border-radius: 999px; color: var(--mat-sys-primary); font: 600 var(--cm-text-sm) var(--cm-font-body); text-decoration: none;
    }
    .back:hover { background: color-mix(in srgb, var(--mat-sys-primary) 10%, transparent); }
    .back:focus-visible { outline: 2px solid var(--mat-sys-primary); outline-offset: 2px; }
  `,
})
export class BackLink {
  readonly to = input.required<string>();
  readonly label = input.required<string>();
  /** Optional query parameters, e.g. { ansicht: 'listen' }. */
  readonly query = input<Record<string, string> | null>(null);
}
