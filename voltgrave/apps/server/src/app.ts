import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import compression from 'compression';
import express from 'express';
import { initPhysics, PROTOCOL, ROOM } from '@voltgrave/shared';
import { DuelRoom } from './DuelRoom';

/** The whole server, not yet listening. `site` is the folder of the built game, if this process should serve it. */
async function assemble(site: string | null) {
  await initPhysics();
  const app = express(), http = createServer(app), started = Date.now();
  app.disable('x-powered-by');
  // Cuts the first download to about a third.
  app.use(compression({ filter: (req, res) => /gltf-binary/.test(String(res.getHeader('Content-Type'))) || compression.filter(req, res) }));
  app.get('/health', (_req, res) => { res.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }).json({ game: 'voltgrave', protocol: PROTOCOL, uptime: Math.round((Date.now() - started) / 1000) }); });
  if (site) app.use(express.static(site, { setHeaders: (res, path) => { if (path.includes('/assets/')) res.set('Cache-Control', 'public, max-age=31536000, immutable'); } }));
  const game = new Server({ transport: new WebSocketTransport({ server: http, maxPayload: 8 * 1024, pingInterval: 4000, pingMaxRetries: 2 }), greet: false });
  // Strangers are matched with strangers. Private rooms are hidden from this and need a code.
  game.define(ROOM, DuelRoom);
  return game;
}

/** Starts the game server on a port. If the built client is present it is served too, so one process is a complete game. */
export async function startServer(port: number, host = '0.0.0.0') {
  const folder = process.env.CLIENT_DIR ?? fileURLToPath(new URL('../../client/dist', import.meta.url)), servesClient = existsSync(`${folder}/index.html`), game = await assemble(servesClient ? folder : null);
  await game.listen(port, host);
  return { game, servesClient, close: () => game.gracefullyShutdown(false) };
}

/** For platforms that run an exported HTTP server themselves, such as Vercel. Their CDN serves the game. */
export const exportServer = async () => (await assemble(null)).serverless();
