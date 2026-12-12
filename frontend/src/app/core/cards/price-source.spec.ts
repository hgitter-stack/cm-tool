import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CardInfo } from '../../shared/deck/deck.model';
import { CardNameService } from './card-name.service';
import { PRICE_SOURCE } from './price-source';

describe('YgoprodeckPriceSource', () => {
  it('refreshes via CardNameService and maps known prices', async () => {
    const db: Record<string, CardInfo> = {
      '1': { name: 'A', type: 't', frameType: 'f', cardmarketPriceEur: 0.5, priceFetchedAt: '2026-12-11T10:00:00Z' },
      '2': { name: 'B', type: 't', frameType: 'f', cardmarketPriceEur: null, priceFetchedAt: '2026-12-11T10:00:00Z' },
    };
    const calls: unknown[] = [];
    TestBed.configureTestingModule({
      providers: [{
        provide: CardNameService,
        useValue: { infoOf: (id: string) => db[id], refreshPrices: (...a: unknown[]) => (calls.push(a), Promise.resolve()) },
      }],
    });
    const prices = await firstValueFrom(TestBed.inject(PRICE_SOURCE).getPrices(['1', '2', '3'], { force: true }));
    expect(calls).toEqual([[['1', '2', '3'], true]]);
    expect(prices.get('1')).toEqual({ eur: 0.5, usd: null, fetchedAt: '2026-12-11T10:00:00Z' });
    expect(prices.get('2')?.eur).toBeNull();
    expect(prices.has('3')).toBe(false);
  });
});
