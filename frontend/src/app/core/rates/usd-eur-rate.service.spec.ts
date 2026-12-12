import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FALLBACK_USD_EUR, RATE_API, RATE_CACHE_KEY, UsdEurRateService } from './usd-eur-rate.service';

describe('UsdEurRateService', () => {
  let http: HttpTestingController;
  const setup = () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(UsdEurRateService);
  };
  const req = () => http.expectOne((r) => r.url === RATE_API && r.params.get('base') === 'USD' && r.params.get('symbols') === 'EUR');

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('fetches the ECB rate and caches it', async () => {
    const s = setup();
    expect(s.rate()).toEqual(FALLBACK_USD_EUR);
    const done = s.load();
    req().flush({ amount: 1, base: 'USD', date: '2026-12-10', rates: { EUR: 0.9 } });
    await done;
    expect(s.rate()).toEqual({ rate: 0.9, date: '2026-12-10', source: 'live' });
    expect(JSON.parse(localStorage.getItem(RATE_CACHE_KEY)!).rate).toBe(0.9);
  });

  it('uses a cached rate younger than a day without asking', async () => {
    localStorage.setItem(RATE_CACHE_KEY, JSON.stringify({ rate: 0.95, date: '2026-12-09', fetchedAt: Date.now() - 1000 }));
    const s = setup();
    await s.load();
    expect(s.rate()).toEqual({ rate: 0.95, date: '2026-12-09', source: 'cache' });
  });

  it('keeps the last cached rate when the API fails, else the fallback', async () => {
    localStorage.setItem(RATE_CACHE_KEY, JSON.stringify({ rate: 0.95, date: '2026-12-01', fetchedAt: 0 }));
    let s = setup();
    let done = s.load();
    req().flush('down', { status: 503, statusText: 'Unavailable' });
    await done;
    expect(s.rate().source).toBe('cache');
    TestBed.resetTestingModule();
    localStorage.clear();
    s = setup();
    done = s.load();
    req().flush({ rates: { EUR: 'x' } });
    await done;
    expect(s.rate()).toEqual(FALLBACK_USD_EUR);
  });
});
