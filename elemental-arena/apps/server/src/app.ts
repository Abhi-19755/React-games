import fastifyStatic from '@fastify/static';
import { CLIENT, PROTOCOL, type ClientMessage, type Payload } from '@ea/protocol';
import Fastify from 'fastify';
import { existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { Server, type Socket } from 'socket.io';
import { Lobby } from './lobby';

export interface Options { /** Folder with the built game. */ web?: string; /** Other sites allowed to connect, besides the one this server serves. */ origins?: string[]; log?: boolean; maxPerAddress?: number }
/** Messages a second, and how many may come at once. */
const RATE = { input: [75, 150], other: [6, 20] } as const;
class Bucket { private left: number; private at = performance.now(); constructor(private readonly perSecond: number, private readonly most: number) { this.left = most; } take() { const now = performance.now(); this.left = Math.min(this.most, this.left + ((now - this.at) / 1000) * this.perSecond); this.at = now; if (this.left < 1) return false; this.left--; return true; } }

export async function createApp(o: Options = {}) {
  const app = Fastify({ logger: o.log ? { level: 'info' } : false, bodyLimit: 16_384 }), lobby = new Lobby(), started = Date.now(), addresses = new Map<string, number>(), load = { ms: 0, late: 0 };
  app.addHook('onSend', async (_, r) => { r.header('X-Content-Type-Options', 'nosniff'); r.header('Referrer-Policy', 'no-referrer'); });
  app.get('/api/health', async () => ({ ok: true, protocol: PROTOCOL, seconds: Math.round((Date.now() - started) / 1000), players: [...lobby.players.values()].filter((p) => p.here).length, rooms: lobby.rooms.size, stepMs: Math.round(load.ms * 1000) / 1000 }));
  if (o.web && existsSync(o.web)) await app.register(fastifyStatic, { root: o.web, setHeaders: (r, p) => { r.setHeader('Cache-Control', p.includes('/assets/') || p.includes('\\assets\\') ? 'public, max-age=31536000, immutable' : 'no-cache'); } });
  else app.get('/', async (_, r) => r.type('text/plain').send('The game server is running. Build the client to play from here.'));

  const io = new Server(app.server, { maxHttpBufferSize: 8192, pingInterval: 5000, pingTimeout: 8000, serveClient: false, cors: o.origins?.length ? { origin: o.origins } : undefined, allowRequest: (req, done) => {
    // A browser says where it came from. Only this server's own page, and sites listed by its owner, may connect.
    const from = req.headers.origin; if (!from || o.origins?.includes(from)) return done(null, true); try { done(null, new URL(from).host === req.headers.host); } catch { done(null, false); }
  } });
  io.on('connection', (socket) => {
    const address = socket.handshake.address, open = (addresses.get(address) ?? 0) + 1; addresses.set(address, open); let id: string | null = null, bad = 0; const input = new Bucket(...RATE.input), other = new Bucket(...RATE.other);
    socket.on('disconnect', () => { const n = (addresses.get(address) ?? 1) - 1; if (n) addresses.set(address, n); else addresses.delete(address); if (id && socket.data.current) lobby.drop(id); });
    if (open > (o.maxPerAddress ?? 12)) { socket.disconnect(true); return; }
    /** Checks the shape and the rate of a message before anything acts on it. */
    const on = <K extends ClientMessage>(type: K, act: (d: Payload<K>, reply: (r: unknown) => void) => void, free = false) => socket.on(type as string, (raw: unknown, ack?: unknown) => {
      const reply = typeof ack === 'function' ? (ack as (r: unknown) => void) : () => undefined; if (!(type === 'input' ? input : other).take()) { reply({ ok: false, error: 'Too many messages.' }); return; }
      const p = CLIENT[type].safeParse(raw); if (!p.success) { if (++bad > 20) socket.disconnect(true); reply({ ok: false, error: type === 'join' ? 'A code has five letters or numbers.' : 'That message made no sense.' }); return; }
      if (!free && !id) { reply({ ok: false, error: 'Say hello first.' }); return; } act(p.data as Payload<K>, reply);
    });
    const answer = (error: string | null, reply: (r: unknown) => void) => reply(error ? { ok: false, error } : { ok: true });
    on('hello', (d, reply) => {
      if (id) return; if (d.v !== PROTOCOL) { reply({ ok: false, error: 'This game and this server are different versions. Reload the page.' }); return; }
      const { player, resumed } = lobby.enter(d.name, d.token, (type, data) => { if (type === 'snap') socket.volatile.emit(type, data); else socket.emit(type, data); });
      for (const s of io.sockets.sockets.values()) if (s !== socket && s.data.id === player.id) { s.data.current = false; s.disconnect(true); }
      id = player.id; (socket as Socket).data = { id, current: true }; reply({ ok: true, token: player.token, resumed }); lobby.roomOf(player.id)?.welcomeBack(player.id);
    }, true);
    on('quick', (d, r) => answer(lobby.quick(id!, d.warrior), r)); on('cancel', () => lobby.stopWaiting(id!));
    on('create', (d, r) => answer(lobby.create(id!, d.warrior, d.arena), r)); on('join', (d, r) => answer(lobby.join(id!, d.code, d.warrior), r));
    on('pick', (d) => lobby.roomOf(id!)?.pick(id!, d)); on('input', (d) => lobby.roomOf(id!)?.input(id!, d.i, d.view)); on('rematch', () => lobby.roomOf(id!)?.rematch(id!));
    on('leave', () => lobby.leave(id!)); on('chat', (d) => lobby.roomOf(id!)?.chat(id!, d.text)); on('time', (d, r) => r({ t: d.t }), true);
  });

  // One clock for every room. If the machine stalls it catches up a little, then lets the lost time go.
  let last = performance.now(), debt = 0; const STEP = 1000 / 60;
  const clock = setInterval(() => { const now = performance.now(); debt += now - last; last = now; if (debt > 200) { load.late++; debt = 200; } while (debt >= STEP) { debt -= STEP; const t = performance.now(); try { lobby.step(); } catch (e) { app.log.error(e); } load.ms = load.ms * 0.98 + (performance.now() - t) * 0.02; } }, 4), sweep = setInterval(() => lobby.sweep(), 5000);
  app.addHook('preClose', async () => { clearInterval(clock); clearInterval(sweep); io.emit('notice', { text: 'The server is closing.' }); await io.close(); });
  return { app, lobby, io };
}
