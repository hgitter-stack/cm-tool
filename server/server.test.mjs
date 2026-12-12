import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createHandler } from './app.mjs';
import { DataStore, KEEP_DAYS } from './store.mjs';

const deck = (id, name = id) => ({
  id, name, tags: [], main: ['1'], extra: [], side: [],
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 1,
});
const entry = (cardId, count = 1) => ({ cardId, count, addedAt: 'x', updatedAt: 'x' });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cm-tool-'));
const at = (iso) => () => new Date(iso);

describe('DataStore', () => {
  it('keeps data across restarts', () => {
    const dir = tmp();
    const s = new DataStore({ dir, latestDelayMs: 0 }).init();
    s.put('decks', 'a', deck('a'));
    s.put('collection', '5', entry('5', 2));
    s.put('state', 'cmTheme', { key: 'cmTheme', value: 'light' });
    const again = new DataStore({ dir }).init();
    assert.deepEqual(again.list('decks'), [deck('a')]);
    assert.deepEqual(again.get('collection', '5'), entry('5', 2));
    assert.equal(again.get('state', 'cmTheme').value, 'light');
  });

  it('stores wants lists and rejects broken ones', () => {
    const dir = tmp();
    const s = new DataStore({ dir, latestDelayMs: 0 }).init();
    const list = {
      id: 'w', name: 'W', items: [{ cardId: '1', qty: 3, checked: 1, done: 1, manual: false }],
      source: { deckName: 'D', main: ['1'], extra: [], side: [], mode: 'missing', sections: ['main'] },
      createdAt: 'x', updatedAt: 'x', schemaVersion: 1,
    };
    s.put('wants-lists', 'w', list);
    assert.deepEqual(new DataStore({ dir }).init().get('wants-lists', 'w'), list);
    const bad = (items) => ({ ...list, items });
    assert.throws(() => s.put('wants-lists', 'w', bad([{ cardId: '1', qty: 1, checked: 1, done: 1, manual: false }])), /Ungültige Wants-Liste/);
    assert.throws(() => s.put('wants-lists', 'w', { ...list, source: { ...list.source, mode: 'x' } }), /Ungültige Wants-Liste/);
  });

  it('rejects broken items and keys that do not match', () => {
    const s = new DataStore({ dir: tmp() }).init();
    assert.throws(() => s.put('decks', 'a', { id: 'a' }), /Ungültiges Deck/);
    assert.throws(() => s.put('decks', 'b', deck('a')), /passt nicht/);
    assert.throws(() => s.put('collection', '1', entry('1', 0)), /Ungültig/);
    assert.throws(() => s.list('nope'), /Unbekannter Bereich/);
  });

  it('refuses to start over a broken data file', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'decks.json'), '{kaputt');
    assert.throws(() => new DataStore({ dir }).init(), /beschädigt/);
    assert.equal(fs.readFileSync(path.join(dir, 'decks.json'), 'utf8'), '{kaputt');
  });

  it('writes latest.json after changes and a daily backup with the state before the first change of the day', () => {
    const dir = tmp();
    let now = '2026-12-10T10:00:00';
    const s = new DataStore({ dir, now: () => new Date(now), latestDelayMs: 0 }).init();
    s.put('decks', 'a', deck('a'));
    now = '2026-12-11T09:00:00';
    s.put('decks', 'b', deck('b'));
    s.remove('decks', 'a');
    const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, 'backups', f), 'utf8'));
    assert.deepEqual(read('latest.json').data.decks.map((d) => d.id), ['b']);
    assert.deepEqual(read('backup-2026-12-11.json').data.decks.map((d) => d.id), ['a']);
  });

  it(`deletes daily backups older than ${KEEP_DAYS} days and keeps the rest`, () => {
    const dir = tmp();
    fs.mkdirSync(path.join(dir, 'backups'));
    for (const f of ['backup-2026-11-01.json', 'backup-2026-11-20.json', 'notiz.txt']) fs.writeFileSync(path.join(dir, 'backups', f), '{}');
    new DataStore({ dir, now: at('2026-12-11T12:00:00') }).init();
    assert.deepEqual(fs.readdirSync(path.join(dir, 'backups')).sort(), ['backup-2026-11-20.json', 'notiz.txt']);
  });

  it('restores a backup after saving a safety copy, leaving areas the backup lacks alone', () => {
    const dir = tmp();
    const s = new DataStore({ dir, now: at('2026-12-11T12:00:00'), latestDelayMs: 0 }).init();
    s.put('decks', 'a', deck('a'));
    s.put('collection', '1', entry('1'));
    const backup = { app: 'cm-tool', kind: 'full-backup', version: 1, data: { decks: [deck('z')], future: [1] } };
    assert.deepEqual(s.restore(backup).data, { decks: [deck('z')] });
    assert.deepEqual(s.list('decks'), [deck('z')]);
    assert.deepEqual(s.list('collection'), [entry('1')]);
    const copy = s.listBackups().find((b) => b.name.startsWith('vor-wiederherstellung-'));
    assert.deepEqual(s.readBackup(copy.name).data.decks, [deck('a')]);
    assert.throws(() => s.restore({ ...backup, data: { decks: [{ id: 1 }] } }), /Eintrag 1/);
    assert.throws(() => s.restore({ ...backup, version: 2 }), /Version 2/);
    assert.throws(() => s.readBackup('../decks.json'), /Unbekannte Sicherung/);
  });
});

describe('HTTP API', () => {
  let server, base, dir, staticDir;
  before(async () => {
    dir = tmp();
    staticDir = tmp();
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<app-root>');
    fs.writeFileSync(path.join(staticDir, 'main-ABCDEFGH.js'), 'x');
    const store = new DataStore({ dir, latestDelayMs: 0 }).init();
    server = http.createServer(createHandler({ store, staticDir }));
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  const call = (p, method = 'GET', body) =>
    fetch(base + p, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'content-type': 'application/json' } });

  it('reports health', async () => {
    const h = await (await call('/api/health')).json();
    assert.equal(h.app, 'cm-tool');
    assert.equal(h.empty, true);
  });

  it('saves, lists, gets and deletes items', async () => {
    assert.equal((await call('/api/decks/a', 'PUT', deck('a'))).status, 204);
    assert.deepEqual(await (await call('/api/decks')).json(), [deck('a')]);
    assert.deepEqual(await (await call('/api/decks/a')).json(), deck('a'));
    assert.equal((await call('/api/decks/a', 'DELETE')).status, 204);
    assert.equal((await call('/api/decks/a')).status, 404);
    assert.equal((await call('/api/collection', 'PUT', [entry('1'), entry('2', 3)])).status, 204);
    assert.equal((await (await call('/api/collection')).json()).length, 2);
    assert.equal((await call('/api/state/cm%3Ax', 'PUT', { key: 'cm:x', value: [1] })).status, 204);
    assert.deepEqual((await (await call('/api/state/cm:x')).json()).value, [1]);
  });

  it('answers errors as JSON', async () => {
    const r = await call('/api/decks/b', 'PUT', { id: 'b' });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /Ungültiges Deck/);
    assert.equal((await call('/api/nope')).status, 404);
  });

  it('offers a full backup, lists automatic ones and restores', async () => {
    await call('/api/decks/k', 'PUT', deck('k'));
    const full = await call('/api/backup');
    assert.match(full.headers.get('content-disposition'), /cm-tool-sicherung-\d{4}/);
    const backup = await full.json();
    assert.equal(backup.kind, 'full-backup');
    const names = (await (await call('/api/backups')).json()).map((b) => b.name);
    assert.ok(names.includes('latest.json'));
    await call('/api/decks/k', 'DELETE');
    const r = await call('/api/backup/restore', 'POST', backup);
    assert.equal((await r.json()).restored.decks, 1);
    assert.equal((await call('/api/decks/k')).status, 200);
    assert.equal((await call('/api/backups/latest.json/restore', 'POST')).status, 200);
  });

  it('serves the app, with index.html for app routes and 404 for missing files', async () => {
    assert.equal(await (await call('/decks/123')).text(), '<app-root>');
    assert.match((await call('/main-ABCDEFGH.js')).headers.get('cache-control'), /immutable/);
    assert.equal((await call('/missing.js')).status, 404);
    assert.equal(await (await call('/..%2F..%2Fetc%2Fpasswd')).text(), '<app-root>'); // never leaves the app folder
  });

  it('refuses requests for a foreign host name', async () => {
    const status = await new Promise((resolve) => {
      http.get(base + '/api/health', { headers: { host: 'evil.example' } }, (res) => resolve(res.statusCode));
    });
    assert.equal(status, 403);
  });
});
