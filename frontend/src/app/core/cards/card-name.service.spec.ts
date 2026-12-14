import { provideHttpClient } from '@angular/common/http';
import { EMPTY_FILTER } from '../../shared/cards/card-filter';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiCard } from './card.model';
import { API_MIN_GAP_MS, CARD_CACHE_KEY, CARD_INFO_API, CardNameService, PRICE_TTL_MS, isPriceFresh, isTcgReleased, parsePriceEur, withoutPlaceholders } from './card-name.service';

const img = (id: number) => ({
  id,
  image_url: `https://images.ygoprodeck.com/images/cards/${id}.jpg`,
  image_url_small: `https://images.ygoprodeck.com/images/cards_small/${id}.jpg`,
});
const api = (id: number, name: string, extra: Partial<ApiCard> = {}): ApiCard => ({
  id,
  name,
  type: 'Normal Monster',
  frameType: 'normal',
  card_images: [img(id)],
  ...extra,
});

describe('CardNameService', () => {
  let service: CardNameService;
  let http: HttpTestingController;

  const setup = (gapMs = 0) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_MIN_GAP_MS, useValue: gapMs }],
    });
    service = TestBed.inject(CardNameService);
    http = TestBed.inject(HttpTestingController);
  };

  /** lookup() awaits between requests, so wait until the next one is sent. */
  const next = async (ids: string): Promise<TestRequest> => {
    for (let i = 0; i < 50; i++) {
      const [req] = http.match((r) => r.url === CARD_INFO_API && r.params.get('id') === ids);
      if (req) return req;
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error(`no request for id=${ids}`);
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('stores effect text and stats, and fills them in for cached cards without them', async () => {
    localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '46986414': { name: 'Dark Magician', type: 'Normal Monster', frameType: 'normal', canonicalId: '46986414' } }));
    setup();
    const done = service.ensureDetails(['46986414']);
    (await next('46986414')).flush({ data: [api(46986414, 'Dark Magician', { desc: 'The ultimate wizard.', atk: 2500, def: 2100, level: 7, attribute: 'DARK', race: 'Spellcaster' })] });
    await done;
    expect(service.infoOf('46986414')).toMatchObject({ desc: 'The ultimate wizard.', atk: 2500, def: 2100, level: 7, attribute: 'DARK', race: 'Spellcaster' });
  });

  it('fetches name, type, frame and images in one request and caches them', async () => {
    setup();
    const done = service.lookup(['46986414', '14558127', '46986414']);
    (await next('46986414,14558127')).flush({
      data: [
        api(46986414, 'Dark Magician'),
        api(14558127, 'Ash Blossom & Joyous Spring', { type: 'Effect Monster', frameType: 'effect' }),
      ],
    });
    await done;
    expect(service.infoOf('46986414')).toEqual({
      name: 'Dark Magician',
      type: 'Normal Monster',
      frameType: 'normal',
      imageUrl: 'https://images.ygoprodeck.com/images/cards/46986414.jpg',
      imageUrlSmall: 'https://images.ygoprodeck.com/images/cards_small/46986414.jpg',
      cardmarketPriceEur: null,
      tcgplayerPriceUsd: null,
      priceFetchedAt: expect.any(String),
      canonicalId: '46986414',
    });
    expect(service.nameOf('14558127')).toBe('Ash Blossom & Joyous Spring');
    expect(service.infoOf('14558127')?.frameType).toBe('effect');
    expect(JSON.parse(localStorage.getItem(CARD_CACHE_KEY)!)['46986414'].type).toBe('Normal Monster');
  });

  it('gives each alternate artwork its own image', async () => {
    setup();
    const done = service.lookup(['1']);
    (await next('1')).flush({ data: [api(1, 'Dark Magician', { card_images: [img(1), img(11)] })] });
    await done;
    expect(service.infoOf('11')?.imageUrlSmall).toContain('/11.jpg');
    expect(service.infoOf('1')?.imageUrlSmall).toContain('/1.jpg');
  });

  it('retries one by one when the chunk request fails, keeping the requested artwork', async () => {
    setup();
    const done = service.lookup(['11', '404']);
    (await next('11,404')).flush({ error: 'not found' }, { status: 400, statusText: 'Bad Request' });
    (await next('11')).flush({ data: [api(1, 'Dark Magician', { card_images: [img(1), img(11)] })] });
    (await next('404')).flush({ error: 'not found' }, { status: 400, statusText: 'Bad Request' });
    await done;
    expect(service.infoOf('11')?.imageUrl).toContain('/11.jpg');
    expect(service.infoOf('404')).toBeUndefined();
  });

  it('copes with cards without images', async () => {
    setup();
    const done = service.lookup(['5']);
    (await next('5')).flush({ data: [api(5, 'X', { card_images: undefined })] });
    await done;
    expect(service.infoOf('5')).toMatchObject({ name: 'X', imageUrl: undefined });
  });

  it('splits into chunks of 40 and reports progress', async () => {
    setup();
    const ids = Array.from({ length: 45 }, (_, i) => String(i + 1));
    const progress: string[] = [];
    const done = service.lookup(ids, (d, t) => progress.push(`${d}/${t}`));
    (await next(ids.slice(0, 40).join(','))).flush({ data: ids.slice(0, 40).map((id) => api(+id, 'C' + id)) });
    (await next(ids.slice(40).join(','))).flush({ data: ids.slice(40).map((id) => api(+id, 'C' + id)) });
    await done;
    expect(progress).toEqual(['40/45', '45/45']);
    expect(service.nameOf('45')).toBe('C45');
  });

  it('spaces requests to stay under the API rate limit', async () => {
    setup(40);
    const done = service.lookup(['1', '2']);
    const t0 = Date.now();
    (await next('1,2')).flush({ error: 'x' }, { status: 400, statusText: 'Bad Request' });
    (await next('1')).flush({ data: [api(1, 'A')] });
    (await next('2')).flush({ data: [api(2, 'B')] });
    await done;
    expect(Date.now() - t0).toBeGreaterThanOrEqual(75); // 3 requests, 2 gaps of 40 ms (timer slack)
  });

  it('does not request cached cards', async () => {
    localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '1': { name: 'Dark Magician', type: 'Normal Monster', frameType: 'normal', canonicalId: '1' } }));
    setup();
    await service.lookup(['1']);
    expect(service.nameOf('1')).toBe('Dark Magician');
  });

  it('drops malformed cache entries and ignores a corrupt cache', () => {
    localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '1': 'Dark Magician', '2': { name: 'X' }, '3': null }));
    setup();
    expect(['1', '2', '3'].map(service.infoOf)).toEqual([undefined, undefined, undefined]);
    TestBed.resetTestingModule();
    localStorage.setItem(CARD_CACHE_KEY, '["x"]');
    setup();
    expect(service.infoOf('0')).toBeUndefined();
  });

  describe('canonical ids', () => {
    it('maps alternate artworks to the main passcode, unknown ids to themselves', async () => {
      setup();
      const done = service.lookup(['11']);
      (await next('11')).flush({ data: [api(1, 'Dark Magician', { card_images: [img(1), img(11)] })] });
      await done;
      expect(service.canonicalId('11')).toBe('1');
      expect(service.canonicalId('1')).toBe('1');
      expect(service.canonicalId('999')).toBe('999');
    });

    it('refetches cache entries from before canonical ids once', async () => {
      localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '11': { name: 'Dark Magician', type: 'Normal Monster', frameType: 'normal' } }));
      setup();
      expect(service.canonicalId('11')).toBe('11');
      const done = service.lookup(['11']);
      (await next('11')).flush({ data: [api(1, 'Dark Magician', { card_images: [img(1), img(11)] })] });
      await done;
      expect(service.canonicalId('11')).toBe('1');
      await service.lookup(['11']); // no second request (verify() would fail)
    });

    it('drops cache entries with a malformed canonical id', () => {
      localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '1': { name: 'X', type: 't', frameType: 'f', canonicalId: 1 } }));
      setup();
      expect(service.infoOf('1')).toBeUndefined();
    });
  });

  describe('search', () => {
    const searchReq = async (fname: string, language: string | null = null): Promise<TestRequest> => {
      for (let i = 0; i < 50; i++) {
        const [req] = http.match((r) => r.url === CARD_INFO_API && r.params.get('fname') === fname && r.params.get('language') === language);
        if (req) return req;
        await new Promise((r) => setTimeout(r, 5));
      }
      throw new Error(`no request for fname=${fname} language=${language}`);
    };
    const none = { error: 'No card matching your query was found' };
    const bad = { status: 400, statusText: 'Bad Request' };

    it('returns canonical ids, at most 20, and caches every artwork', async () => {
      setup();
      const p = service.search(' magician ');
      const req = await searchReq('magician');
      expect(req.request.params.get('num')).toBe('20');
      req.flush({ data: [api(1, 'Dark Magician', { card_images: [img(1), img(11)] }), api(2, 'Magician of Faith')] });
      (await searchReq('magician', 'de')).flush(none, bad);
      expect(await p).toEqual(['1', '2']);
      expect(service.canonicalId('11')).toBe('1');
      expect(JSON.parse(localStorage.getItem(CARD_CACHE_KEY)!)['2'].name).toBe('Magician of Faith');
    });

    it('drops an old placeholder entry when the official card is in the same results', async () => {
      setup();
      const same = { desc: '2 Level 10 Plant monsters', type: 'XYZ Monster', atk: 3200, def: 3200 };
      const p = service.search('Teardrop the Rikka');
      (await searchReq('Teardrop the Rikka')).flush({
        data: [
          api(101403041, 'Teardrop the Rikka Empress', { ...same, misc_info: [{ formats: ['OCG'] }] }),
          api(33779875, 'Teardrop the Rikka Queen', { desc: 'other', type: 'XYZ Monster', atk: 2800, def: 2800, misc_info: [{ konami_id: 15118 }] }),
          api(94078362, 'Teardrop the Rikka Sacred Queen', { ...same, misc_info: [{ formats: ['OCG'], konami_id: 23852 }] }),
        ],
      });
      (await searchReq('Teardrop the Rikka', 'de')).flush(none, bad);
      expect(await p).toEqual(['33779875', '94078362']);
    });

    it('keeps a card without konami_id when no official twin is there', () => {
      const lone = api(101403041, 'Teardrop the Rikka Empress', { desc: 'x', misc_info: [{ formats: ['OCG'] }] });
      const other = api(2, 'Other', { desc: 'y', misc_info: [{ konami_id: 1 }] });
      expect(withoutPlaceholders([lone, other])).toEqual([lone, other]);
    });

    it('finds German names, keeps the English name for exports and stores nameDe', async () => {
      setup();
      const p = service.search('Dunkler Magier');
      (await searchReq('Dunkler Magier')).flush(none, bad);
      (await searchReq('Dunkler Magier', 'de')).flush({
        data: [api(1, 'Dunkler Magier', { name_en: 'Dark Magician', card_images: [img(1), img(11)] })],
      });
      expect(await p).toEqual(['1']);
      expect(service.infoOf('11')).toMatchObject({ name: 'Dark Magician', nameDe: 'Dunkler Magier', canonicalId: '1' });
      expect(JSON.parse(localStorage.getItem(CARD_CACHE_KEY)!)['1'].nameDe).toBe('Dunkler Magier');
    });

    it('merges English and German hits by id, English first, at most 20', async () => {
      setup();
      const p = service.search('magi');
      (await searchReq('magi')).flush({ data: [api(1, 'Dark Magician'), ...Array.from({ length: 18 }, (_, i) => api(100 + i, 'M' + i))] });
      (await searchReq('magi', 'de')).flush({
        data: [api(1, 'Dunkler Magier', { name_en: 'Dark Magician' }), api(7, 'Magierin', { name_en: 'Magician Girl' }), api(8, 'Mehr', { name_en: 'More' })],
      });
      const ids = await p;
      expect(ids).toHaveLength(20);
      expect(ids.slice(0, 2)).toEqual(['1', '100']);
      expect(ids.at(-1)).toBe('7');
      expect(service.infoOf('1')).toMatchObject({ name: 'Dark Magician', nameDe: 'Dunkler Magier' });
    });

    it('fetches English data by id when a German hit has no name_en', async () => {
      setup();
      const p = service.search('Topf');
      (await searchReq('Topf')).flush(none, bad);
      (await searchReq('Topf', 'de')).flush({ data: [api(5, 'Topf der Gier')] });
      (await next('5')).flush({ data: [api(5, 'Pot of Greed')] });
      expect(await p).toEqual(['5']);
      expect(service.infoOf('5')).toMatchObject({ name: 'Pot of Greed', nameDe: 'Topf der Gier' });
    });

    it('keeps a known German name when English data is refetched', async () => {
      localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '1': { name: 'Dark Magician', type: 't', frameType: 'normal', nameDe: 'Dunkler Magier' } }));
      setup();
      const done = service.lookup(['1']);
      (await next('1')).flush({ data: [api(1, 'Dark Magician')] });
      await done;
      expect(service.infoOf('1')?.nameDe).toBe('Dunkler Magier');
    });

    it('gives [] when nothing matches; rejects only when both searches fail', async () => {
      setup();
      const empty = service.search('zzzz');
      (await searchReq('zzzz')).flush(none, bad);
      (await searchReq('zzzz', 'de')).flush(none, bad);
      expect(await empty).toEqual([]);
      const half = service.search('dark');
      (await searchReq('dark')).error(new ProgressEvent('error'));
      (await searchReq('dark', 'de')).flush({ data: [api(1, 'Dunkler Magier', { name_en: 'Dark Magician' })] });
      expect(await half).toEqual(['1']);
      const offline = service.search('xyz');
      (await searchReq('xyz')).error(new ProgressEvent('error'));
      (await searchReq('xyz', 'de')).error(new ProgressEvent('error'));
      await expect(offline).rejects.toBeTruthy();
    });

    it('searches by filter without a name: API pre-filter, exact check after, whole banlist', async () => {
      setup();
      const filter = { ...EMPTY_FILTER, kinds: ['spell' as const], ban: ['Limited'] };
      const res = service.search('', 300, filter);
      let req: TestRequest | undefined;
      for (let i = 0; i < 50 && !req; i++) {
        [req] = http.match((r) => r.url === CARD_INFO_API && r.params.get('banlist') === 'tcg');
        if (!req) await new Promise((r) => setTimeout(r, 5));
      }
      expect(req!.request.params.get('fname')).toBeNull();
      expect(req!.request.params.get('num')).toBeNull();
      expect(req!.request.params.get('type')).toBe('Spell Card');
      req!.flush({ data: [
        api(1, 'Called by the Grave', { type: 'Spell Card', banlist_info: { ban_tcg: 'Limited' } }),
        api(2, 'Pot of Greed', { type: 'Spell Card', banlist_info: { ban_tcg: 'Forbidden' } }),
      ] });
      expect(await res).toEqual(['1']);
    });

    const descReq = async (desc: string | null, language: string | null) => {
      for (let i = 0; i < 50; i++) {
        const [req] = http.match((r) => r.params.get('desc') === desc && r.params.get('language') === language);
        if (req) return req;
        await new Promise((r) => setTimeout(r, 5));
      }
      throw new Error(`no request for desc=${desc} language=${language}`);
    };

    it('searches the description in English and German without a name, and keeps both texts', async () => {
      setup();
      const res = service.search('', 300, { ...EMPTY_FILTER, text: 'monster' });
      (await descReq('monster', null)).flush({ data: [api(1, 'A', { desc: 'Target 1 monster.' })] });
      (await descReq('monster', 'de')).flush({ data: [api(1, 'A-de', { name_en: 'A', desc: 'Wähle 1 Monster.' }), api(2, 'B-de', { name_en: 'B', desc: 'Dieses Monster.' })] });
      expect(await res).toEqual(['1', '2']);
      expect(service.infoOf('1')).toMatchObject({ desc: 'Target 1 monster.', descDe: 'Wähle 1 Monster.' });
    });

    it('does not send the description next to a name (the API would OR them) but checks it', async () => {
      setup();
      const res = service.search('dragon', 300, { ...EMPTY_FILTER, text: 'banish' });
      const req = await descReq(null, null);
      expect(req.request.params.get('fname')).toBe('dragon');
      req.flush({ data: [api(1, 'Dragon A', { desc: 'Banish 1 card.' }), api(2, 'Dragon B', { desc: 'Draw 1 card.' })] });
      (await descReq(null, 'de')).flush(none, bad);
      expect(await res).toEqual(['1']);
    });

    const page = async (offset: string) => {
      for (let i = 0; i < 50; i++) {
        const [req] = http.match((r) => r.url === CARD_INFO_API && r.params.get('offset') === offset);
        if (req) return req;
        await new Promise((r) => setTimeout(r, 5));
      }
      throw new Error('no request for offset ' + offset);
    };
    const monster = (id: number, atk: number) => api(id, 'M' + id, { type: 'Effect Monster', atk });

    it('reads further pages until enough cards pass the exact check, and caches only those', async () => {
      setup();
      const res = service.search('', 2, { ...EMPTY_FILTER, atk: { min: 2000, max: 2500 } });
      (await page('0')).flush({ data: [monster(1, 3000), monster(2, 2000)] });
      (await page('2')).flush({ data: [monster(3, 2800), monster(4, 2900)] });
      (await page('4')).flush({ data: [monster(5, 2500)] });
      expect(await res).toEqual(['2', '5']);
      expect(service.infoOf('1')).toBeUndefined();
    });

    it('leaves out Skill cards and fills the page with the next hits, with and without a filter', async () => {
      setup();
      const skill = (id: number) => api(id, 'Skill ' + id, { type: 'Skill Card', frameType: 'skill', desc: 'draw' });
      const card = (id: number) => api(id, 'Card ' + id, { desc: 'draw' });
      for (const [text, filter] of [['yugi', undefined], ['', { ...EMPTY_FILTER, text: 'draw' }]] as const) {
        const res = service.search(text, 2, filter);
        const of = async (offset: string, language: string | null) => {
          for (let i = 0; i < 50; i++) {
            const [req] = http.match((r) => r.params.get('offset') === offset && r.params.get('language') === language);
            if (req) return req;
            await new Promise((r) => setTimeout(r, 5));
          }
          throw new Error(`no request for offset=${offset} language=${language}`);
        };
        (await of('0', 'de')).flush(none, bad);
        (await of('0', null)).flush({ data: [skill(1), card(2)] });
        (await of('2', null)).flush({ data: [card(3), card(4)] });
        expect(await res).toEqual(['2', '3']);
      }
    });

    it('keeps the hits when the page after the last one answers 400', async () => {
      setup();
      const res = service.search('', 2, { ...EMPTY_FILTER, atk: { min: 2000, max: 2500 } });
      (await page('0')).flush({ data: [monster(1, 3000), monster(2, 2000)] });
      (await page('2')).flush(none, bad);
      expect(await res).toEqual(['2']);
    });

    it('drops cache entries with a malformed German name', () => {
      localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '1': { name: 'X', type: 't', frameType: 'f', nameDe: 3 } }));
      setup();
      expect(service.infoOf('1')).toBeUndefined();
    });
  });

  describe('prices', () => {
    const priced = (id: number, eur: string) => api(id, 'C' + id, { card_prices: [{ cardmarket_price: eur }] });
    const cached = (ageMs: number, extra: object = {}) => ({
      name: 'X', type: 'Normal Monster', frameType: 'normal', cardmarketPriceEur: 1.5, tcgplayerPriceUsd: 2, tcgReleased: true,
      priceFetchedAt: new Date(Date.now() - ageMs).toISOString(), ...extra,
    });

    it('reads the TCGplayer dollar price from the same request', async () => {
      setup();
      const done = service.lookup(['1']);
      (await next('1')).flush({ data: [api(1, 'Squeeze', { card_prices: [{ cardmarket_price: '0.50', tcgplayer_price: '13.43' }] })] });
      await done;
      expect(service.infoOf('1')).toMatchObject({ cardmarketPriceEur: 0.5, tcgplayerPriceUsd: 13.43 });
    });

    it('reads the Cardmarket price from the same request', async () => {
      setup();
      const done = service.lookup(['1', '2']);
      (await next('1,2')).flush({ data: [priced(1, '0.25'), priced(2, '0.00')] });
      await done;
      expect(service.infoOf('1')?.cardmarketPriceEur).toBe(0.25);
      expect(service.infoOf('2')?.cardmarketPriceEur).toBeNull();
      expect(Date.parse(service.infoOf('1')!.priceFetchedAt!)).toBeGreaterThan(Date.now() - 5000);
    });

    it('refetches only expired or missing prices, bundled in one request', async () => {
      localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({
        '1': cached(1000),
        '2': cached(PRICE_TTL_MS + 1000),
        '3': { name: 'Old', type: 'Normal Monster', frameType: 'normal' }, // cache from before prices
      }));
      setup();
      const done = service.refreshPrices(['1', '2', '3', '4']);
      (await next('2,3,4')).flush({ data: [priced(2, '3.10'), priced(3, '0.10'), priced(4, '12.00')] });
      await done;
      expect(['1', '2', '3', '4'].map((id) => service.infoOf(id)?.cardmarketPriceEur)).toEqual([1.5, 3.1, 0.1, 12]);
      expect(JSON.parse(localStorage.getItem(CARD_CACHE_KEY)!)['4'].cardmarketPriceEur).toBe(12);
    });

    it('sends nothing when all prices are fresh, everything with force', async () => {
      localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '1': cached(1000), '2': cached(2000) }));
      setup();
      await service.refreshPrices(['1', '2']);
      const done = service.refreshPrices(['1', '2'], true);
      (await next('1,2')).flush({ data: [priced(1, '2.00'), priced(2, '1.00')] });
      await done;
      expect(service.infoOf('1')?.cardmarketPriceEur).toBe(2);
    });

    it('bundles a big refresh into chunks of 40, never one request per card', async () => {
      setup();
      const ids = Array.from({ length: 45 }, (_, i) => String(i + 1));
      const done = service.refreshPrices(ids);
      (await next(ids.slice(0, 40).join(','))).flush({ data: ids.slice(0, 40).map((id) => priced(+id, '1.00')) });
      (await next(ids.slice(40).join(','))).flush({ data: ids.slice(40).map((id) => priced(+id, '1.00')) });
      await done;
      expect(service.infoOf('45')?.cardmarketPriceEur).toBe(1);
    });

    it('parses prices', () => {
      expect(parsePriceEur('0.25')).toBe(0.25);
      expect(parsePriceEur('12.5')).toBe(12.5);
      for (const raw of ['0.00', '', ' ', 'abc', undefined, null, 0.25, '-1']) expect(parsePriceEur(raw)).toBeNull();
    });

    it('treats prices older than 24 h, or without a date, as expired', () => {
      const now = Date.parse('2026-12-11T12:00:00Z');
      const at = (iso?: string) => ({ name: 'X', type: 't', frameType: 'f', priceFetchedAt: iso });
      expect(isPriceFresh(at('2026-12-11T00:00:00Z'), now)).toBe(true);
      expect(isPriceFresh(at('2026-12-10T12:00:00Z'), now)).toBe(false);
      expect(isPriceFresh(at(undefined), now)).toBe(false);
      expect(isPriceFresh(at('junk'), now)).toBe(false);
      expect(isPriceFresh(undefined, now)).toBe(false);
    });

    it('drops cache entries with a malformed price', () => {
      localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '1': cached(0, { cardmarketPriceEur: '1.5' }), '2': cached(0) }));
      setup();
      expect(service.infoOf('1')).toBeUndefined();
      expect(service.infoOf('2')?.cardmarketPriceEur).toBe(1.5);
    });
  });

  describe('TCG legality', () => {
    it('reads TCG release and banlist from the same request (misc=yes)', async () => {
      setup();
      const done = service.lookup(['1', '2']);
      const req = await next('1,2');
      expect(req.request.params.get('misc')).toBe('yes');
      req.flush({
        data: [
          api(1, 'Pot of Greed', { misc_info: [{ formats: ['TCG', 'OCG'], tcg_date: '2002-03-08' }], banlist_info: { ban_tcg: 'Forbidden' } }),
          api(2, 'OCG Only', { misc_info: [{ formats: ['OCG'] }] }),
        ],
      });
      await done;
      expect(service.infoOf('1')).toMatchObject({ tcgReleased: true, banTcg: 'Forbidden' });
      expect(service.infoOf('2')).toMatchObject({ tcgReleased: false, banTcg: undefined });
    });

    it('decides TCG release from formats or tcg_date', () => {
      expect(isTcgReleased({ misc_info: [{ formats: ['TCG'] }] })).toBe(true);
      expect(isTcgReleased({ misc_info: [{ formats: ['OCG'], tcg_date: '2024-01-01' }] })).toBe(true);
      expect(isTcgReleased({ misc_info: [{ formats: ['OCG'] }] })).toBe(false);
      expect(isTcgReleased({})).toBeUndefined();
    });

    it('refetches fresh prices that lack TCG info (caches from before)', async () => {
      const fresh = { name: 'X', type: 't', frameType: 'f', cardmarketPriceEur: 1, priceFetchedAt: new Date().toISOString() };
      localStorage.setItem(CARD_CACHE_KEY, JSON.stringify({ '1': fresh, '2': { ...fresh, tcgReleased: true, tcgplayerPriceUsd: null } }));
      setup();
      const done = service.refreshPrices(['1', '2']);
      (await next('1')).flush({ data: [api(1, 'X', { misc_info: [{ formats: ['TCG'] }] })] });
      await done;
      expect(service.infoOf('1')?.tcgReleased).toBe(true);
    });
  });
});
