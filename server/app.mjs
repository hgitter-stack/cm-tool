import fs from 'node:fs';
import path from 'node:path';
import { HttpError } from './store.mjs';

export const API_VERSION = 1;
const MAX_BODY = 20 * 1024 * 1024;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/**
 * The request handler: JSON API under /api, the built app for everything else.
 *
 *   GET  /api/health                      server is there, plus version and data folder
 *   GET  /api/<area>                      all items (areas: see collections.mjs)
 *   PUT  /api/<area>                      replace all items
 *   GET/PUT/DELETE /api/<area>/<id>       one item
 *   GET  /api/backup                      current state as a full backup (download)
 *   POST /api/backup/restore              restore a full backup from the body
 *   GET  /api/backups                     list of automatic backups
 *   GET  /api/backups/<name>              one backup (download)
 *   POST /api/backups/<name>/restore      restore that backup
 *
 * The same paths can later be served by an online backend with login.
 *
 * @param {{ store: import('./store.mjs').DataStore, staticDir?: string | null }} opts
 */
export function createHandler({ store, staticDir = null }) {
  return async (req, res) => {
    try {
      // Only this computer may talk to us: a foreign Host header means DNS rebinding from some web page.
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw new HttpError(403, 'Nur lokal erreichbar');
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        await api(store, req, res, url);
      } else {
        serveStatic(staticDir, req, res, url);
      }
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      sendJson(res, status, { error: e instanceof HttpError ? e.message : 'Interner Fehler' });
    }
  };
}

async function api(store, req, res, url) {
  const parts = url.pathname.split('/').slice(2).map(decodeURIComponent);
  const m = req.method;
  const [a, b, c] = parts;
  if (a === 'health' && parts.length === 1 && m === 'GET') {
    return sendJson(res, 200, { app: 'cm-tool', api: API_VERSION, dataDir: store.dir, empty: store.isEmpty() });
  }
  if (a === 'backup') {
    if (parts.length === 1 && m === 'GET') return sendJson(res, 200, store.snapshot(), attachment('cm-tool-sicherung'));
    if (b === 'restore' && parts.length === 2 && m === 'POST') return sendJson(res, 200, counts(store.restore(await readJson(req))));
  }
  if (a === 'backups') {
    if (parts.length === 1 && m === 'GET') return sendJson(res, 200, store.listBackups());
    if (parts.length === 2 && m === 'GET') return sendJson(res, 200, store.readBackup(b), attachment(b.replace(/\.json$/, '')));
    if (c === 'restore' && parts.length === 3 && m === 'POST') return sendJson(res, 200, counts(store.restore(store.readBackup(b))));
  }
  if (a && parts.length === 1) {
    if (m === 'GET') return sendJson(res, 200, store.list(a));
    if (m === 'PUT') {
      store.replaceAll(a, await readJson(req));
      return noContent(res);
    }
  }
  if (a && b && parts.length === 2) {
    if (m === 'GET') {
      const item = store.get(a, b);
      if (item === undefined) throw new HttpError(404, 'Nicht gefunden');
      return sendJson(res, 200, item);
    }
    if (m === 'PUT') {
      store.put(a, b, await readJson(req));
      return noContent(res);
    }
    if (m === 'DELETE') {
      store.remove(a, b);
      return noContent(res);
    }
  }
  throw new HttpError(404, 'Unbekannte Adresse');
}

const counts = ({ data }) => ({ restored: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])) });

function attachment(base) {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const name = base.startsWith('cm-tool') ? `${base}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : `cm-tool-${base}`;
  return { 'Content-Disposition': `attachment; filename="${name}.json"` };
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Zu groß');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Kein gültiges JSON');
  }
}

function sendJson(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store', ...headers });
  res.end(text);
}

function noContent(res) {
  res.writeHead(204, { 'Cache-Control': 'no-store' });
  res.end();
}

function serveStatic(dir, req, res, url) {
  if (!dir) throw new HttpError(404, 'Die App ist nicht gebaut. Bitte "npm start" im cm-tool-Ordner benutzen.');
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Nicht erlaubt');
  const rel = path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  let file = path.join(dir, rel);
  if (!file.startsWith(dir)) throw new HttpError(404, 'Nicht gefunden');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // app routes like /decks/123 are handled by Angular; missing assets stay 404
    if (path.extname(rel)) throw new HttpError(404, 'Nicht gefunden');
    file = path.join(dir, 'index.html');
  }
  const ext = path.extname(file);
  // hashed bundles never change; index.html and the service worker must always be fresh
  const immutable = /-[A-Za-z0-9_]{8}\.(js|css)$/.test(path.basename(file));
  res.writeHead(200, {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}
