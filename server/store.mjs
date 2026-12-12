import fs from 'node:fs';
import path from 'node:path';
import { COLLECTIONS, byName } from './collections.mjs';

export const BACKUP_FORMAT = { app: 'cm-tool', kind: 'full-backup', version: 1 };
/** Daily backups older than this are deleted. */
export const KEEP_DAYS = 30;
/** Safety copies made before a restore; only the newest are kept. */
export const KEEP_RESTORE_COPIES = 10;
const BACKUP_NAME = /^(latest|backup-\d{4}-\d{2}-\d{2}|vor-wiederherstellung-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})\.json$/;

const pad = (n) => String(n).padStart(2, '0');
/** Local date, so "today" matches the user's day. */
export const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const stamp = (d) => `${day(d)}T${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;

/** Writes a temp file and renames it, so a crash never leaves half a file. */
function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * All data as JSON files in one folder, plus automatic backups in <dir>/backups:
 * latest.json after every change (bundled), backup-YYYY-MM-DD.json with the state at the start of each day
 * (kept KEEP_DAYS days), and a safety copy before every restore.
 */
export class DataStore {
  /** @param {{ dir: string, now?: () => Date, latestDelayMs?: number }} opts */
  constructor({ dir, now = () => new Date(), latestDelayMs = 2000 }) {
    this.dir = dir;
    this.backupDir = path.join(dir, 'backups');
    this.now = now;
    this.latestDelayMs = latestDelayMs;
    /** @type {Map<string, Map<string, any>>} */
    this.data = new Map();
    this.latestTimer = null;
  }

  init() {
    fs.mkdirSync(this.backupDir, { recursive: true });
    for (const c of COLLECTIONS) {
      const file = path.join(this.dir, c.file);
      let items = [];
      if (fs.existsSync(file)) {
        try {
          items = JSON.parse(fs.readFileSync(file, 'utf8'));
          if (!Array.isArray(items)) throw new Error('keine Liste');
        } catch (e) {
          // never start over an unreadable file: the next write would destroy what is left of it
          throw new Error(`${file} ist beschädigt (${e.message}). Bitte eine Sicherung aus ${this.backupDir} zurückkopieren.`);
        }
      }
      this.data.set(c.name, new Map(items.map((it) => [it[c.key], it])));
    }
    this.ensureDaily();
    this.prune();
    return this;
  }

  // ---- reading

  coll(name) {
    const c = byName.get(name);
    if (!c) throw new HttpError(404, `Unbekannter Bereich: ${name}`);
    return c;
  }

  list(name) {
    this.coll(name);
    return [...this.data.get(name).values()];
  }

  get(name, id) {
    this.coll(name);
    return this.data.get(name).get(id);
  }

  isEmpty() {
    return COLLECTIONS.every((c) => this.data.get(c.name).size === 0);
  }

  /** Everything in the full-backup format. */
  snapshot() {
    const data = Object.fromEntries(COLLECTIONS.map((c) => [c.name, this.list(c.name)]));
    return { ...BACKUP_FORMAT, exportedAt: this.now().toISOString(), data };
  }

  // ---- writing

  put(name, id, item) {
    const c = this.coll(name);
    this.check(c, item);
    if (item[c.key] !== id) throw new HttpError(400, `${c.key} passt nicht zur Adresse`);
    this.change(name, (m) => m.set(id, item));
  }

  remove(name, id) {
    this.coll(name);
    if (!this.data.get(name).has(id)) return;
    this.change(name, (m) => m.delete(id));
  }

  replaceAll(name, items) {
    const c = this.coll(name);
    if (!Array.isArray(items)) throw new HttpError(400, 'Liste erwartet');
    items.forEach((it) => this.check(c, it));
    this.change(name, (m) => {
      m.clear();
      for (const it of items) m.set(it[c.key], it);
    });
  }

  /** Replaces every area the backup contains (others stay); a safety copy of the current state is written first. */
  restore(backup) {
    const parsed = parseBackup(backup);
    this.ensureDaily();
    this.writeBackup(`vor-wiederherstellung-${stamp(this.now())}.json`, this.snapshot());
    for (const [name, items] of Object.entries(parsed.data)) {
      const c = this.coll(name);
      const m = this.data.get(name);
      m.clear();
      for (const it of items) m.set(it[c.key], it);
      this.persist(c);
    }
    this.scheduleLatest();
    this.prune();
    return parsed;
  }

  check(c, item) {
    const err = c.validate(item);
    if (err) throw new HttpError(400, err);
  }

  change(name, fn) {
    this.ensureDaily(); // the state at the start of the day, before this change
    fn(this.data.get(name));
    this.persist(this.coll(name));
    this.scheduleLatest();
  }

  persist(c) {
    writeAtomic(path.join(this.dir, c.file), JSON.stringify(this.list(c.name), null, 1));
  }

  // ---- backups

  ensureDaily() {
    const file = `backup-${day(this.now())}.json`;
    if (!fs.existsSync(path.join(this.backupDir, file)) && !this.isEmpty()) {
      this.writeBackup(file, this.snapshot());
      this.prune();
    }
  }

  scheduleLatest() {
    if (this.latestDelayMs <= 0) return this.writeLatest();
    this.latestTimer ??= setTimeout(() => this.writeLatest(), this.latestDelayMs);
  }

  writeLatest() {
    clearTimeout(this.latestTimer);
    this.latestTimer = null;
    this.writeBackup('latest.json', this.snapshot());
  }

  /** Writes a pending latest.json now (on shutdown). */
  flush() {
    if (this.latestTimer) this.writeLatest();
  }

  writeBackup(file, snapshot) {
    writeAtomic(path.join(this.backupDir, file), JSON.stringify(snapshot, null, 1));
  }

  prune() {
    const cutoff = day(new Date(this.now().getTime() - KEEP_DAYS * 86_400_000));
    const files = fs.readdirSync(this.backupDir);
    for (const f of files) {
      const m = /^backup-(\d{4}-\d{2}-\d{2})\.json$/.exec(f);
      if (m && m[1] < cutoff) fs.rmSync(path.join(this.backupDir, f));
    }
    const restores = files.filter((f) => f.startsWith('vor-wiederherstellung-')).sort().reverse();
    for (const f of restores.slice(KEEP_RESTORE_COPIES)) fs.rmSync(path.join(this.backupDir, f));
  }

  listBackups() {
    return fs
      .readdirSync(this.backupDir)
      .filter((f) => BACKUP_NAME.test(f))
      .map((name) => {
        const st = fs.statSync(path.join(this.backupDir, name));
        return { name, size: st.size, modifiedAt: st.mtime.toISOString() };
      })
      .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  }

  readBackup(name) {
    if (!BACKUP_NAME.test(name)) throw new HttpError(404, 'Unbekannte Sicherung');
    const file = path.join(this.backupDir, name);
    if (!fs.existsSync(file)) throw new HttpError(404, 'Unbekannte Sicherung');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
}

/** Checks a full backup. Unknown areas (from a newer version) are ignored; any broken item rejects the whole file. */
export function parseBackup(b) {
  if (!b || b.app !== BACKUP_FORMAT.app || b.kind !== BACKUP_FORMAT.kind || typeof b.data !== 'object' || !b.data) {
    throw new HttpError(400, 'Das ist keine Komplett-Sicherung des CM-Tools.');
  }
  if (b.version !== BACKUP_FORMAT.version) throw new HttpError(400, `Sicherungs-Version ${b.version} wird nicht unterstützt.`);
  const data = {};
  for (const c of COLLECTIONS) {
    const items = b.data[c.name];
    if (items === undefined) continue;
    if (!Array.isArray(items)) throw new HttpError(400, `${c.name}: Liste erwartet`);
    items.forEach((it, i) => {
      const err = c.validate(it);
      if (err) throw new HttpError(400, `${c.name}, Eintrag ${i + 1}: ${err}`);
    });
    data[c.name] = items;
  }
  return { data };
}
