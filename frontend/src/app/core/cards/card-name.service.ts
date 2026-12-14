import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CardInfo, InfoLookup, NameLookup } from '../../shared/deck/deck.model';
import { StorageService } from '../storage/storage.service';
import { CardFilter, filterParams, isFilterActive, matchesFilter } from '../../shared/cards/card-filter';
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

  /** Refetches cards cached before OCG release info was stored (for the TCG-only badge). Never rejects. */
  ensureRegionInfo(ids: readonly string[]): Promise<void> {
    return this.load(ids.filter((id) => this.infoOf(id)?.ocgReleased === undefined));
  }

  /**
   * Cards whose English or German name contains text (YGOPRODeck fname, plain and with language=de),
   * at most `limit`, as canonical ids, English hits first. Name, image etc. then come from infoOf(id);
   * the cache keeps English names (exports need them) plus nameDe.
   * sort 'new' asks the API for the newest cards first. With a filter, text may be empty; the API pre-filters and filterParams/matchesFilter decide exactly.
   * Resolves [] when nothing matches; rejects only if both searches fail (network).
   */
  async search(text: string, limit = 20, filter?: CardFilter, sort?: 'new'): Promise<string[]> {
    const q = text.trim();
    const active = filter && isFilterActive(filter) ? filter : undefined;
    const { desc, ...narrow }: Record<string, string> = active ? filterParams(active) : {};
    // the API joins fname and desc with OR, so with a name only matchesFilter checks the text
    const extra = { ...narrow, ...(!q && desc && { desc }), ...(sort && { sort }) };
    // the TCG banlist is short enough to take whole
    const num = active?.ban.length ? undefined : limit;
    const [en, de] = await Promise.allSettled([this.searchApi(q, num, undefined, extra, active), q || desc ? this.searchApi(q, num, 'de', extra, active) : Promise.resolve([])]);
    if (en.status === 'rejected' && de.status === 'rejected') throw en.reason;
    const enCards = withoutPlaceholders(en.status === 'fulfilled' ? en.value : []);
    const deCards = withoutPlaceholders(de.status === 'fulfilled' ? de.value : []);
    const german = new Map(deCards.map((c) => [c.id, { nameDe: c.name, ...(c.desc && { descDe: c.desc }) }]));
    const enDesc = new Map(enCards.map((c) => [c.id, c.desc]));
    this.add(enCards, (c) => german.get(c.id));
    // German answers carry the English name in name_en; without it, fetch the English data by id
    this.add(deCards.filter((c) => c.name_en).map((c) => ({ ...c, name: c.name_en!, desc: enDesc.get(c.id) ?? c.desc })), (c) => german.get(c.id));
    const noEnglish = deCards.filter((c) => !c.name_en && !enCards.some((e) => e.id === c.id));
    if (noEnglish.length) {
      await this.load(noEnglish.map((c) => String(c.id)));
      this.cards.update((m) => {
        const next = { ...m };
        for (const c of noEnglish) if (next[String(c.id)]) next[String(c.id)] = { ...next[String(c.id)], ...german.get(c.id) };
        return next;
      });
    }
    this.storage.write(CARD_CACHE_KEY, this.cards());
    const ids = [...new Set([...enCards, ...deCards].map((c) => String(c.id)))];
    return (active ? ids.filter((id) => matchesFilter(this.infoOf(id), active)) : ids).slice(0, limit);
  }

  /**
   * limit undefined: every match (no num/offset). Skill cards are dropped, and with a filter the API only pre-filters,
   * so this reads page by page until `limit` cards are left or the API has no more.
   */
  private async searchApi(fname: string, limit: number | undefined, language?: 'de', extra: Record<string, string> = {}, filter?: CardFilter): Promise<ApiCard[]> {
    const out: ApiCard[] = [];
    for (let offset = 0; ; offset += limit ?? 0) {
      await this.throttle();
      const params: Record<string, string | number> = { ...extra, ...(fname && { fname }), ...(limit !== undefined && { num: limit, offset }), misc: 'yes', ...(language && { language }) };
      let data: ApiCard[];
      try {
        data = (await firstValueFrom(this.http.get<CardInfoResponse>(CARD_INFO_API, { params }))).data ?? [];
      } catch (e) {
        // the API answers 400 when no card matches, also past the last page
        if (e instanceof HttpErrorResponse && e.status === 400) return out;
        throw e;
      }
      // Skill cards only exist in Speed Duel; the API cannot leave them out
      const cards = data.filter((c) => c.frameType !== 'skill');
      out.push(...(filter ? cards.filter((c) => matchesFilter(toInfo(c, String(c.id), ''), filter)) : cards));
      if (limit === undefined) return out;
      if (data.length < limit || out.length >= limit) return out.slice(0, limit);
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
        if (card) this.cards.update((m) => ({ ...m, [id]: { ...toInfo(card, id, new Date().toISOString()), ...germanOf(m[id]) } }));
      }
    }
    this.storage.write(CARD_CACHE_KEY, this.cards());
  }

  /** English API cards into the cache; keeps a known German name and text unless germanFor gives them. */
  private add(cards: ApiCard[], germanFor: (c: ApiCard) => German | undefined = () => undefined): void {
    this.cards.update((m) => {
      const found: Record<string, CardInfo> = {};
      const at = new Date().toISOString();
      for (const c of cards) {
        for (const id of [String(c.id), ...(c.card_images ?? []).map((im) => String(im.id))]) {
          found[id] = { ...toInfo(c, id, at), ...germanOf(m[id]), ...germanFor(c) };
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

type German = Pick<CardInfo, 'nameDe' | 'descDe'>;

/** The German fields of a cached card, only those that are known. */
function germanOf(c: CardInfo | undefined): German {
  return { ...(c?.nameDe && { nameDe: c.nameDe }), ...(c?.descDe && { descDe: c.descDe }) };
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
    ocgReleased: isOcgReleased(c),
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
    linkmarkers: c.linkmarkers,
  };
}

/**
 * YGOPRODeck sometimes keeps an old placeholder entry (unofficial name, no Konami id) next to the official card,
 * e.g. "Teardrop the Rikka Empress" and "Teardrop the Rikka Sacred Queen". Drops a hit without konami_id
 * when another hit with konami_id has the same text, type, ATK and DEF.
 */
export function withoutPlaceholders(cards: ApiCard[]): ApiCard[] {
  const key = (c: ApiCard) => JSON.stringify([c.desc, c.type, c.atk, c.def]);
  const official = new Set(cards.filter((c) => c.desc && c.misc_info?.[0]?.konami_id).map(key));
  return cards.filter((c) => !c.desc || c.misc_info?.[0]?.konami_id || !official.has(key(c)));
}

/** undefined if the response has no misc_info (request without misc=yes). */
export function isTcgReleased(c: Pick<ApiCard, 'misc_info'>): boolean | undefined {
  const m = c.misc_info?.[0];
  return m ? !!m.formats?.includes('TCG') || !!m.tcg_date : undefined;
}

/** undefined if the response has no misc_info. */
export function isOcgReleased(c: Pick<ApiCard, 'misc_info'>): boolean | undefined {
  const m = c.misc_info?.[0];
  return m ? !!m.formats?.includes('OCG') || !!m.ocg_date : undefined;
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
        optPrice(c.cardmarketPriceEur) && optPrice(c.tcgplayerPriceUsd) && optStr(c.priceFetchedAt) && optStr(c.canonicalId) && optStr(c.nameDe) && optStr(c.desc) && optStr(c.descDe) &&
        optBool(c.tcgReleased) && optBool(c.ocgReleased) && optStr(c.banTcg);
    }),
  ) as Record<string, CardInfo>;
}
