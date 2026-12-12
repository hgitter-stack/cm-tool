import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RATE_API } from './ecb-rate';
import { EurIlsRateService, FALLBACK_EUR_ILS, ILS_CACHE_KEY } from './eur-ils-rate.service';

describe('EurIlsRateService', () => {
  beforeEach(() => localStorage.clear());

  it('fetches shekel per euro and caches it', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const s = TestBed.inject(EurIlsRateService);
    expect(s.rate()).toEqual(FALLBACK_EUR_ILS);
    const done = s.load();
    http
      .expectOne((r) => r.url === RATE_API && r.params.get('base') === 'EUR' && r.params.get('symbols') === 'ILS')
      .flush({ date: '2026-12-11', rates: { ILS: 3.8 } });
    await done;
    expect(s.rate()).toEqual({ rate: 3.8, date: '2026-12-11', source: 'live' });
    expect(JSON.parse(localStorage.getItem(ILS_CACHE_KEY)!).rate).toBe(3.8);
    http.verify();
  });
});
