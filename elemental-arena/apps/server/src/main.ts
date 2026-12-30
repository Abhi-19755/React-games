import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { Room } from './room';

const port = Number(process.env.PORT ?? 2570), host = process.env.HOST ?? '127.0.0.1', web = process.env.WEB_DIR ?? [new URL('../../client/dist', import.meta.url), new URL('./web', import.meta.url)].map((u) => fileURLToPath(u)).find((p) => existsSync(p));
const grace = Number(process.env.GRACE_SECONDS); if (grace > 0) Room.graceSeconds = Math.min(300, grace);
const { app } = await createApp({ web, origins: process.env.ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean), log: process.env.LOG === '1' });
try { await app.listen({ port, host }); } catch (e) { console.error((e as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `Port ${port} is already in use. The game may already be running: open http://localhost:${port}` : e); process.exit(1); }
console.log(`Elemental Arena: http://localhost:${port}`);
if (host === '0.0.0.0') for (const n of Object.values(networkInterfaces()).flat()) if (n && n.family === 'IPv4' && !n.internal) console.log(`On your network:  http://${n.address}:${port}`);
let closing = false; const stop = () => { if (closing) return; closing = true; setTimeout(() => process.exit(0), 3000).unref(); void app.close().then(() => process.exit(0)); }; process.on('SIGINT', stop); process.on('SIGTERM', stop);
