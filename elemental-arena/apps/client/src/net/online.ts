import { NET, type Snapshot, toWire, type WireInput } from '@ea/protocol';
import { copyWorld, type Fighter, type GameEvent, type Input, stepWorld, type World } from '@ea/simulation';
import { lerpAngle, wrapAngle } from '@ea/shared';
import type { Session } from '../game/session';

/** What my own hands do is shown at once. Everything else waits for the server to say it happened. */
const MINE: ReadonlySet<GameEvent['type']> = new Set(['swing', 'cast', 'release', 'jump', 'land', 'dodge', 'charged', 'blink']);
const mine = (e: GameEvent, me: number) => MINE.has(e.type) && 'by' in e && e.by === me;
const MAX_AHEAD = 45;

/**
 * A fight whose truth lives on the server. My fighter is predicted from my own inputs and corrected when the server
 * disagrees; the other fighter is drawn a few ticks in the past, between two known positions.
 */
export class OnlineSession implements Session {
  readonly kind = 'online'; world: World; alpha = 0; paused = false; ping = 0; corrections = 0; worst = 0; pending: Input[] = []; stalled = false;
  private debt = 0; private seq = 0; private predicted: World; private snaps: Snapshot[] = []; private view: number; private readonly off = { x: 0, y: 0, z: 0, yaw: 0 }; private due: [number, GameEvent][] = []; private batch: WireInput[] = [];
  constructor(readonly me: number, readonly match: string, start: World, private readonly send: (i: WireInput[], view: number) => void) { this.predicted = copyWorld(start); this.world = copyWorld(start); this.view = start.tick; this.snaps = [{ tick: start.tick, ack: 0, world: start, events: [] }]; }

  /** After a dropped line: carry on from the server's world, with nothing left over from before. */
  resume(w: World) { this.predicted = copyWorld(w); this.snaps = [{ tick: w.tick, ack: 0, world: w, events: [] }]; this.view = w.tick; this.pending = []; this.batch = []; this.due = []; this.seq = 0; Object.assign(this.off, { x: 0, y: 0, z: 0, yaw: 0 }); }

  /** The server's word on how things stand. */
  receive(s: Snapshot) {
    const newest = this.snaps[this.snaps.length - 1]; if (s.tick < newest.tick) return; this.due.push(...s.events); if (s.tick === newest.tick) { this.snaps[this.snaps.length - 1] = s; } else this.snaps.push(s); while (this.snaps.length > 40) this.snaps.shift();
    this.pending = this.pending.filter((i) => i.seq > s.ack); const before = this.predicted.fighters[this.me], w = copyWorld(s.world); for (const i of this.pending) stepWorld(w, { [this.me]: i }); const after = w.fighters[this.me], gap = Math.hypot(before.x - after.x, before.y - after.y, before.z - after.z);
    // A small error is walked off over a few frames. A big one is a throw or a new round, and is taken at once.
    if (gap > 0.02) { this.corrections++; this.worst = Math.max(this.worst, gap); } if (gap < 2.5) { this.off.x += before.x - after.x; this.off.y += before.y - after.y; this.off.z += before.z - after.z; this.off.yaw = wrapAngle(this.off.yaw + before.yaw - after.yaw); } else Object.assign(this.off, { x: 0, y: 0, z: 0, yaw: 0 });
    this.predicted = w;
  }
  advance(dt: number, sample: () => Omit<Input, 'seq'>, tick: (e: readonly GameEvent[]) => void) {
    this.debt = Math.min(this.debt + dt, 0.2);
    while (this.debt >= 1 / 60) {
      this.debt -= 1 / 60; const events: GameEvent[] = []; this.stalled = this.pending.length >= MAX_AHEAD;
      if (!this.stalled) { const i: Input = { ...sample(), seq: ++this.seq }; this.pending.push(i); this.batch.push(toWire(i)); for (const e of stepWorld(this.predicted, { [this.me]: i })) if (mine(e, this.me)) events.push(e); }
      this.moveView(); this.compose(); this.due = this.due.filter(([t, e]) => { if (t > this.view) return true; if (!mine(e, this.me)) events.push(e); return false; }); tick(events);
    }
    this.alpha = this.debt * 60; while (this.batch.length) this.send(this.batch.splice(0, NET.maxBatch), Math.max(0, Math.floor(this.view)));
  }
  /** Keeps the other fighter's clock a steady distance behind the newest news. */
  private moveView() { const goal = this.snaps[this.snaps.length - 1].tick - NET.delay, gap = goal - this.view; if (Math.abs(gap) > 30) this.view = goal; else this.view += 1 + Math.max(-0.12, Math.min(0.12, gap * 0.03)); while (this.snaps.length > 2 && this.snaps[1].tick <= this.view) this.snaps.shift(); }
  private compose() {
    const [a, b] = this.snaps, p = this.predicted, k = b ? Math.min(1, Math.max(0, (this.view - a.tick) / Math.max(1, b.tick - a.tick))) : 0, late = Math.max(0, Math.min(6, Math.floor(this.view - a.tick))); for (const key of ['x', 'y', 'z', 'yaw'] as const) this.off[key] *= 0.84;
    const known = this.snaps[this.snaps.length - 1].world, fighters = known.fighters.map((f): Fighter => {
      if (f.id === this.me) { const m = p.fighters[f.id]; return { ...m, x: m.x + this.off.x, y: Math.max(0, m.y + this.off.y), z: m.z + this.off.z, yaw: m.yaw + this.off.yaw, hp: f.hp, ult: f.ult, stats: f.stats }; }
      const u = a.world.fighters[f.id], v = b?.world.fighters[f.id] ?? u, far = Math.hypot(u.x - v.x, u.z - v.z) > 2.5, q = far ? 0 : k; return { ...u, t: u.t + (u.freeze > late ? 0 : late), hp: f.hp, ult: f.ult, x: u.x + (v.x - u.x) * q, y: u.y + (v.y - u.y) * q, z: u.z + (v.z - u.z) * q, yaw: lerpAngle(u.yaw, v.yaw, q) };
    });
    // Everything that flies or burns is shown where it is now, because that is where my fighter has to dodge it.
    const m = a.world.match; this.world = { ...p, fighters, props: known.props, walls: p.walls, match: { ...m, t: m.t + late } };
  }
  dispose() { this.snaps = this.snaps.slice(-1); this.due = []; this.batch = []; }
}
