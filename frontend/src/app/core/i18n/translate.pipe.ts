import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService, Params } from './language.service';

/** `{{ 'Speichern' | t }}` or `{{ '{n} Karten' | t: { n: count } }}`. Impure so it follows a language switch. */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(LanguageService);

  transform(de: string | null | undefined, params?: Params): string {
    return de ? this.i18n.t(de, params) : '';
  }
}
