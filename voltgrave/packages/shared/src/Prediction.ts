import type { Duel } from './Duel';
import { unpackInput, packInput, type Snapshot, type WireInput } from './protocol';
import type { CombatEvent, PlayerInput, Vec3 } from './types';

/** Inputs the server has not confirmed yet. Past this, stop guessing and wait: about two thirds of a second. */
const MAX_AHEAD = 40;

/**
 * Makes an online fight feel local. Your inputs apply at once to a private copy of the match; when the server's
 * version arrives, that copy is replaced and your unconfirmed inputs are played over the top again.
 * The server's result always wins. This only decides how soon you see it.
 */
export class Prediction {
  private seq = 0;
  private pending: WireInput[] = [];
  private foeHeld: WireInput = [0, 0, 0, 0];
  /** How far the picture jumped at the last correction, per seat. The renderer fades this out. */
  readonly error: [Vec3, Vec3] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
  /** Run slightly fast or slow so the server always has a couple of our inputs in hand. */
  rate = 1;

  constructor(readonly duel: Duel, readonly seat: 0 | 1) {}
  get ahead() { return this.pending.length; }
  get stalled() { return this.pending.length >= MAX_AHEAD; }

  /** One local tick. Returns the input to send and what this fighter visibly started doing. */
  advance(input: PlayerInput): { wire: WireInput; events: CombatEvent[] } | null {
    if (this.stalled) return null;
    const wire = packInput(++this.seq, input); this.pending.push(wire);
    // Only your own starts are shown early. Whether anything landed is for the server to say.
    const events = this.step(wire).filter((e) => (e.type === 'move' || e.type === 'dodge' || e.type === 'shoot') && e.fighter === this.seat);
    return { wire, events };
  }

  /** Takes the server's word for it. Returns the events to show: everything except what was already shown early. */
  receive(s: Snapshot): CombatEvent[] {
    const { sim } = this.duel, was = sim.fighters.map((f) => ({ ...f.state.position })), round = this.duel.director.round;
    this.duel.load(s.state); this.foeHeld = s.held[1 - this.seat];
    this.pending = this.pending.filter((w) => w[0] > s.ack[this.seat]);
    this.pending.forEach((w) => this.step(w));
    sim.fighters.forEach((f, i) => {
      const p = f.state.position, e = this.error[i], dx = was[i].x - p.x, dy = was[i].y - p.y, dz = was[i].z - p.z;
      // A new round or a huge gap is a cut, not a slide.
      if (round !== this.duel.director.round || Math.hypot(dx, dy, dz) > 3) { e.x = e.y = e.z = 0; } else { e.x += dx; e.y += dy; e.z += dz; }
    });
    this.rate = 1 + Math.max(-0.04, Math.min(0.04, (2 - s.queue[this.seat]) * 0.012));
    return s.events.filter((e) => !((e.type === 'move' || e.type === 'dodge' || e.type === 'shoot') && e.fighter === this.seat));
  }

  private step(mine: WireInput) {
    const a = unpackInput(mine), b = unpackInput(this.foeHeld); return this.duel.step(this.seat === 0 ? a : b, this.seat === 0 ? b : a);
  }
}
