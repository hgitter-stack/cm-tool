import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CardInfo, InfoLookup, NameLookup } from '../../shared/deck/deck.model';
import { StorageService } from '../storage/storage.service';
import { ApiCard, CardInfoResponse } from './card.model';

export const CARD_INFO_API = 'https://db.ygoprodeck.com/api/v7/cardinfo.php';
/** v2: name + type + frameType + images. The old name-only cache ('ydkNames') is not read any more. */
export const CARD_CACHE_KEY = 'cmCardInfo';
const CHUNK = 40;
/** Prices expire, name/type/images do not. */
export const PRICE_TTL_MS = 24 * 60 * 60 * 1000;

/** Minimum gap between API requests. YGOPRODeck allows 20 req/s and blocks for 1 h above that. */
export const API_MIN_GAP_MS = new InjectionToken<number>('API_MIN_GAP_MS', { factory: () => 75 });

/**
 * Card data by passcode from YGOPRODeck: name, type, frame and image URLs.
 * Kept in localStorage forever, as the API guide asks; each passcode is fetched once.
 */
@Injectable({ providedIn: 'root' })
export class CardNameService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(StorageService);
  private readonly minGap = inject(API_MIN_GAP_MS);
  private readonly cards = signal(toInfoMap(this.storage.read(CARD_CACHE_KEY)));
  private nextSlot = 0;

  /** Reactive: reading it inside computed() re-runs when data arrives. */
  readonly infoOf: InfoLookup = (id) => this.cards()[id];
  readonly nameOf: NameLookup = (id) => this.infoOf(id)?.name;
  /** Main passcode of the card (alternate artworks map to it); the id itself if unknown. */
  readonly canonicalId = (id: string): string => this.infoOf(id)?.canonicalId ?? id;

  /** Fetches data for unknown passcodes (and old cache entries without canonicalId). Never rejects; ids that fail stay unknown. */
  lookup(ids: readonly string[], onProgress?: (done: number, total: number) => void): Promise<void> {
    return this.load(ids.filter((id) => !this.infoOf(id)?.canonicalId), onProgress);
  }

  /**
   * Cards whose English or German name contains text (YGOPRODeck fname, plain and with language=de),
   * at most `limit`, as canonical ids, English hits first. Name, image etc. then come from infoOf(id);
   * the cache keeps English names (exports need them) plus nameDe.
   * Resolves [] when nothing matches; rejects only if both searches fail (network).
   */
  async search(text: string, limit = 20): Promise<string[]> {
    const q = text.trim();
    const [en, de] = await Promise.allSettled([this.searchApi(q, limit), this.searchApi(q, limit, 'de')]);
    if (en.status === 'rejected' && de.status === 'rejected') throw en.reason;
    const enCards = en.status === 'fulfilled' ? en.value : [];
    const deCards = de.status === 'fulfilled' ? de.value : [];
    const deName = new Map(deCards.map((c) => [c.id, c.name]));
    this.add(enCards, (c) => deName.get(c.id));
    // German answers carry the English name in name_en; without it, fetch the English data by id
    this.add(deCards.filter((c) => c.name_en).map((c) => ({ ...c, name: c.name_en! })), (c) => deName.get(c.id));
    const noEnglish = deCards.filter((c) => !c.name_en && !enCards.some((e) => e.id === c.id));
    if (noEnglish.length) {
      await this.load(noEnglish.map((c) => String(c.id)));
      this.cards.update((m) => {
        const next = { ...m };
        for (const c of noEnglish) if (next[String(c.id)]) next[String(c.id)] = { ...next[String(c.id)], nameDe: c.name };
        return next;
      });
    }
    this.storage.write(CARD_CACHE_KEY, this.cards());
    return [...new Set([...enCards, ...deCards].map((c) => String(c.id)))].slice(0, limit);
  }

  private async searchApi(fname: string, limit: number, language?: 'de'): Promise<ApiCard[]> {
    await this.throttle();
    const params: Record<string, string | number> = { fname, num: limit, offset: 0, ...(language && { language }) };
    try {
      return ((await firstValueFrom(this.http.get<CardInfoResponse>(CARD_INFO_API, { params }))).data ?? []).slice(0, limit);
    } catch (e) {
      // the API answers 400 when no card matches
      if (e instanceof HttpErrorResponse && e.status === 400) return [];
      throw e;
    }
  }

  /**
   * Refetches unknown cards, cards whose price is older than 24 h or that lack TCG info (all of them with force),
   * in the same chunked, throttled requests as lookup(). Never rejects.
   */
  refreshPrices(ids: readonly string[], force = false): Promise<void> {
    const now = Date.now();
    return this.load(ids.filter((id) => force || !isPriceFresh(this.infoOf(id), now) || this.infoOf(id)?.tcgReleased === undefined || this.infoOf(id)?.tcgplayerPriceUsd === undefined));
  }

  private async load(ids: readonly string[], onProgress?: (done: number, total: number) => void): Promise<void> {
    const todo = [...new Set(ids)];
    if (!todo.length) return;
    for (let i = 0; i < todo.length; i += CHUNK) {
      const chunk = todo.slice(i, i + CHUNK);
      onProgress?.(Math.min(i + CHUNK, todo.length), todo.length);
      this.add(await this.fetch(chunk));
      // the API fails the whole request if one id is unknown, so retry the rest one by one
      for (const id of chunk.filter((id) => !this.infoOf(id)?.canonicalId)) {
        const [card] = await this.fetch([id]);
        if (card) this.cards.update((m) => ({ ...m, [id]: { ...toInfo(card, id, new Date().toISOString()), ...(m[id]?.nameDe && { nameDe: m[id].nameDe }) } }));
      }
    }
    this.storage.write(CARD_CACHE_KEY, this.cards());
  }

  /** English API cards into the cache; keeps a known German name unless nameDeOf gives one. */
  private add(cards: ApiCard[], nameDeOf: (c: ApiCard) => string | undefined = () => undefined): void {
    this.cards.update((m) => {
      const found: Record<string, CardInfo> = {};
      const at = new Date().toISOString();
      for (const c of cards) {
        for (const id of [String(c.id), ...(c.card_images ?? []).map((im) => String(im.id))]) {
          const nameDe = nameDeOf(c) ?? m[id]?.nameDe;
          found[id] = { ...toInfo(c, id, at), ...(nameDe && { nameDe }) };
        }
      }
      return { ...m, ...found };
    });
  }

  private async fetch(ids: string[]): Promise<ApiCard[]> {
    await this.throttle();
    try {
      const res = await firstValueFrom(this.http.get<CardInfoResponse>(CARD_INFO_API, { params: { id: ids.join(','), misc: 'yes' } }));
      return res.data ?? [];
    } catch {
      return [];
    }
  }

  /** Fills in the card text and stats (desc, atk, …) for cards cached before they were stored. Never rejects. */
  ensureDetails(ids: readonly string[]): Promise<void> {
    return this.load(ids.filter((id) => this.infoOf(id)?.desc === undefined));
  }

  /** Spaces requests at least minGap apart, also across concurrent lookups. */
  private async throttle(): Promise<void> {
    const now = Date.now();
    const wait = Math.max(0, this.nextSlot - now);
    this.nextSlot = Math.max(now, this.nextSlot) + this.minGap;
    if (wait) await new Promise((r) => setTimeout(r, wait));
  }
}

/** Picks the artwork matching the passcode, else the card's first one. */
function toInfo(c: ApiCard, id: string, fetchedAt: string): CardInfo {
  const im = c.card_images?.find((i) => String(i.id) === id) ?? c.card_images?.[0];
  return {
    name: c.name,
    type: c.type,
    frameType: c.frameType,
    imageUrl: im?.image_url,
    imageUrlSmall: im?.image_url_small,
    cardmarketPriceEur: parsePriceEur(c.card_prices?.[0]?.cardmarket_price),
    tcgplayerPriceUsd: parsePriceEur(c.card_prices?.[0]?.tcgplayer_price), // same "0.25" format
    priceFetchedAt: fetchedAt,
    canonicalId: String(c.id),
    tcgReleased: isTcgReleased(c),
    banTcg: c.banlist_info?.ban_tcg,
    desc: c.desc,
    atk: c.atk,
    def: c.def,
    level: c.level,
    linkval: c.linkval,
    scale: c.scale,
    race: c.race,
    attribute: c.attribute,
    archetype: c.archetype,
  };
}

/** undefined if the response has no misc_info (request without misc=yes). */
export function isTcgReleased(c: Pick<ApiCard, 'misc_info'>): boolean | undefined {
  const m = c.misc_info?.[0];
  return m ? !!m.formats?.includes('TCG') || !!m.tcg_date : undefined;
}

/** YGOPRODeck sends "0.25"; "0.00", empty, junk or missing means no known price. */
export function parsePriceEur(raw: unknown): number | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** True if the card has a price fetched less than PRICE_TTL_MS ago. */
export function isPriceFresh(info: CardInfo | undefined, now: number): boolean {
  const at = info?.priceFetchedAt ? Date.parse(info.priceFetchedAt) : NaN;
  return now - at < PRICE_TTL_MS; // NaN (no or bad date) is never fresh
}

/** Cache comes from localStorage: keep only well-formed entries. */
function toInfoMap(raw: unknown): Record<string, CardInfo> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const str = (v: unknown) => typeof v === 'string';
  const optStr = (v: unknown) => v === undefined || str(v);
  const optBool = (v: unknown) => v === undefined || typeof v === 'boolean';
  const optPrice = (v: unknown) => v === undefined || v === null || (typeof v === 'number' && Number.isFinite(v));
  return Object.fromEntries(
    Object.entries(raw).filter(([, v]) => {
      const c = v as Partial<Record<keyof CardInfo, unknown>> | null;
      return !!c && str(c.name) && str(c.type) && str(c.frameType) && optStr(c.imageUrl) && optStr(c.imageUrlSmall) &&
        optPrice(c.cardmarketPriceEur) && optPrice(c.tcgplayerPriceUsd) && optStr(c.priceFetchedAt) && optStr(c.canonicalId) && optStr(c.nameDe) &&
        optBool(c.tcgReleased) && optStr(c.banTcg);
    }),
  ) as Record<string, CardInfo>;
}
