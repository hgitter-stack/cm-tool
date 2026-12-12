import { Injectable } from '@angular/core';
import { EcbRate, EcbRateService } from './ecb-rate';

export { RATE_API } from './ecb-rate';
export const RATE_CACHE_KEY = 'cmUsdEur';
/** Used only if the API never answered in this browser. ECB rate of 2026-12-10. */
export const FALLBACK_USD_EUR: UsdEurRate = { rate: 0.92123, date: '2026-12-10', source: 'fallback' };

/** Euro per US dollar. */
export type UsdEurRate = EcbRate;

/** USD to EUR rate, fetched at most once a day and kept in localStorage. Never throws. */
@Injectable({ providedIn: 'root' })
export class UsdEurRateService extends EcbRateService {
  constructor() {
    super('USD', 'EUR', RATE_CACHE_KEY, FALLBACK_USD_EUR);
  }
}
