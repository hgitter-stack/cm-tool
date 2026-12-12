import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../../core/i18n/language.service';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { EurIlsRateService } from '../../../core/rates/eur-ils-rate.service';
import { MoneyPipe } from './money.pipe';

describe('MoneyPipe', () => {
  beforeEach(() => localStorage.clear());
  const pipe = () => TestBed.runInInjectionContext(() => new MoneyPipe());
  const clean = (s: string) => s.replace(/\s/g, ' '); // Intl uses a no-break space

  it('formats cents as German euro', () => {
    const p = pipe();
    const f = (c: number) => clean(p.transform(c));
    expect(f(125)).toBe('1,25 €');
    expect(f(8740)).toBe('87,40 €');
    expect(f(123456)).toBe('1.234,56 €');
    expect(f(0)).toBe('0,00 €');
  });

  it('formats English style once English is shown', async () => {
    const i18n = TestBed.inject(LanguageService);
    i18n.lang.set('en');
    await i18n.load();
    expect(clean(pipe().transform(123456))).toBe('€1,234.56');
  });

  it('adds the shekel amount in the Yiddish (Israel) design', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const i18n = TestBed.inject(LanguageService);
    i18n.lang.set('yi');
    await i18n.load();
    TestBed.inject(EurIlsRateService).rate.set({ rate: 4, date: '2026-12-11', source: 'live' });
    expect(clean(pipe().transform(125))).toBe('€1.25 · ₪5.00');
  });
});
