import { Injectable, TemplateRef, signal } from '@angular/core';

/**
 * Lets a page put its title (eyebrow + h1) into the shell's top toolbar.
 * Pages use the `*appPageHeader` directive; the shell renders `template()`.
 * Without a shell (e.g. page tests) the directive renders in place.
 */
@Injectable({ providedIn: 'root' })
export class PageHeaderService {
  readonly template = signal<TemplateRef<unknown> | null>(null);
  /** Set by the shell; false means no toolbar exists to render into. */
  hasOutlet = false;
}
