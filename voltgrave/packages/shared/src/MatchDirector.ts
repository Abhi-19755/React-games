import type { ArenaSimulation } from './ArenaSimulation';
import type { CombatEvent } from './types';

export interface MatchRules {
  roundsToWin: number;
  /** Seconds per round, or null for no clock. */
  clock: number | null;
}
export type MatchPhase = 'intro' | 'fight' | 'roundOver' | 'matchOver';
export interface SideStats { damage: number; bestCombo: number; parries: number; evades: number }

const TICK = 1 / 60, INTRO = 1.9, ROUND_OVER = 3, FINAL_HOLD = 3.2;

/** Referees a match: rounds, clock, winner. Holds no graphics and no input, so the server uses it as it is. */
export class MatchDirector {
  phase: MatchPhase = 'intro';
  round = 1;
  wins: [number, number] = [0, 0];
  /** Seconds in the current phase. */
  time = 0;
  timeLeft: number;
  /** Index of whoever took the last round, or null for a draw. */
  roundWinner: number | null = null;
  winner: number | null = null;
  byClock = false;
  /** Fight time across all rounds. */
  elapsed = 0;
  stats: [SideStats, SideStats] = [{ damage: 0, bestCombo: 0, parries: 0, evades: 0 }, { damage: 0, bestCombo: 0, parries: 0, evades: 0 }];

  constructor(private readonly sim: ArenaSimulation, readonly rules: MatchRules) { this.timeLeft = rules.clock ?? 0; }

  /** Fighters only obey their inputs while this is true. */
  get live() { return this.phase === 'fight'; }
  /** True once the final blow has had its moment and results can be shown. */
  get finished() { return this.phase === 'matchOver' && this.time >= FINAL_HOLD; }

  save() { const { phase, round, wins, time, timeLeft, roundWinner, winner, byClock, elapsed, stats } = this; return { phase, round, wins: [...wins] as [number, number], time, timeLeft, roundWinner, winner, byClock, elapsed, stats: stats.map((s) => ({ ...s })) as [SideStats, SideStats] }; }
  load(d: ReturnType<MatchDirector['save']>) { Object.assign(this, { ...d, wins: [...d.wins], stats: d.stats.map((s) => ({ ...s })) }); }

  /** Call once after each simulation step. Returns true when a new round has been set up. */
  step(events: readonly CombatEvent[]): boolean {
    this.time += TICK;
    for (const e of events) this.record(e);
    const [a, b] = this.sim.fighters;
    if (this.phase === 'intro') { if (this.time >= INTRO) this.enter('fight'); return false; }
    if (this.phase === 'fight') {
      this.elapsed += TICK;
      if (a.defeated || b.defeated) this.endRound(a.defeated && b.defeated ? null : a.defeated ? 1 : 0, false);
      else if (this.rules.clock !== null && (this.timeLeft = Math.max(0, this.timeLeft - TICK)) <= 0) {
        const ha = a.state.combat.health / a.state.combat.maxHealth, hb = b.state.combat.health / b.state.combat.maxHealth;
        this.endRound(Math.abs(ha - hb) < 0.001 ? null : ha > hb ? 0 : 1, true);
      }
      return false;
    }
    if (this.phase === 'roundOver' && this.time >= ROUND_OVER) {
      // Energy carries over, so a round you lost was still worth fighting.
      const energy = this.sim.fighters.map((f) => f.state.combat.energy);
      this.sim.reset(); this.sim.fighters.forEach((f, i) => { f.state.combat.energy = energy[i]; });
      this.round++; this.timeLeft = this.rules.clock ?? 0; this.enter('intro'); return true;
    }
    return false;
  }

  private enter(p: MatchPhase) { this.phase = p; this.time = 0; }
  private endRound(winner: number | null, byClock: boolean) {
    this.roundWinner = winner; this.byClock = byClock;
    // A draw counts for both, except on match point, where it is replayed.
    if (winner === null) { const n = this.rules.roundsToWin - 1; this.wins = [Math.min(n, this.wins[0] + 1), Math.min(n, this.wins[1] + 1)]; } else this.wins[winner]++;
    const champion = this.wins.findIndex((w) => w >= this.rules.roundsToWin);
    if (champion >= 0) { this.winner = champion; this.enter('matchOver'); } else this.enter('roundOver');
  }
  private record(e: CombatEvent) {
    if (e.type === 'hit') { const s = this.stats[e.attacker]; s.damage += e.damage; s.bestCombo = Math.max(s.bestCombo, e.combo); }
    else if (e.type === 'parry') this.stats[e.target].parries++;
    else if (e.type === 'evade') this.stats[e.fighter].evades++;
  }
}
