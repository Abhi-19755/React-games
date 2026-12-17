import { ArenaSimulation } from './ArenaSimulation';
import { ARENAS } from './arenas';
import { FIGHTERS } from './fighters';
import { MatchDirector, type MatchRules } from './MatchDirector';
import { IDLE_INPUT, type ArenaId, type CombatEvent, type FighterId, type PlayerInput } from './types';

export const ONLINE_RULES: MatchRules = { roundsToWin: 2, clock: 90 };
export type DuelSnapshot = ReturnType<Duel['save']>;

/**
 * A whole two-player match behind one `step`. The server runs the real one. Each browser runs a copy to
 * predict with, and overwrites it with the server's whenever a snapshot arrives.
 */
export class Duel {
  readonly sim: ArenaSimulation;
  readonly director: MatchDirector;

  constructor(fighters: readonly [FighterId, FighterId], readonly arena: ArenaId = 'stormdeck', rules = ONLINE_RULES) {
    this.sim = new ArenaSimulation(ARENAS[arena]); fighters.forEach((id) => this.sim.addFighter(FIGHTERS[id])); this.director = new MatchDirector(this.sim, rules);
  }
  /** Advances one tick. Inputs are ignored while the referee has the fighters held. Returns what happened. */
  step(a: PlayerInput, b: PlayerInput): readonly CombatEvent[] {
    const live = this.director.live; this.sim.setInput(0, live ? a : IDLE_INPUT); this.sim.setInput(1, live ? b : IDLE_INPUT);
    this.sim.step(); const events = [...this.sim.events]; this.director.step(events); return events;
  }
  save() { return { sim: this.sim.save(), director: this.director.save() }; }
  load(d: DuelSnapshot) { this.sim.load(d.sim); this.director.load(d.director); }
  dispose() { this.sim.dispose(); }
}
