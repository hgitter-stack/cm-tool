#!/usr/bin/env node
// Development: the data server (API only) plus "ng serve" with live reload on http://localhost:4200.
// ng serve forwards /api to the server (frontend/proxy.conf.json).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shell = process.platform === 'win32';
const children = [
  spawn(process.execPath, [path.join(root, 'server', 'start.mjs'), '--api-only'], { stdio: 'inherit' }),
  spawn('npm', ['start'], { cwd: path.join(root, 'frontend'), stdio: 'inherit', shell }),
];
const stop = () => children.forEach((c) => c.kill());
for (const c of children) c.on('exit', (code) => (stop(), process.exit(code ?? 0)));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, stop);
