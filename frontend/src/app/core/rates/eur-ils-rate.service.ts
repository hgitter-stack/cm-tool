import { Injectable } from '@angular/core';
import { EcbRate, EcbRateService } from './ecb-rate';

export const ILS_CACHE_KEY = 'cmEurIls';
/** Used only if the API never answered in this browser (approximate rate). */
export const FALLBACK_EUR_ILS: EcbRate = { rate: 3.75, date: '2026-12-10', source: 'fallback' };

/** Shekel per euro, for the second price in the Yiddish (Israel) design. Fetched at most once a day. */
@Injectable({ providedIn: 'root' })
export class EurIlsRateService extends EcbRateService {
  constructor() {
    super('EUR', 'ILS', ILS_CACHE_KEY, FALLBACK_EUR_ILS);
  }
}
