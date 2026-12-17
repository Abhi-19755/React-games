import { connect, createServer, type Socket } from 'node:net';
import { Client, type Room } from '@colyseus/sdk';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Duel, EnemyAI, FIGHTERS, IDLE_INPUT, Prediction, PROTOCOL, ROOM, type FighterId, type JoinOptions, type Lobby, type Snapshot } from '@voltgrave/shared';
import { startServer } from '../src/app';

const PORT = 2599, HP = FIGHTERS.kiln.combat.health; let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => { server = await startServer(PORT, '127.0.0.1'); });
afterAll(() => server.close());
const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const until = async (what: string, f: () => unknown, ms = 6000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${what}`); await wait(10); } };

/** Each player reaches the server through their own little proxy, so a test can pull the plug on one of them. */
async function cable() {
  const live = new Set<Socket>(); let down = false;
  const proxy = createServer((c) => { if (down) { c.destroy(); return; } const s = connect(PORT, '127.0.0.1'); for (const x of [c, s]) { live.add(x); x.on('error', () => {}); x.on('close', () => { live.delete(x); c.destroy(); s.destroy(); }); } c.pipe(s); s.pipe(c); });
  await new Promise<void>((r) => { proxy.listen(0, '127.0.0.1', r); });
  return { port: (proxy.address() as { port: number }).port, cut() { down = true; live.forEach((x) => x.destroy()); }, mend() { down = false; }, close() { live.forEach((x) => x.destroy()); proxy.close(); } };
}

interface Peer { line: Awaited<ReturnType<typeof cable>>; room: Room; seat: number; lobby: Lobby; snaps: Snapshot[]; left: number | null }
const open: Peer[] = [];
afterEach(async () => { for (const p of open.splice(0)) { p.room.reconnection.enabled = false; await Promise.race([p.room.leave().catch(() => 0), wait(300)]); p.line.close(); } await wait(60); });
async function join(how: (c: Client, o: JoinOptions) => Promise<Room>, name = 'Tester', fighter: FighterId = 'kiln', extra: Partial<JoinOptions> = {}) {
  // A separate SDK client each time: separate sockets, separate sessions.
  const line = await cable(), room = await how(new Client(`ws://127.0.0.1:${line.port}`), { protocol: PROTOCOL, name, fighter, ...extra }), p: Peer = { line, room, seat: -1, lobby: null!, snaps: [], left: null };
  room.onMessage('seat', (s: number) => { p.seat = s; }); room.onMessage('lobby', (l: Lobby) => { p.lobby = l; }); room.onMessage('snap', (s: Snapshot) => { p.snaps.push(s); }); room.onMessage('pong', () => {}); room.onLeave((c) => { p.left = c; });
  open.push(p); await until('lobby', () => p.lobby && p.seat >= 0); return p;
}
const quick = (c: Client, o: JoinOptions) => c.joinOrCreate(ROOM, o), create = (c: Client, o: JoinOptions) => c.create(ROOM, { ...o, private: true });
async function fight(a: Peer, b: Peer) { await until('select', () => a.lobby.phase === 'select' && b.lobby.phase === 'select'); a.room.send('ready', true); b.room.send('ready', true); await until('loading', () => a.lobby.phase === 'loading'); a.room.send('loaded'); b.room.send('loaded'); await until('fight', () => b.snaps.length > 2); }
const last = (p: Peer) => p.snaps.at(-1)!, health = (p: Peer) => last(p).state.sim.fighters.map((f) => f.combat.health);

describe('matchmaking', () => {
  it('pairs two strangers and gives them different seats', async () => { const a = await join(quick, 'Ann'), b = await join(quick, 'Bo', 'dolmen'); await until('paired', () => a.lobby.phase === 'select'); expect(a.room.roomId).toBe(b.room.roomId); expect([a.seat, b.seat]).toEqual([0, 1]); expect(a.lobby.seats.map((s) => s!.name)).toEqual(['Ann', 'Bo']); });
  it('a third player gets a room of their own', async () => { const a = await join(quick), b = await join(quick), c = await join(quick); expect(b.room.roomId).toBe(a.room.roomId); expect(c.room.roomId).not.toBe(a.room.roomId); });
  it('private rooms need the code and stay out of public matching', async () => {
    const host = await join(create); expect(host.lobby.code).toMatch(/^[A-Z2-9]{5}$/); const stranger = await join(quick); expect(stranger.room.roomId).not.toBe(host.room.roomId);
    const friend = await join((c, o) => c.joinById(host.lobby.code!, o)); await until('joined', () => host.lobby.phase === 'select'); expect(friend.room.roomId).toBe(host.room.roomId);
    await expect(join((c, o) => c.joinById(host.lobby.code!, o))).rejects.toThrow(); await expect(join((c, o) => c.joinById('ZZZZZ', o))).rejects.toThrow();
  });
  it('turns away a page from another version', async () => { await expect(join(quick, 'Old', 'kiln', { protocol: PROTOCOL + 1 })).rejects.toThrow(/version/); });
  it('goes back to waiting if someone leaves the lobby', async () => { const a = await join(quick), b = await join(quick); await until('select', () => a.lobby.phase === 'select'); await b.room.leave(); await until('waiting', () => a.lobby.phase === 'waiting'); expect(a.lobby.seats[1]).toBeNull(); });
});

describe('lobby', () => {
  it('starts only when both are ready and loaded, with the fighters they chose', async () => {
    const a = await join(quick), b = await join(quick); await until('select', () => a.lobby.phase === 'select'); a.room.send('fighter', 'quillon'); b.room.send('fighter', 'nonsense'); a.room.send('ready', true); await wait(80); expect(a.lobby.phase).toBe('select');
    a.room.send('fighter', 'dolmen'); await wait(60); expect(a.lobby.seats[0]!.fighter).toBe('quillon'); expect(a.lobby.seats[1]!.fighter).toBe('kiln');
    b.room.send('ready', true); await until('loading', () => a.lobby.phase === 'loading'); a.room.send('loaded'); await wait(80); expect(a.snaps).toHaveLength(0); b.room.send('loaded'); await until('fight', () => a.lobby.phase === 'fight' && a.snaps.length > 0);
  });
});

describe('authority', () => {
  it('ignores malformed, forged and oversized messages', async () => {
    const a = await join(quick), b = await join(quick); await fight(a, b);
    for (const junk of [null, 'x', 7, {}, [null], [[1, 2]], [[1, 999, 0, 0]], [[9, 0, 0, 1e9]], Array(200).fill([1, 0, 0, 0]), { health: 0 }]) a.room.send('input', junk);
    a.room.send('health', { target: 1, health: 0 }); a.room.send('win', true); a.room.send('rematch'); a.room.send('ready', 'yes'); a.room.send('fighter', { toString: 1 });
    await wait(250); expect(health(b)).toEqual([HP, HP]); expect(b.lobby.phase).toBe('fight'); expect(b.lobby.winner).toBeNull();
  });
  it('sending inputs faster does not move you faster', async () => {
    const a = await join(quick), b = await join(quick); await fight(a, b); await until('round live', () => last(a).state.director.phase === 'fight');
    // Both push sideways for a second. One floods eight times as many inputs.
    let sa = 0, sb = 0; const x0 = last(a).state.sim.fighters.map((f) => f.mover.state.position.x), end = Date.now() + 1000;
    while (Date.now() < end) { a.room.send('input', Array.from({ length: 8 }, () => [++sa, 127, 0, 1])); b.room.send('input', [[++sb, 127, 0, 1]]); await wait(16); }
    await wait(80); const x1 = last(a).state.sim.fighters.map((f) => f.mover.state.position.x), moved = x1.map((x, i) => Math.abs(x - x0[i])); expect(moved[0]).toBeGreaterThan(2); expect(moved[0]).toBeLessThan(moved[1] * 1.25 + 0.6);
  });
});

describe('a whole match', () => {
  it('runs at 60 ticks a second', async () => { const a = await join(quick), b = await join(quick); await fight(a, b); const t = last(a).state.sim.tick, at = performance.now(); await wait(2000); const rate = (last(a).state.sim.tick - t) / ((performance.now() - at) / 1000); expect(rate).toBeGreaterThan(56); expect(rate).toBeLessThan(64); }, 15_000);
  it('plays to a winner both sides agree on, then rematches', async () => {
    const a = await join(quick, 'Ann', 'quillon'), b = await join(quick, 'Bo', 'kiln'); await fight(a, b); const ids: [FighterId, FighterId] = ['quillon', 'kiln'];
    // Each side plays only from what its own socket told it.
    const bots = [a, b].map((p, i) => { const duel = new Duel(ids, p.lobby.arena), seat = i as 0 | 1, pred = new Prediction(duel, seat), ai = new EnemyAI(duel.sim.fighters[seat], duel.sim.fighters[1 - seat], duel.sim.combat, i ? 'easy' : 'hard', 5); let seen = 0; return () => { for (; seen < p.snaps.length; seen++) pred.receive(p.snaps[seen]); const o = pred.advance(duel.director.live ? ai.think() : IDLE_INPUT); if (o) p.room.send('input', [o.wire]); }; });
    const t = setInterval(() => bots.forEach((f) => f()), 1000 / 60); await until('result', () => a.lobby.phase === 'result' && b.lobby.phase === 'result', 200_000); clearInterval(t);
    expect(a.lobby.winner).toBe(b.lobby.winner); expect([0, 1]).toContain(a.lobby.winner); const { wins, stats } = last(a).state.director; expect(wins[a.lobby.winner!]).toBe(2); expect(stats[0].damage + stats[1].damage).toBeGreaterThan(100); expect(a.snaps.length).toBeGreaterThan(200);
    a.room.send('rematch'); await wait(80); expect(a.lobby.phase).toBe('result'); b.room.send('rematch'); await until('rematch', () => a.lobby.phase === 'select'); a.snaps.length = b.snaps.length = 0; await fight(a, b); expect(health(a)).toEqual([FIGHTERS.quillon.combat.health, HP]);
  }, 220_000);
});

describe('connections', () => {
  it('freezes the fight when someone drops, and carries on when they return', async () => {
    const a = await join(quick), b = await join(quick); await fight(a, b); await until('live', () => last(a).state.director.phase === 'fight'); b.room.reconnection.minUptime = 0;
    b.line.cut(); await until('noticed', () => a.lobby.seats[1]?.online === false); const tick = last(a).state.sim.tick; await wait(300); expect(last(a).state.sim.tick).toBeLessThanOrEqual(tick + 3);
    b.line.mend(); await until('back', () => a.lobby.seats[1]?.online === true, 12_000); const n = b.snaps.length; await until('resumed', () => b.snaps.length > n + 5); expect(a.lobby.phase).toBe('fight'); expect(last(b).state.sim.tick).toBeGreaterThan(tick);
  }, 25_000);
  it('survives the host cutting both connections at the same moment', async () => {
    const a = await join(quick), b = await join(quick); await fight(a, b); await until('live', () => last(a).state.director.phase === 'fight'); for (const p of [a, b]) p.room.reconnection.minUptime = 0;
    const tick = last(a).state.sim.tick; a.line.cut(); b.line.cut(); await wait(250); a.line.mend(); b.line.mend();
    await until('both back and moving', () => last(a).state.sim.tick > tick + 30 && last(b).state.sim.tick > tick + 30, 15_000); expect(a.lobby.phase).toBe('fight'); expect(a.lobby.seats.every((x) => x!.online)).toBe(true);
  }, 25_000);
  it('someone waiting alone keeps their room through a cut', async () => {
    const a = await join(create), code = a.lobby.code!; a.room.reconnection.minUptime = 0; a.line.cut(); await wait(250); a.line.mend(); await wait(2500); await join((c, o) => c.joinById(code, o), 'Friend'); await until('paired', () => a.lobby.phase === 'select', 8000);
  }, 20_000);
  it('a page that was reloaded can rejoin with its token', async () => {
    const a = await join(quick), b = await join(quick, 'Bo'); await fight(a, b); const token = b.room.reconnectionToken; b.room.reconnection.enabled = false; b.line.cut(); await until('noticed', () => a.lobby.seats[1]?.online === false);
    const again = await join((c) => c.reconnect(token)); expect(again.seat).toBe(1); await until('fighting', () => again.snaps.length > 3 && a.lobby.seats[1]?.online === true); expect(a.lobby.seats[1]!.name).toBe('Bo');
  }, 15_000);
  it('leaving mid-fight hands the win to the other side', async () => { const a = await join(quick), b = await join(quick); await fight(a, b); await a.room.leave(); await until('result', () => b.lobby.phase === 'result'); expect(b.lobby).toMatchObject({ winner: 1, forfeit: true }); }, 15_000);
  it('someone who never returns forfeits', async () => { const a = await join(quick), b = await join(quick); await fight(a, b); b.room.reconnection.enabled = false; b.line.cut(); await until('forfeit', () => a.lobby.phase === 'result', 30_000); expect(a.lobby).toMatchObject({ winner: 0, forfeit: true }); }, 35_000);
});
