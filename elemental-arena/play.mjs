// Starts the finished game. Needs Node 22 or later and nothing else: no install, no build.
//   node play.mjs          play on this computer
//   node play.mjs --lan    also let others on the same network join
//   node play.mjs --quiet  do not open a browser
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const flag = (f) => process.argv.includes(f), at = (p) => new URL(p, import.meta.url), port = process.env.PORT ?? '2570';
if (Number(process.versions.node.split('.')[0]) < 22) { console.error(`Node 22 or later is needed. This is ${process.version}.`); process.exit(1); }
if (!existsSync(at('./apps/server/dist/server.mjs')) || !existsSync(at('./apps/client/dist/index.html'))) { console.error('The game has not been built here yet. Run: pnpm install, then pnpm build'); process.exit(1); }
process.env.PORT = port; process.env.HOST ??= flag('--lan') ? '0.0.0.0' : '127.0.0.1';
await import(at('./apps/server/dist/server.mjs').href);
console.log('Close this window, or press Ctrl+C, to stop.');
if (!flag('--quiet')) { const url = `http://localhost:${port}`, [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => undefined).unref(); }
