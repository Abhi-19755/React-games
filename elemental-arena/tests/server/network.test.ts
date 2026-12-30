import { PROTOCOL, type RoomInfo, type Snapshot } from '@ea/protocol';
import { BTN, type Input, type World } from '@ea/simulation';
import { io, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { OnlineSession } from '../../apps/client/src/net/online';
import { createApp } from '../../apps/server/src/app';

let close: (() => Promise<unknown>)[] = []; afterEach(async () => { for (const f of close.reverse()) await f(); close = []; });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => unknown, ms = 5000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('waited too long'); await wait(5); } };
async function server() { const s = await createApp(); await s.app.listen({ port: 0, host: '127.0.0.1' }); close.push(() => s.app.close()); const a = s.app.server.address(); return { ...s, url: `http://127.0.0.1:${typeof a === 'object' ? a!.port : 0}` }; }
/** A client on a line that is slow by `lag` ms each way, give or take `jitter`. Order is kept, as on a real socket. */
async function client(url: string, lag = 0, jitter = 0, token?: string) {
  const s: Socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false }); close.push(async () => s.disconnect()); let out = 0, back = 0; const slow = (when: number, f: () => void) => { const at = Math.max(when, performance.now() + lag + Math.random() * jitter); setTimeout(f, at - performance.now()); return at; };
  const c = { s, session: null as OnlineSession | null, room: null as RoomInfo | null, starts: 0, bytes: 0, snaps: 0, token: '', resumed: false, emit: (t: string, d: unknown) => { out = slow(out, () => s.emit(t, d)); }, ask: (t: string, d: unknown) => s.timeout(3000).emitWithAck(t, d) };
  const on = (t: string, f: (d: never) => void) => s.on(t, (d) => { back = slow(back, () => f(d as never)); });
  on('room', (r) => { c.room = r; }); on('start', (d: { me: number; match: string; world: World }) => { c.starts++; c.session = new OnlineSession(d.me, d.match, d.world, (i, view) => c.emit('input', { i, view })); }); on('snap', (d: Snapshot) => { c.snaps++; c.bytes += JSON.stringify(d).length; c.session?.receive(d); });
  await until(() => s.connected); const r = await c.ask('hello', { v: PROTOCOL, name: 'T', token }); c.token = r.token; c.resumed = r.resumed; return c;
}
type C = Awaited<ReturnType<typeof client>>;
const play = async (c: C[], seconds: number, input: (i: number, t: number) => Partial<Input>, each?: () => void) => { let last = performance.now(); const from = last, n = c.map(() => 0); while (last - from < seconds * 1000) { await wait(8); const now = performance.now(); c.forEach((p, i) => p.session?.advance((now - last) / 1000, () => ({ mx: 0, mz: 0, yaw: 0, buttons: 0, lock: -1, ...input(i, n[i]++) }), () => undefined)); each?.(); last = now; } };

describe('over a real socket', () => {
  it('answers health, and turns away what it does not understand', async () => {
    const { url } = await server(), c = await client(url); expect(await (await fetch(`${url}/api/health`)).json()).toMatchObject({ ok: true, players: 1 }); expect(await c.ask('join', { warrior: 'agni', code: '??' })).toMatchObject({ ok: false }); expect(await c.ask('quick', { warrior: 'zeus' })).toMatchObject({ ok: false }); expect(await c.ask('create', { warrior: 'agni', arena: 'temple', hp: 9999 })).toMatchObject({ ok: false });
    const old: Socket = io(url, { transports: ['websocket'], forceNew: true }); close.push(async () => old.disconnect()); expect(await old.timeout(3000).emitWithAck('hello', { v: 0, name: 'x' })).toMatchObject({ ok: false }); expect(await old.timeout(3000).emitWithAck('quick', { warrior: 'agni' })).toMatchObject({ ok: false });
  });
  it('refuses a page from another site', async () => { const { url } = await server(), s = io(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { origin: 'https://elsewhere.example' } }); close.push(async () => s.disconnect()); await new Promise((r) => { s.once('connect_error', r); s.once('connect', () => r(null)); }); expect(s.connected).toBe(false); });
  it('limits how fast anyone may talk', async () => { const { url } = await server(), c = await client(url), r = await Promise.all(Array.from({ length: 40 }, () => c.ask('time', { t: 1 }))); expect(r.filter((x) => x.ok === false).length).toBeGreaterThan(10); });
  it.each([[0, 0], [40, 10], [90, 25]])('two people share one fight with %i ms each way and %i ms of jitter', async (lag, jitter) => {
    const { url, lobby } = await server(), a = await client(url, lag, jitter), b = await client(url, lag, jitter); await a.ask('quick', { warrior: 'agni' }); await b.ask('quick', { warrior: 'vidyut' }); await until(() => a.session && b.session); const room = [...lobby.rooms.values()][0];
    let jump = 0, was = a.session!.world.fighters[0]; const moves = (i: number, t: number): Partial<Input> => ({ mx: Math.sin(t / 40 + i * 2), mz: Math.cos(t / 40 + i * 2) * (i ? 1 : -1), buttons: (t % 47 === 0 ? BTN.dodge : 0) | (t % 31 === 0 ? BTN.light : 0) | (t % 200 === 150 ? BTN.a1 : 0), lock: 1 - i });
    await play([a, b], 7, moves, () => { const now = a.session!.world.fighters[0]; jump = Math.max(jump, Math.hypot(now.x - was.x, now.z - was.z)); was = now; }); await play([a, b], 1.2, () => ({}));
    const truth = room.world!.fighters; for (const c of [a, b]) for (const f of c.session!.world.fighters) expect(Math.hypot(f.x - truth[f.id].x, f.z - truth[f.id].z)).toBeLessThan(0.35);
    console.log(`lag ${lag}+${jitter} ms: corrections ${a.session!.corrections}, worst ${a.session!.worst.toFixed(2)} m, waiting inputs ${a.session!.pending.length}, biggest step on screen ${jump.toFixed(2)} m, ${(a.bytes / a.snaps / 1000).toFixed(2)} kB a snapshot, ${a.snaps} snapshots`);
    expect(a.session!.pending.length).toBeLessThan(30); expect(room.world!.tick).toBeGreaterThan(400);
  });
  it('carries on in the same session after a drop', async () => {
    const { url, lobby } = await server(), a = await client(url), b = await client(url); await a.ask('quick', { warrior: 'agni' }); await b.ask('quick', { warrior: 'vayu' }); await until(() => a.session && b.session); const room = [...lobby.rooms.values()][0], walk = () => ({ mx: 0, mz: 1 }); await play([a, b], 3.5, walk); b.s.disconnect(); await wait(200);
    const back = await client(url, 0, 0, b.token); await until(() => back.session); expect(back.session!.match).toBe(b.session!.match); const old = b.session!; old.resume(back.session!.world); back.session = old; (old as unknown as { send: (i: unknown, view: number) => void }).send = (i, view) => back.emit('input', { i, view });
    const from = room.world!.fighters[1].x; await play([a, back], 1.5, (i) => (i ? { mx: 1 } : {})); expect(Math.abs(room.world!.fighters[1].x - from)).toBeGreaterThan(1); expect(Math.abs(old.world.fighters[1].x - room.world!.fighters[1].x)).toBeLessThan(0.6);
  });
  it('gives a dropped player their seat back', async () => { const { url, lobby } = await server(), a = await client(url), b = await client(url); await a.ask('quick', { warrior: 'agni' }); await b.ask('quick', { warrior: 'prithvi' }); await until(() => a.session && b.session); const room = [...lobby.rooms.values()][0]; b.s.disconnect(); await wait(200); const held = room.world!.tick; await wait(300); expect(room.world!.tick).toBe(held); const again = await client(url, 0, 0, b.token); expect(again.resumed).toBe(true); await until(() => again.session); expect(again.session!.me).toBe(1); await wait(300); expect(room.world!.tick).toBeGreaterThan(held); });
});
