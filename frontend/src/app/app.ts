import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { PageHeaderService } from './core/layout/page-header.service';
import { StorageModeService } from './core/storage/storage-mode.service';
import { LanguageService } from './core/i18n/language.service';
import { TranslatePipe } from './core/i18n/translate.pipe';
import { ThemeService } from './core/theme/theme.service';
import { applyFavicon } from './core/theme/israel';
import { routes } from './app.routes';

/**
 * App shell: side navigation on wide screens, bottom navigation on phones, theme and language toggle.
 * Keep imports minimal: every module here lands in the initial bundle (see README „Bundle-Größe“).
 */
@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
    MatIconModule,
    MatButtonModule,
    TranslatePipe,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly theme = inject(ThemeService);
  protected readonly i18n = inject(LanguageService);
  protected readonly storageMode = inject(StorageModeService);
  protected readonly pageHeader = inject(PageHeaderService);
  /** Tab name of the active route; shown in the toolbar when the page sets no header of its own. */
  private readonly router = inject(Router);
  protected readonly routeTitle = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => {
        let r = this.router.routerState.snapshot.root;
        while (r.firstChild) r = r.firstChild;
        return r.title ?? '';
      }),
    ),
    { initialValue: '' },
  );
  protected readonly nav = routes
    .filter((r) => r.title && r.path)
    .map((r) => ({
      path: '/' + r.path,
      label: r.title as string,
      short: (r.data?.['short'] ?? r.title) as string,
      icon: r.data?.['icon'] as string,
    }));
  private readonly handset = toSignal(inject(BreakpointObserver).observe('(max-width: 820px)'), {
    initialValue: { matches: false, breakpoints: {} },
  });
  protected readonly isHandset = computed(() => this.handset().matches);

  constructor() {
    this.pageHeader.hasOutlet = true;
    // the hidden Yiddish mode comes in the Israel design (styles/_israel.scss), with a Star of David favicon
    const doc = inject(DOCUMENT);
    effect(() => applyFavicon(doc, this.i18n.rtl()));
  }

  /** Skip link target; focus() needs tabindex=-1 on <main>. */
  protected skipToContent(main: HTMLElement, e: Event): void {
    e.preventDefault();
    main.focus();
  }
}
