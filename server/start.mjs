#!/usr/bin/env node
// Starts the CM-Tool: builds the app if needed, serves it on http://localhost:4300 and keeps all data in ../data.
//
//   node server/start.mjs              normal start (opens the browser)
//   node server/start.mjs --no-open    without opening the browser
//   node server/start.mjs --api-only   only the API, for "npm run dev" next to ng serve
//   PORT=4400 / CM_TOOL_DATA=/pfad     other port or data folder
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler } from './app.mjs';
import { DataStore } from './store.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontend = path.join(root, 'frontend');
const dist = path.join(frontend, 'dist', 'cm-tool', 'browser');
const args = new Set(process.argv.slice(2));
const apiOnly = args.has('--api-only');
const port = Number(process.env.PORT) || 4300;
const dataDir = path.resolve(process.env.CM_TOOL_DATA || path.join(root, 'data'));
const url = `http://localhost:${port}`;
const win = process.platform === 'win32';

function run(cmd, cmdArgs, cwd) {
  const r = spawnSync(cmd, cmdArgs, { cwd, stdio: 'inherit', shell: win });
  if (r.status !== 0) {
    console.error(`\n"${cmd} ${cmdArgs.join(' ')}" ist fehlgeschlagen.`);
    process.exit(1);
  }
}

function newestMtime(p) {
  if (!fs.existsSync(p)) return 0;
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.mtimeMs;
  return Math.max(st.mtimeMs, ...fs.readdirSync(p).map((f) => newestMtime(path.join(p, f))));
}

/** Builds the app when it is missing or older than its sources (e.g. after an update). */
function ensureBuilt() {
  const index = path.join(dist, 'index.html');
  const built = fs.existsSync(index) ? fs.statSync(index).mtimeMs : 0;
  const sources = Math.max(...['src', 'public', 'angular.json', 'package.json'].map((p) => newestMtime(path.join(frontend, p))));
  if (built && built >= sources && !args.has('--rebuild')) return;
  if (!fs.existsSync(path.join(frontend, 'node_modules'))) {
    console.log('Einmalig: Abhängigkeiten werden installiert …');
    run('npm', ['ci', '--no-audit', '--no-fund'], frontend);
  }
  console.log('Die App wird gebaut, das dauert beim ersten Mal etwa eine Minute …');
  run('npm', ['run', 'build'], frontend);
}

function openBrowser() {
  const [cmd, cmdArgs] =
    process.platform === 'darwin' ? ['open', [url]] : win ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd, cmdArgs, { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
}

if (!apiOnly) ensureBuilt();

let store;
try {
  store = new DataStore({ dir: dataDir }).init();
} catch (e) {
  console.error(`\n${e.message}`);
  process.exit(1);
}

const server = http.createServer(createHandler({ store, staticDir: apiOnly ? null : dist }));
server.on('error', async (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  const running = await fetch(`${url}/api/health`).then((r) => r.json()).catch(() => null);
  if (running?.app === 'cm-tool') {
    console.log(`Das CM-Tool läuft schon auf ${url}`);
    if (!apiOnly && !args.has('--no-open')) openBrowser();
    process.exit(0);
  }
  console.error(`Port ${port} ist belegt. Anderen Port wählen, z. B.: PORT=4400 npm start`);
  process.exit(1);
});
// 127.0.0.1 only: nobody else in the network can reach the data
server.listen(port, '127.0.0.1', () => {
  console.log(`\nCM-Tool läuft auf ${url}`);
  console.log(`Daten: ${dataDir}`);
  console.log('Beenden mit Strg+C.\n');
  if (!apiOnly && !args.has('--no-open')) openBrowser();
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    store.flush();
    process.exit(0);
  });
}
