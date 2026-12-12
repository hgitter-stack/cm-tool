import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';
import { StorageService } from '../storage/storage.service';

export type Theme = 'dark' | 'light';
export const THEME_KEY = 'cmTheme';

/** Dark by default; the choice is stored and mirrored to <html data-theme>. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storage = inject(StorageService);
  private readonly doc = inject(DOCUMENT);

  readonly theme = signal<Theme>(this.storage.read(THEME_KEY) === 'light' ? 'light' : 'dark');

  constructor() {
    effect(() => {
      this.doc.documentElement.dataset['theme'] = this.theme();
      this.storage.write(THEME_KEY, this.theme());
    });
  }

  toggle(): void {
    this.theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
  }
}
