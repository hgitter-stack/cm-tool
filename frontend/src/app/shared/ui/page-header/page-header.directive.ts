import { Directive, OnDestroy, TemplateRef, ViewContainerRef, inject } from '@angular/core';
import { PageHeaderService } from '../../../core/layout/page-header.service';

/**
 * `<div *appPageHeader>…<h1>…</h1></div>`: renders the block in the app's top toolbar
 * instead of the page body. Bindings keep working, the page's styles still apply.
 */
@Directive({ selector: '[appPageHeader]' })
export class PageHeaderDirective implements OnDestroy {
  private readonly header = inject(PageHeaderService);
  private readonly template = inject(TemplateRef);

  constructor() {
    if (this.header.hasOutlet) this.header.template.set(this.template);
    else inject(ViewContainerRef).createEmbeddedView(this.template);
  }

  ngOnDestroy(): void {
    // the next page may already have registered its own header
    if (this.header.template() === this.template) this.header.template.set(null);
  }
}
