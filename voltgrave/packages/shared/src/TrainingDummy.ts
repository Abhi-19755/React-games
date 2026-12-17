import type { Fighter } from './Fighter';
import { IDLE_INPUT, type PlayerInput } from './types';

export type DummyMode = 'stand' | 'guard' | 'attack';

/**
 * A sparring partner with one fixed habit, for practising against. Not the enemy AI: that is Phase 3.
 * It plays through PlayerInput like anyone else, so it obeys every rule a player does.
 */
export class TrainingDummy {
  mode: DummyMode = 'stand';
  private tick = 0;

  think(me: Fighter, foe: Fighter): PlayerInput {
    const out = { ...IDLE_INPUT };
    if (this.mode === 'stand' || foe.defeated) { this.tick = 0; return out; }
    if (this.mode === 'guard') { out.block = true; return out; }
    const dx = foe.state.position.x - me.state.position.x, dz = foe.state.position.z - me.state.position.z, d = Math.hypot(dx, dz) || 1;
    if (d > 1.35) { out.moveX = dx / d; out.moveZ = dz / d; this.tick = Math.min(this.tick, 40); }
    else this.tick++;
    // A steady rhythm you can learn: wait, punch, punch, kick. Every third round is one slow heavy.
    const round = Math.floor(this.tick / 130), t = this.tick % 130;
    if (round % 3 === 2) { out.run = out.punch = t >= 70 && t < 76; }
    else { out.punch = (t >= 60 && t < 63) || (t >= 72 && t < 75); out.kick = t >= 88 && t < 91; }
    return out;
  }
}
