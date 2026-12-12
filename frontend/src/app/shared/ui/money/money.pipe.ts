import { Injector, Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '../../../core/i18n/language.service';
import { EurIlsRateService } from '../../../core/rates/eur-ils-rate.service';

const formats = new Map<string, Intl.NumberFormat>();
const fmt = (locale: string, currency: 'EUR' | 'ILS') => {
  const key = `${locale}|${currency}`;
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new Intl.NumberFormat(locale, { style: 'currency', currency })));
  return f;
};

/**
 * Whole cents to "1,25 €" (English: "€1.25"). Money is kept in cents and only formatted for display.
 * In the Yiddish (Israel) design the shekel amount follows: "€1.25 · ₪4.69".
 */
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly i18n = inject(LanguageService);
  /** Looked up only in the Yiddish design, so pages without HttpClient (tests) never need it. */
  private readonly injector = inject(Injector);

  transform(cents: number): string {
    const locale = this.i18n.locale();
    const eur = fmt(locale, 'EUR').format(cents / 100);
    if (!this.i18n.rtl()) return eur;
    const ils = this.injector.get(EurIlsRateService);
    void ils.load();
    return `${eur} · ${fmt(locale, 'ILS').format((cents / 100) * ils.rate().rate)}`;
  }
}
