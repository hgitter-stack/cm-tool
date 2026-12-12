import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, from, map } from 'rxjs';
import { CardNameService } from './card-name.service';

export interface PriceInfo {
  /** Cheapest Cardmarket price over all printings, in euro; null if unknown. */
  eur: number | null;
  /** TCGplayer price in US dollar (TCG prints only); null if unknown. */
  usd: number | null;
  /** ISO time the price was fetched. */
  fetchedAt: string;
}

/** Where prices come from. A backend with price history can replace YGOPRODeck here without touching the UI. */
export interface PriceSource {
  /** Prices for the ids it could find; others are missing from the map. force ignores the local 24 h cache. */
  getPrices(ids: readonly string[], opts?: { force?: boolean }): Observable<Map<string, PriceInfo>>;
}

/** Prices from the same cardinfo.php requests as names, cached for 24 h by CardNameService. */
@Injectable({ providedIn: 'root' })
export class YgoprodeckPriceSource implements PriceSource {
  private readonly cards = inject(CardNameService);

  getPrices(ids: readonly string[], opts: { force?: boolean } = {}): Observable<Map<string, PriceInfo>> {
    return from(this.cards.refreshPrices(ids, opts.force)).pipe(
      map(() => {
        const out = new Map<string, PriceInfo>();
        for (const id of ids) {
          const info = this.cards.infoOf(id);
          if (info?.priceFetchedAt) out.set(id, { eur: info.cardmarketPriceEur ?? null, usd: info.tcgplayerPriceUsd ?? null, fetchedAt: info.priceFetchedAt });
        }
        return out;
      }),
    );
  }
}

export const PRICE_SOURCE = new InjectionToken<PriceSource>('PRICE_SOURCE', { factory: () => inject(YgoprodeckPriceSource) });
