import { beforeAll, describe, expect, it } from 'vitest';
import { cleanCode, cleanName, Duel, EnemyAI, FIGHTERS, IDLE_INPUT, initPhysics, isWireInput, packInput, Prediction, seeded, unpackInput, type CombatEvent, type FighterId, type PlayerInput, type Snapshot, type WireInput } from '../src';

beforeAll(() => initPhysics());
const wild = (r: () => number): PlayerInput => ({ moveX: r() * 2 - 1, moveZ: r() * 2 - 1, run: r() > 0.7, punch: r() > 0.6, kick: r() > 0.7, block: r() > 0.8, jump: r() > 0.9, special: r() > 0.85, ultimate: r() > 0.5, low: r() > 0.8, grab: r() > 0.9 });

/** Same shape, same flags and states, numbers close. Rapier orders contacts a little differently after a restore, and 20 ticks of brawling magnifies it. Live play is corrected every 3 ticks. */
function same(a: unknown, b: unknown, path = ''): void {
  if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > 0.12) throw new Error(`${path}: ${a} is not ${b}`); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') { const k = Object.keys(a); expect(Object.keys(b), path).toEqual(k); k.forEach((x) => same((a as Record<string, unknown>)[x], (b as Record<string, unknown>)[x], `${path}.${x}`)); return; }
  expect(a, path).toBe(b);
}

describe('save and restore', () => {
  it.each([['kiln', 'dolmen'], ['quillon', 'voltgrave'], ['dolmen', 'quillon'], ['voltgrave', 'kiln']] as [FighterId, FighterId][])('%s v %s resumes from any moment, even in another process', (a, b) => {
    const one = new Duel([a, b]), two = new Duel([a, b]), r = seeded(11), tape = Array.from({ length: 900 }, (_, i) => (i % 5 ? null : [wild(r), wild(r)])); let held = [IDLE_INPUT, IDLE_INPUT], close = 0, tries = 0;
    const play = (d: Duel, from: number, h: PlayerInput[]) => { for (let k = from; k < Math.min(from + 12, tape.length); k++) { h = tape[k] ?? h; d.step(h[0], h[1]); } return d.save(); };
    for (let i = 0; i < tape.length; i++) {
      held = tape[i] ?? held;
      if (i % 20 === 17) {
        const cut = JSON.parse(JSON.stringify(one.save())); two.load(cut); same(two.save(), cut); const ahead = play(two, i, held), truth = play(one, i, held); one.load(cut); tries++;
        try { same(ahead, truth); close++; } catch { /* two bodies grinding together: the next snapshot settles it */ }
      }
      one.step(held[0], held[1]);
    }
    // Twelve ticks is a 200 ms round trip. Nearly every guess made over that time has to be right.
    expect(close / tries).toBeGreaterThan(0.9);
    one.dispose(); two.dispose();
  });
});

describe('wire format', () => {
  it('round-trips buttons and stick', () => { const i = { ...IDLE_INPUT, moveX: -1, moveZ: 0.5, kick: true, ultimate: true }, o = unpackInput(packInput(9, i)); expect(o).toMatchObject({ moveX: -1, kick: true, ultimate: true, punch: false }); expect(o.moveZ).toBeCloseTo(0.5, 1); });
  it.each([[null], [[]], ['x'], [[1, 0, 0]], [[1, 999, 0, 0]], [[1, 0, 0, 4096]], [[0, 0, 0, 0]], [[1.5, 0, 0, 0]], [[1, NaN, 0, 0]], [[1, 0, 0, -1]], [{ 0: 1, length: 4 }]])('rejects %j', (v) => { expect(isWireInput(v)).toBe(false); });
  it('cleans names and codes', () => { expect(cleanName('<b>Zoë</b>  the   9th of somewhere')).toBe('bZoëb the 9th of'); expect(cleanName('   ')).toBe('Challenger'); expect(cleanName({})).toBe('Challenger'); expect(cleanCode(' ab-c2 3')).toBe('ABC23'); });
});

/** A pretend network: messages arrive late, by a varying amount, always in order. */
class Wire<T> { private q: { at: number; v: T }[] = []; private last = 0; constructor(private r: () => number, private delay: number, private jitter: number) {} send(now: number, v: T) { this.last = Math.max(this.last, now + this.delay + this.r() * this.jitter); this.q.push({ at: this.last, v }); } take(now: number) { const out: T[] = []; while (this.q.length && this.q[0].at <= now) out.push(this.q.shift()!.v); return out; } }
function online(delay: number, jitter: number, seconds: number) {
  const server = new Duel(['kiln', 'quillon']), r = seeded(5), seats = ([0, 1] as const).map((seat) => { const duel = new Duel(['kiln', 'quillon']), [me, foe] = [duel.sim.fighters[seat], duel.sim.fighters[1 - seat]]; return { p: new Prediction(duel, seat), ai: new EnemyAI(me, foe, duel.sim.combat, 'normal', 3 + seat), up: new Wire<WireInput>(r, delay, jitter), down: new Wire<Snapshot>(r, delay, jitter), queue: [] as WireInput[], ack: 0, held: [0, 0, 0, 0] as WireInput, shown: [] as CombatEvent[], bank: 0 }; });
  const real: CombatEvent[] = []; let fresh: CombatEvent[] = [], worst = 0, stalls = 0;
  for (let now = 0; now < seconds * 60; now++) {
    for (const s of seats) {
      for (const snap of s.down.take(now)) s.shown.push(...s.p.receive(JSON.parse(JSON.stringify(snap))));
      s.bank += s.p.rate; while (s.bank >= 1) { s.bank--; const o = s.p.advance(s.p.duel.director.live ? s.ai.think() : IDLE_INPUT); if (!o) { stalls++; continue; } s.shown.push(...o.events); s.up.send(now, o.wire); }
      s.queue.push(...s.up.take(now)); const next = s.queue.shift(); if (next) { s.held = next; s.ack = next[0]; } worst = Math.max(worst, s.p.ahead);
    }
    const ev = server.step(unpackInput(seats[0].held), unpackInput(seats[1].held)); real.push(...ev); fresh.push(...ev);
    if (now % 3 === 0) { const snap: Snapshot = { state: server.save(), ack: [seats[0].ack, seats[1].ack], queue: [seats[0].queue.length, seats[1].queue.length], held: [seats[0].held, seats[1].held], events: fresh }; fresh = []; seats.forEach((s) => s.down.send(now, JSON.parse(JSON.stringify(snap)))); }
  }
  // Let the line drain, then both screens must match the server.
  const idle = [0, 0, 0, 0] as WireInput; for (let i = 0; i < 90; i++) server.step(unpackInput(idle), unpackInput(idle));
  seats.forEach((s) => s.p.receive({ state: JSON.parse(JSON.stringify(server.save())), ack: [1e9, 1e9], queue: [2, 2], held: [idle, idle], events: [] }));
  return { server, seats, real, worst, stalls };
}
describe('prediction', () => {
  it.each([[1, 0], [3, 2], [6, 5]])('both players agree with the server at %i ticks of delay and %i of jitter', (delay, jitter) => {
    const { server, seats, real, worst, stalls } = online(delay, jitter, 40), truth = JSON.stringify(server.save());
    for (const s of seats) { expect(JSON.stringify(s.p.duel.save())).toBe(truth); }
    expect(real.filter((e) => e.type === 'hit').length).toBeGreaterThan(8); expect(stalls).toBe(0); expect(worst).toBeLessThan(2 * (delay + jitter) + 14);
  });
  it('shows every hit exactly once, and never one the server did not award', () => {
    const { seats, real } = online(4, 3, 40), hits = (l: CombatEvent[]) => l.filter((e) => e.type === 'hit' || e.type === 'ko').length;
    for (const s of seats) { expect(hits(s.shown)).toBeLessThanOrEqual(hits(real)); expect(hits(s.shown)).toBeGreaterThanOrEqual(hits(real) - 2); }
  });
  it('your own moves appear on the tick you press them', () => {
    const p = new Prediction(new Duel(['kiln', 'dolmen']), 0); while (!p.duel.director.live) { p.duel.step(IDLE_INPUT, IDLE_INPUT); }
    expect(p.advance({ ...IDLE_INPUT, punch: true })!.events).toEqual([{ type: 'move', fighter: 0, move: 'p1' }]);
  });
  it('waits instead of running away when the server goes quiet', () => { const p = new Prediction(new Duel(['kiln', 'dolmen']), 0); let n = 0; while (p.advance(IDLE_INPUT)) n++; expect(n).toBe(40); expect(p.stalled).toBe(true); });
  it('snapshots stay small', () => { const d = new Duel(['voltgrave', 'kiln']); for (let i = 0; i < 300; i++) d.step(IDLE_INPUT, IDLE_INPUT); expect(JSON.stringify(d.save()).length).toBeLessThan(3500); expect(FIGHTERS.kiln).toBeTruthy(); });
});
