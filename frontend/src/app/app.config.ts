import { ApplicationConfig, Injector, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { MAT_ICON_DEFAULT_OPTIONS } from '@angular/material/icon';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { registerCardImageCache } from './core/images/card-image-cache';
import { LanguageService } from './core/i18n/language.service';
import { initStorage } from './core/storage/storage-init';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch()),
    // awaited: decides once whether data lives on the local data server or in this browser (at most 2.5 s)
    // then, if English is chosen, its texts load before the first page shows
    provideAppInitializer(() => {
      const injector = inject(Injector);
      return initStorage().then(() => injector.get(LanguageService).load());
    }),
    // not awaited: the app must not wait for the image cache
    provideAppInitializer(() => void registerCardImageCache()),
    { provide: MAT_ICON_DEFAULT_OPTIONS, useValue: { fontSet: 'material-symbols-outlined' } },
  ],
};
