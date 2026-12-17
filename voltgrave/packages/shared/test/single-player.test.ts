import { beforeAll, describe, expect, it } from 'vitest';
import { ARENAS, ArenaSimulation, BOSS_ORDER, bossEncounter, CHAPTERS, DIFFICULTIES, EnemyAI, FIGHTERS, FIGHTER_ORDER, IDLE_INPUT, initPhysics, isBossWave, MatchDirector, storyEncounter, survivalEncounter, type CombatEvent, type Difficulty, type FighterDefinition, type FighterId, type MatchRules } from '../src';

beforeAll(() => initPhysics());
const ONE: MatchRules = { roundsToWin: 1, clock: 120 };
interface Log { winner: number | null; seconds: number; events: CombatEvent[]; left: number[]; gap: number; final: string; director: MatchDirector }
/** Two AIs fight it out. `b` null leaves the second fighter idle. */
function bout(a: [FighterDefinition, Difficulty], b: [FighterDefinition, Difficulty | null], seed: number, rules = ONE): Log {
  const sim = new ArenaSimulation(ARENAS.stormdeck); sim.addFighter(a[0]); sim.addFighter(b[0]);
  const [f, g] = sim.fighters, one = new EnemyAI(f, g, sim.combat, a[1], seed), two = b[1] && new EnemyAI(g, f, sim.combat, b[1], seed + 500), d = new MatchDirector(sim, rules), events: CombatEvent[] = []; let gap = 0, n = 0;
  while (!d.finished && sim.tick < 60 * 600) {
    sim.setInput(0, d.live ? one.think() : IDLE_INPUT); sim.setInput(1, d.live && two ? two.think() : IDLE_INPUT); sim.step(); events.push(...sim.events);
    if (d.live) { const p = f.state.position, q = g.state.position; gap += Math.hypot(p.x - q.x, p.z - q.z); n++; } d.step(sim.events);
  }
  const out = { winner: d.winner, seconds: d.elapsed, events, left: sim.fighters.map((x) => x.state.combat.health), gap: gap / n, final: JSON.stringify(sim.fighters.map((x) => x.state)), director: d };
  sim.dispose(); return out;
}
const series = (n: number, play: (seed: number) => Log) => Array.from({ length: n }, (_, i) => play(i + 1));
const rate = (logs: Log[]) => logs.filter((l) => l.winner === 0).length / logs.length;

describe('enemy AI', () => {
  it.each(FIGHTER_ORDER.flatMap((f) => DIFFICULTIES.map((d) => [f, d] as const)))('%s on %s can finish off someone who stands still', (f, d) => {
    const l = bout([FIGHTERS[f], d], [FIGHTERS.kiln, null], 3); expect(l.winner).toBe(0); expect(l.seconds).toBeLessThan(60);
  });
  it('harder settings beat easier ones, clearly', () => {
    const versus = (x: Difficulty, y: Difficulty) => rate(FIGHTER_ORDER.flatMap((f) => series(24, (s) => bout([FIGHTERS[f], x], [FIGHTERS[f], y], s))));
    expect(versus('normal', 'easy')).toBeGreaterThan(0.75); expect(versus('hard', 'normal')).toBeGreaterThan(0.62); expect(versus('hard', 'easy')).toBeGreaterThan(0.82);
  }, 30000);
  it('fighters have their own habits', () => {
    const habits = Object.fromEntries(FIGHTER_ORDER.map((f) => { const l = series(12, (s) => bout([FIGHTERS[f], 'normal'], [FIGHTERS.kiln, 'normal'], s)), t = l.reduce((n, x) => n + x.seconds, 0) / 60, count = (p: (e: CombatEvent) => boolean) => l.flatMap((x) => x.events).filter(p).length / t;
      return [f, { dodges: count((e) => e.type === 'dodge' && e.fighter === 0), heavies: count((e) => e.type === 'move' && e.fighter === 0 && (e.move === 'hp' || e.move === 'hk')) }]; }));
    expect(habits.quillon.dodges).toBeGreaterThan(habits.dolmen.dodges * 2); expect(habits.dolmen.heavies).toBeGreaterThan(habits.kiln.heavies);
  });
  it('no fighter dominates an even match-up', () => {
    const table: Record<string, number> = {};
    FIGHTER_ORDER.forEach((a, i) => FIGHTER_ORDER.slice(i + 1).forEach((b) => { table[`${a} v ${b}`] = rate([...series(20, (s) => bout([FIGHTERS[a], 'hard'], [FIGHTERS[b], 'hard'], s))]); }));
    for (const v of Object.values(table)) { expect(v, JSON.stringify(table)).toBeGreaterThan(0.2); expect(v).toBeLessThan(0.8); }
  });
  it('replays identically from the same seed', () => {
    const play = () => bout([FIGHTERS.quillon, 'hard'], [FIGHTERS.dolmen, 'normal'], 9).final; expect(play()).toBe(play());
  });
});

describe('match director', () => {
  it('plays best of three and carries energy between rounds', () => {
    const l = bout([FIGHTERS.kiln, 'hard'], [FIGHTERS.kiln, null], 1, { roundsToWin: 2, clock: 90 });
    expect(l.director.wins).toEqual([2, 0]); expect(l.director.round).toBe(2); expect(l.events.filter((e) => e.type === 'ko')).toHaveLength(2); expect(l.director.stats[0].damage).toBeGreaterThan(190);
  });
  it('gives a timed-out round to whoever has more health', () => {
    const sim = new ArenaSimulation(ARENAS.stormdeck); sim.addFighter(FIGHTERS.kiln); sim.addFighter(FIGHTERS.dolmen); const d = new MatchDirector(sim, { roundsToWin: 1, clock: 3 });
    sim.fighters[1].state.combat.health = 60; while (!d.finished) { sim.step(); d.step(sim.events); } expect(d.winner).toBe(0); expect(d.byClock).toBe(true); sim.dispose();
  });
  it('replays a drawn final round instead of crowning two winners', () => {
    const sim = new ArenaSimulation(ARENAS.stormdeck); sim.addFighter(FIGHTERS.kiln); sim.addFighter(FIGHTERS.kiln); const d = new MatchDirector(sim, { roundsToWin: 1, clock: 2 });
    for (let i = 0; i < 500; i++) { sim.step(); d.step(sim.events); } expect(d.winner).toBeNull(); expect(d.round).toBeGreaterThan(1); sim.dispose();
  });
});

describe('bosses and modes', () => {
  it.each(BOSS_ORDER)('%s enrages exactly once and can be beaten', (id) => {
    const l = series(4, (s) => bout([FIGHTERS.kiln, 'hard'], [bossEncounter(id, 'easy').foe, 'easy'], s, { roundsToWin: 1, clock: null }));
    expect(l.some((x) => x.winner === 0)).toBe(true); for (const x of l.filter((y) => y.winner === 0)) expect(x.events.filter((e) => e.type === 'enrage')).toHaveLength(1);
  });
  it('every story has five chapters that start gently and end with the same boss', () => {
    for (const you of Object.keys(FIGHTERS) as FighterId[]) for (const d of DIFFICULTIES) {
      const all = Array.from({ length: CHAPTERS }, (_, i) => storyEncounter(you, i, d)); expect(all.every((e) => e.lines.length > 0)).toBe(true);
      expect(all[CHAPTERS - 1].foe.id).toBe('voltgrave'); expect(all[CHAPTERS - 1].foe.boss).toBeTruthy(); expect(all[0].foe.boss).toBeUndefined();
    }
  });
  it('survival grows harder, with a boss every fifth wave, and the same run number gives the same line-up', () => {
    const w = (n: number, run = 4) => survivalEncounter(n, run, 'normal'); for (let n = 1; n <= 20; n++) expect(!!w(n).foe.boss).toBe(isBossWave(n));
    expect(w(12).foe.combat.health / FIGHTERS[w(12).foe.id].combat.health).toBeGreaterThan(w(1).foe.combat.health / FIGHTERS[w(1).foe.id].combat.health);
    expect([1, 2, 3, 4, 6].map((n) => w(n).foe.id)).toEqual([1, 2, 3, 4, 6].map((n) => w(n).foe.id));
  });
});
