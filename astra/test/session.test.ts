import { beforeAll, describe, expect, it } from 'vitest';
import { WARRIORS } from '../src/characters/CharacterStats';
import { GameEngine, SCENE, type SessionConfig } from '../src/core/GameEngine';
import type { InputState } from '../src/core/InputManager';
import { BOSSES, SKILL, type BossId } from '../src/data/enemies';
import { STORY } from '../src/data/levels';
import type { Difficulty } from '../src/data/types';
import { initPhysics } from '../src/physics/PhysicsWorld';
import { buildRealm, type RealmLand } from '../src/realms';

let land: RealmLand;
beforeAll(async () => { await initPhysics(); land = buildRealm('temple'); });
const noInput = (): InputState => ({ moveX: 0, moveY: 0, sprint: false, guard: false, guardAge: 0, heavyHeld: false, lockPressed: false, swapPressed: false, pausePressed: false, pressed: [], lookX: 0, lookY: 0, lookFlick: 0, wheel: 0, gamepad: false });
function session(o: Partial<SessionConfig> = {}) {
  const log = { xp: 0, waves: [] as number[], cleared: [] as BossId[] };
  const g = new GameEngine({ mode: 'story', land, warrior: 'swordsman', weapon: 'sword', stats: WARRIORS.swordsman.stats, weaponPower: () => 1, unlocked: () => true, difficulty: 'warrior', friendlyFire: false, chapter: 0, onReward: (xp) => { log.xp += xp; return 0; }, onWave: (n) => log.waves.push(n), onClear: (b) => log.cleared.push(b), ...o }); return { g, log };
}
const play = (g: GameEngine, ticks: number, input: (t: number) => InputState = noInput) => { for (let t = 0; t < ticks; t++) { const i = input(t); g.update(1 / 60 + 1e-6, i, g.cameraYaw, 0, () => { i.pressed.length = 0; i.lockPressed = false; }); } };

describe('a story chapter', () => {
  it('runs from the opening scene through every wave to the boss and victory', () => {
    const { g, log } = session(), seen = new Set<string>(); let boss = false;
    for (let t = 0; t < 60 * 90 && g.phase !== 'won'; t++) { play(g, 1); seen.add(g.phase); g.player.health = g.player.stats.health; if (g.bossId) boss = true; if (g.phase === 'fight' && t % 40 === 0) { const f = g.enemies.foes.find((x) => x.actor.alive); if (f) g.combat.strike(g.player, f.actor, { source: 'area', damage: 9999, guard: 0, knockback: 0, element: 'physical', from: g.player.position, at: f.actor.centre, execution: true }); } }
    expect([...seen]).toEqual(expect.arrayContaining(['intro', 'fight', 'lull', 'bossIntro', 'won'])); expect(boss).toBe(true); expect(g.earned.kills).toBe(STORY[0].waves.flat().length + 1); expect(log.cleared).toEqual(['shilaraja']); expect(log.xp).toBeGreaterThan(300); g.dispose();
  });
  it('ends in defeat if you do nothing', () => { const { g } = session({ difficulty: 'legendary', chapter: 1 }); play(g, 60 * 120); expect(g.phase).toBe('lost'); g.dispose(); });
  it('ignores the fight controls during scenes', () => { const { g } = session(); play(g, 30, () => ({ ...noInput(), moveY: 1, pressed: ['light'] })); expect(g.player.act).toBe(null); expect(Math.hypot(g.player.velocity.x, g.player.velocity.z)).toBeLessThan(0.1); g.skipScene(); play(g, 3); expect(g.phase).toBe('fight'); g.dispose(); });
});
/** A simple person: keeps the lock on, closes in, attacks, sometimes blocks and uses powers. */
const sparring = (g: GameEngine) => (t: number): InputState => {
  const i = noInput(), p = g.player, foe = g.enemies.foes.filter((f) => f.actor.alive).sort((a, b) => p.distanceTo(a.actor) - p.distanceTo(b.actor))[0]?.actor; if (g.control.lock === null) i.lockPressed = true; if (!foe) return i; g.cameraYaw = p.yawTo(foe.position); const d = p.distanceTo(foe) - foe.radius;
  if (d > 1.9) i.moveY = 1; const danger = foe.move && foe.act!.t < foe.move.startup + foe.move.active && d < 4; if (danger && t % 3 === 0 && !p.act) i.guard = true; if (danger && foe.move!.kind === 'heavy' && t % 11 === 0) i.pressed.push('dodge'); else if (d < 2.6 && t % 9 === 0) i.pressed.push(t % 45 === 0 ? 'heavy' : 'light'); if (t % 170 === 0) i.pressed.push(`ability${(t / 170) % 4}`); if (p.health < p.stats.health * 0.4 && t % 90 === 0) i.pressed.push('ability9'); return i;
};
describe('enemy AI', () => {
  it('patrols until it notices the player', () => { const { g } = session(); g.skipScene(); play(g, 2); const f = g.enemies.foes[0]; expect(f.brain.alert).toBe(false); play(g, 60 * 20); expect(g.enemies.foes.some((x) => x.brain.alert)).toBe(true); g.dispose(); });
  it('attacks, blocks and dodges in a real exchange, and obeys the attacker limit', () => {
    const { g } = session({ difficulty: 'master' }), acts = new Set<string>(); g.skipScene(); g.combat.bus.on('swing', (e) => { if (e.actor !== g.player.id) acts.add('swing'); }); g.combat.bus.on('block', (e) => { if (e.target !== g.player.id) acts.add('block'); }); g.combat.bus.on('dodge', (e) => { if (e.actor !== g.player.id) acts.add('dodge'); });
    const s = sparring(g); let most = 0; play(g, 60 * 60, (t) => { g.player.health = g.player.stats.health; most = Math.max(most, g.enemies.foes.filter((f) => f.actor.act?.kind === 'move' && f.actor.alive).length); return s(t); }); expect(acts).toContain('swing'); expect(acts.has('block') || acts.has('dodge')).toBe(true); expect(most).toBeLessThanOrEqual(SKILL.master.attackers + 1); g.dispose();
  });
  it('is harder on higher difficulties', () => {
    const lost = (difficulty: Difficulty) => { let sum = 0; for (const seed of [1, 2, 3]) { const { g } = session({ difficulty, seed }); g.skipScene(); let taken = 0; g.combat.bus.on('hit', (e) => { if (e.target === g.player.id) taken += e.damage; }); const s = sparring(g); play(g, 60 * 35, (t) => { g.player.health = Math.max(g.player.health, 60); return s(t); }); sum += taken; g.dispose(); } return sum; };
    const easy = lost('beginner'), hard = lost('divine'); expect(hard).toBeGreaterThan(easy * 1.8);
  }, 60000);
});
describe('bosses', () => {
  for (const id of Object.keys(BOSSES) as BossId[]) it(`${id} goes through its phases, announces its attacks, and can be beaten`, () => {
    const { g } = session({ mode: 'boss', boss: id, difficulty: 'master' }), names = new Set<string>(); let phases = 0, telegraphs = 0; g.combat.bus.on('boss', (e) => { if (e.kind === 'phase') phases++; if (e.kind === 'telegraph') { telegraphs++; names.add(e.name); } });
    g.skipScene(); play(g, 2); g.skipScene(); play(g, 2); const b = g.enemies.boss!; expect(b).toBeTruthy(); let hurt = 0; g.combat.bus.on('hit', (e) => { if (e.target === g.player.id) hurt++; });
    for (let t = 0; t < 60 * 100 && g.phase === 'fight'; t++) { play(g, 1); g.player.health = g.player.stats.health; if (t % 60 === 59) g.combat.strike(g.player, b.actor, { source: 'area', damage: b.actor.stats.health / 40, guard: 0, knockback: 0, element: 'physical', from: g.player.position, at: b.actor.centre }); }
    expect(phases).toBe(2); expect(telegraphs).toBeGreaterThan(3); expect(names.size).toBeGreaterThan(1); expect(hurt).toBeGreaterThan(0); expect(g.phase).toBe('won'); g.dispose();
  }, 60000);
});
describe('other modes', () => {
  it('survival moves from wave to wave and records them', () => { const { g, log } = session({ mode: 'survival' }); for (let t = 0; t < 60 * 60 && log.waves.length < 3; t++) { play(g, 1); g.player.health = g.player.stats.health; if (t % 30 === 0) for (const f of g.enemies.foes) if (f.actor.alive && g.phase === 'fight') g.combat.strike(g.player, f.actor, { source: 'area', damage: 9999, guard: 0, knockback: 0, element: 'physical', from: g.player.position, at: f.actor.centre, execution: true }); } expect(log.waves).toEqual([1, 2, 3]); g.dispose(); });
  it('training never runs out of anything, and the partner comes back', () => { const { g } = session({ mode: 'training' }); const d = g.combat.actors.find((a) => a.role === 'dummy')!; expect(g.playable).toBe(true); play(g, 200, (t) => ({ ...noInput(), pressed: t % 20 === 0 ? ['ability0'] : [] })); expect(g.player.energy).toBe(g.player.stats.energy); d.die(); play(g, 200); expect(d.alive).toBe(true); expect(g.swap('bow')).toBe(true); expect(g.player.weapon).toBe('bow'); g.dispose(); });
  it('plays the same fight twice from the same seed and input', () => { const fight = () => { const { g } = session({ seed: 9 }); g.skipScene(); play(g, 900, sparring(g)); const s = g.combat.actors.map((a) => [a.health, a.position.x, a.position.z]); g.dispose(); return s; }; expect(fight()).toEqual(fight()); });
});
export { SCENE };
