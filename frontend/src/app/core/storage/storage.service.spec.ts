import { TestBed } from '@angular/core/testing';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  let storage: StorageService;
  beforeEach(() => {
    localStorage.clear();
    storage = TestBed.inject(StorageService);
  });

  it('round-trips JSON', () => {
    storage.write('k', { a: 1 });
    expect(storage.read('k')).toEqual({ a: 1 });
  });

  it('returns undefined for missing keys and invalid JSON', () => {
    expect(storage.read('nope')).toBeUndefined();
    localStorage.setItem('bad', '{');
    expect(storage.read('bad')).toBeUndefined();
  });

  it('reads and writes through the server once useServer was called, keeping caches local', () => {
    const sent: [string, unknown][] = [];
    storage.useServer(new Map<string, unknown>([['cmTheme', 'light']]), (k, v) => sent.push([k, v]));
    expect(storage.read('cmTheme')).toBe('light');
    storage.write('cmTheme', 'light'); // unchanged: not sent
    storage.write('cmTheme', 'dark');
    storage.write('cmCardInfo', { a: 1 });
    storage.remove('cmTheme');
    expect(sent).toEqual([['cmTheme', 'dark'], ['cmTheme', undefined]]);
    expect(storage.read('cmTheme')).toBeUndefined();
    expect(storage.read('cmCardInfo')).toEqual({ a: 1 });
  });

  it('hands out copies of server values', () => {
    storage.useServer(new Map<string, unknown>([['cmX', { list: [1] }]]), () => undefined);
    (storage.read('cmX') as { list: number[] }).list.push(2);
    expect(storage.read('cmX')).toEqual({ list: [1] });
  });
});
