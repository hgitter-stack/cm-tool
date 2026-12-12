import { Component, input } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

/** Stand-in for pages that are not built yet. The title comes from the route's data. */
@Component({
  selector: 'app-placeholder-page',
  imports: [TranslatePipe],
  template: `
    <h1>{{ title() | t }}</h1>
    <p>{{ 'Diese Seite kommt bald.' | t }}</p>
  `,
  styles: `
    :host { display: block; padding: var(--cm-space-6) var(--cm-space-5); }
    h1 { font: 700 var(--cm-text-h1) / var(--cm-leading-heading) var(--cm-font-brand); margin: 0 0 var(--cm-space-3); }
    p { color: var(--mat-sys-on-surface-variant); margin: 0; }
  `,
})
export class PlaceholderPage {
  readonly title = input.required<string>();
}
