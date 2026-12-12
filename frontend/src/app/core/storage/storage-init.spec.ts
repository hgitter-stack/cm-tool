import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { DECK_REPOSITORY } from './deck-repository';
import { HttpDeckRepository } from './http-deck-repository';
import { HttpWantsListRepository } from './http-wants-list-repository';
import { WANTS_LIST_REPOSITORY } from './wants-list-repository';
import { IndexedDbDeckRepository } from './indexeddb-deck-repository';
import { MIGRATED_KEY, initStorage } from './storage-init';
import { StorageModeService } from './storage-mode.service';
import { StorageService } from './storage.service';

type Handler = (method: string, path: string, body: unknown) => { status: number; body?: unknown };

/** A fake data server behind fetch; records every call. */
function fakeServer(handle: Handler) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ method, path: url, body });
    const r = handle(method, url, body);
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status });
  });
  return calls;
}

const health = { app: 'cm-tool', api: 1, dataDir: '/x/data', empty: true };
const run = () => TestBed.runInInjectionContext(() => initStorage());

describe('initStorage', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('stays in the browser when there is no server', async () => {
    fakeServer(() => ({ status: 404 }));
    await run();
    expect(TestBed.inject(StorageModeService).mode()).toBe('browser');
    expect(TestBed.inject(DECK_REPOSITORY)).toBeInstanceOf(IndexedDbDeckRepository);
  });

  it('stays in the browser when ng serve answers with index.html', async () => {
    vi.stubGlobal('fetch', async () => new Response('<!doctype html>', { status: 200 }));
    await run();
    expect(TestBed.inject(StorageModeService).mode()).toBe('browser');
  });

  it('uses the server and copies this browser’s settings once', async () => {
    localStorage.setItem('cmTheme', '"light"');
    localStorage.setItem('cmCardInfo', '{}');
    const calls = fakeServer((m, p) => {
      if (p === '/api/health') return { status: 200, body: health };
      if (m === 'GET') return { status: 200, body: [] };
      return { status: 204 };
    });
    await run();
    expect(TestBed.inject(StorageModeService).mode()).toBe('server');
    expect(TestBed.inject(DECK_REPOSITORY)).toBeInstanceOf(HttpDeckRepository);
    expect(TestBed.inject(WANTS_LIST_REPOSITORY)).toBeInstanceOf(HttpWantsListRepository);
    expect(calls.map((c) => c.path)).toContain('/api/wants-lists');
    const puts = calls.filter((c) => c.method === 'PUT').map((c) => c.path);
    expect(puts).toContain('/api/state/cmTheme');
    expect(puts).toContain(`/api/state/${MIGRATED_KEY}`);
    expect(puts).not.toContain('/api/state/cmCardInfo');
    expect(TestBed.inject(StorageService).read('cmTheme')).toBe('light');
  });

  it('does not copy again once the server says it has', async () => {
    const calls = fakeServer((m, p) => {
      if (p === '/api/health') return { status: 200, body: health };
      if (p === '/api/state') return { status: 200, body: [{ key: MIGRATED_KEY, value: {} }, { key: 'cmTheme', value: 'dark' }] };
      return { status: 200, body: [] };
    });
    localStorage.setItem('cmTheme', '"light"');
    await run();
    expect(calls.map((c) => c.path)).toEqual(['/api/health', '/api/state']);
    expect(TestBed.inject(StorageService).read('cmTheme')).toBe('dark');
  });
});
