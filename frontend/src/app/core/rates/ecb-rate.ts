import { HttpClient } from '@angular/common/http';
import { WritableSignal, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { StorageService } from '../storage/storage.service';

/** Frankfurter: ECB reference rates, free, no key, CORS open. */
export const RATE_API = 'https://api.frankfurter.dev/v1/latest';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface EcbRate {
  /** Units of the target currency per unit of the base currency. */
  rate: number;
  /** ECB date of the rate (YYYY-MM-DD). */
  date: string;
  /** live = fetched now, cache = last fetched rate (API failed or fetched < 24 h ago), fallback = built-in constant. */
  source: 'live' | 'cache' | 'fallback';
}

interface Cached {
  rate: number;
  date: string;
  fetchedAt: number;
}

/** One exchange rate, fetched at most once a day and kept in localStorage. Never throws. */
export abstract class EcbRateService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(StorageService);
  private loading?: Promise<void>;
  readonly rate: WritableSignal<EcbRate>;

  constructor(
    private readonly base: string,
    private readonly symbol: string,
    private readonly cacheKey: string,
    fallback: EcbRate,
  ) {
    this.rate = signal<EcbRate>(this.fromCache() ?? fallback);
  }

  load(): Promise<void> {
    return (this.loading ??= this.fetchIfStale());
  }

  private async fetchIfStale(): Promise<void> {
    const cached = this.readCache();
    if (cached && Date.now() - cached.fetchedAt < DAY_MS) return;
    try {
      const res = await firstValueFrom(
        this.http.get<{ date?: unknown; rates?: Record<string, unknown> }>(RATE_API, { params: { base: this.base, symbols: this.symbol } }),
      );
      const rate = res.rates?.[this.symbol];
      if (typeof rate !== 'number' || !(rate > 0) || typeof res.date !== 'string') throw new Error('bad rate');
      this.storage.write(this.cacheKey, { rate, date: res.date, fetchedAt: Date.now() } satisfies Cached);
      this.rate.set({ rate, date: res.date, source: 'live' });
    } catch {
      // keep the cached or fallback rate already in the signal
    }
  }

  private fromCache(): EcbRate | null {
    const c = this.readCache();
    return c ? { rate: c.rate, date: c.date, source: 'cache' } : null;
  }

  private readCache(): Cached | null {
    const c = this.storage.read(this.cacheKey) as Partial<Cached> | undefined;
    return c && typeof c.rate === 'number' && c.rate > 0 && typeof c.date === 'string' && typeof c.fetchedAt === 'number'
      ? (c as Cached)
      : null;
  }
}
