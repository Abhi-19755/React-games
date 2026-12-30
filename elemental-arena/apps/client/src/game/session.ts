import type { ArenaId, Difficulty, WarriorId } from '@ea/config';
import { createWorld, type Entry, type GameEvent, type Input, type Mode, NO_INPUT, type Setup, stepWorld, type World } from '@ea/simulation';

/** Where the fight is really happening. The stage asks for a world and a list of events, and does not care which kind it has. */
export interface Session {
  readonly kind: 'local' | 'online'; readonly me: number; readonly world: World;
  /** Moves time on. Calls `tick` after each simulation step so the picture can be drawn between two of them. */
  advance(dt: number, sample: () => Omit<Input, 'seq'>, tick: (events: readonly GameEvent[]) => void): void;
  /** How far the current moment is between the last two steps, 0 to 1. */
  readonly alpha: number; paused: boolean; readonly ping: number; dispose(): void;
}
/** A fight against the computer, running entirely in this browser. */
export class LocalSession implements Session {
  readonly kind = 'local'; readonly me = 0; world: World; alpha = 0; paused = false; readonly ping = 0; /** Slows time, for the last blow of a round. */ pace = 1; private debt = 0; private seq = 0; private last: Omit<Input, 'seq'> = NO_INPUT;
  constructor(readonly setup: Setup) { this.world = createWorld(setup); }
  advance(dt: number, sample: () => Omit<Input, 'seq'>, tick: (e: readonly GameEvent[]) => void) {
    if (this.paused) return; this.debt = Math.min(this.debt + dt * this.pace, 0.12); this.pace += (1 - this.pace) * Math.min(1, dt * 1.6);
    while (this.debt >= 1 / 60) { this.debt -= 1 / 60; this.last = sample(); const e = stepWorld(this.world, { [this.me]: { ...this.last, seq: ++this.seq } }); if (e.some((x) => x.type === 'ko')) this.pace = 0.22; tick(e); } this.alpha = this.debt * 60;
  }
  dispose() { /* Nothing to close. */ }
}
export interface MatchRequest { mode: Mode; arena: ArenaId; me: WarriorId; foes: { warrior: WarriorId; level: Difficulty; ally?: boolean }[]; name: string; free?: boolean }
export function localSession(r: MatchRequest): LocalSession {
  const fighters: Entry[] = [{ warrior: r.me, name: r.name, team: 0, free: r.free }, ...r.foes.map((f, i): Entry => ({ warrior: f.warrior, name: '', team: r.mode === 'brawl' ? i + 1 : f.ally ? 0 : 1, bot: f.level }))]; return new LocalSession({ arena: r.arena, mode: r.mode, seed: (Math.random() * 2 ** 31) | 0, fighters });
}
