import { TestBed } from '@angular/core/testing';
import { StorageModeService } from '../../core/storage/storage-mode.service';
import { DataPage } from './data.page';

describe('DataPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('warns that data only lives in this browser without the server', async () => {
    const f = TestBed.createComponent(DataPage);
    await f.whenStable();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Deine Daten liegen gerade nur in diesem Browser.');
  });

  it('shows the data folder and the automatic backups, and asks before restoring', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      calls.push(`${init.method ?? 'GET'} ${url}`);
      const body = url === '/api/backups' ? [{ name: 'latest.json', size: 2048, modifiedAt: '2026-12-11T19:00:00Z' }] : { restored: {} };
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal('location', { reload: () => undefined });
    TestBed.inject(StorageModeService).server.set({ app: 'cm-tool', api: 1, dataDir: '/Users/x/cm-tool/data', empty: false });
    const f = TestBed.createComponent(DataPage);
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('.path')?.textContent).toBe('/Users/x/cm-tool/data');
    expect(el.querySelector('.backups .name')?.textContent).toBe('Neuester Stand (nach jeder Änderung)');
    const button = (t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(t)) as HTMLButtonElement;
    button('Wiederherstellen').click();
    await f.whenStable();
    expect(calls).toEqual(['GET /api/backups']);
    button('Ja, wiederherstellen').click();
    await f.whenStable();
    expect(calls).toContain('POST /api/backups/latest.json/restore');
    expect(el.querySelector('.status')?.textContent).toContain('Wiederhergestellt');
  });
});
