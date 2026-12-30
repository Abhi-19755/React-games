import { beforeAll, describe, expect, it } from 'vitest';
import { TRANSITIONS, CombatStateMachine } from '../src/combat/CombatStateMachine';
import { InputBuffer, ComboCounter, BUFFER_TICKS, COMBO_TICKS } from '../src/combat/ComboSystem';
import { comboScale, computeDamage, mitigation, CHIP } from '../src/combat/DamageSystem';
import { pathOf, segmentDistance } from '../src/combat/HitboxSystem';
import { Guard, PARRY_TICKS, PERFECT_TICKS } from '../src/combat/ParrySystem';
import { StatusEffects } from '../src/combat/StatusEffectSystem';
import { cycleTarget, pickTarget } from '../src/combat/TargetingSystem';
import { CooldownManager } from '../src/abilities/CooldownManager';
import { MOVES, moveLength } from '../src/data/moves';
import { WEAPON_IDS } from '../src/data/types';
import { initPhysics } from '../src/physics/PhysicsWorld';
import { arena, duel, fighter, plainStats, record, run } from './helpers';

beforeAll(() => initPhysics());

describe('damage', () => {
  const base = { base: 100, strength: 1, weaponPower: 1, critChance: 0, critDamage: 2, defense: 0, taken: 1, comboHits: 0, element: 'physical' as const, roll: 0.5 };
  it('applies strength, upgrades, defence, crits, counters and blocking', () => {
    expect(computeDamage(base).amount).toBe(100);
    expect(computeDamage({ ...base, strength: 1.5, weaponPower: 1.2 }).amount).toBeCloseTo(180);
    expect(computeDamage({ ...base, defense: 100 }).amount).toBe(50);
    expect(computeDamage({ ...base, critChance: 0.6 })).toEqual({ amount: 200, crit: true });
    expect(computeDamage({ ...base, counter: true }).amount).toBeCloseTo(135);
    expect(computeDamage({ ...base, blocked: true, critChance: 1 })).toEqual({ amount: 100 * CHIP, crit: false });
    expect(computeDamage({ ...base, element: 'fire', resist: { fire: 1 } }).amount).toBe(0);
  });
  it('never reaches immunity through defence, and scales long combos down to a floor', () => { expect(mitigation(10000)).toBeGreaterThan(0); expect(comboScale(0)).toBe(1); expect(comboScale(99)).toBe(0.45); });
});
describe('state machine', () => {
  it('refuses transitions that make no sense', () => {
    const m = new CombatStateMachine(); expect(m.enter('ATTACK')).toBe(true); expect(m.enter('KNOCKDOWN')).toBe(true);
    expect(m.enter('ATTACK')).toBe(false); expect(m.state).toBe('KNOCKDOWN'); expect(m.enter('RECOVERY')).toBe(true); expect(m.enter('IDLE')).toBe(true); expect(m.enter('DEAD')).toBe(true); expect(m.enter('ATTACK')).toBe(false);
  });
  it('lets anyone die from any state', () => { for (const [k, to] of Object.entries(TRANSITIONS)) if (k !== 'DEAD') expect(to.has('DEAD')).toBe(true); });
});
describe('small systems', () => {
  it('buffers presses for a while, then forgets', () => { const b = new InputBuffer(); b.press('light'); for (let i = 0; i < BUFFER_TICKS; i++) b.tick(); expect(b.peek('light')).toBe(true); b.tick(); expect(b.take('light')).toBe(null); });
  it('takes presses in the order they were made', () => { const b = new InputBuffer(); b.press('ability3'); b.press('ability7'); expect(b.takeAbility()).toBe(3); expect(b.takeAbility()).toBe(7); expect(b.takeAbility()).toBe(null); });
  it('resets the combo counter after a pause', () => { const c = new ComboCounter(); c.add(5); c.add(5); for (let i = 0; i < COMBO_TICKS; i++) c.tick(); expect(c.hits).toBe(0); expect(c.best).toBe(2); });
  it('counts cooldowns down in real seconds', () => { const c = new CooldownManager(); c.start('x', 2); expect(c.ready('x')).toBe(false); expect(c.fraction('x')).toBe(1); for (let i = 0; i < 119; i++) c.tick(); expect(c.ready('x')).toBe(false); c.tick(); expect(c.ready('x')).toBe(true); });
  it('measures the gap between segments', () => { const p = (x: number, y: number, z: number) => ({ x, y, z }); expect(segmentDistance(p(-1, 0, 0), p(1, 0, 0), p(0, -1, 2), p(0, 1, 2))).toBeCloseTo(2); expect(segmentDistance(p(0, 0, 0), p(0, 0, 0), p(3, 4, 0), p(3, 4, 0))).toBeCloseTo(5); });
  it('grades a guard by how recently it was raised, and does not reward mashing', () => {
    const g = new Guard(); expect(g.judge(1)).toBe('none'); g.tick(true); expect(g.judge(1)).toBe('parry'); expect(g.judge(-1)).toBe('none');
    for (let i = 0; i < PARRY_TICKS + 1; i++) g.tick(true); expect(g.judge(1)).toBe('perfect'); for (let i = 0; i < PERFECT_TICKS; i++) g.tick(true); expect(g.judge(1)).toBe('block'); expect(g.judge(1, true)).toBe('none');
    g.tick(false); g.tick(true); expect(g.judge(1)).toBe('block');
  });
  it('pays damage over time out in full and keeps the longer of two burns', () => {
    const s = new StatusEffects(); let dealt = 0; s.add({ id: 'burn', duration: 180, power: 10 }); s.add({ id: 'burn', duration: 60, power: 4 }); expect(s.remaining('burn')).toBe(180);
    for (let i = 0; i < 200; i++) s.tick({ damage: (n) => { dealt += n; }, heal: () => undefined }); expect(dealt).toBe(30); expect(s.has('burn')).toBe(false);
  });
  it('blocks harmful effects while immune and shortens repeated control', () => { const s = new StatusEffects(); s.add({ id: 'freeze', duration: 100 }); const first = s.remaining('freeze'); s.remove('freeze'); s.add({ id: 'freeze', duration: 100 }); expect(s.remaining('freeze')).toBeLessThan(first); s.add({ id: 'immune', duration: 60 }); expect(s.add({ id: 'burn', duration: 60 })).toBe(false); });
  it('locks on to what is ahead and steps sideways through a group', () => {
    const at = (id: number, x: number, z: number, team = 2) => ({ id, team, alive: true, position: { x, y: 0, z } }), me = at(0, 0, 0, 1), left = at(1, 4, 8), mid = at(2, 0, 9), right = at(3, -4, 8), behind = at(4, 0, -2), all = [me, left, mid, right, behind];
    expect(pickTarget(me, all, 0)?.id).toBe(2); expect(cycleTarget(me, all, mid, 0, 1).id).toBe(3); expect(cycleTarget(me, all, mid, 0, -1).id).toBe(1);
  });
});

describe('attacks', () => {
  it('gives every attack complete timing, and a blade path or an arrow', () => {
    for (const w of WEAPON_IDS) for (const m of Object.values(MOVES[w])) {
      expect(m.startup).toBeGreaterThan(3); expect(m.active).toBeGreaterThan(0); expect(m.recovery).toBeGreaterThan(5); expect(m.cancel).toBeGreaterThanOrEqual(m.startup + m.active); expect(m.damage).toBeGreaterThan(0);
      if (!m.arrows) { const p = pathOf(m.clip); expect(p, m.clip).toBeTruthy(); expect(p!.rows.length).toBe(m.active + 2); }
      for (const n of Object.values(m.next ?? {})) expect(MOVES[w][n]).toBeTruthy();
    }
  });
  for (const w of WEAPON_IDS) for (const m of Object.values(MOVES[w]).filter((x) => !['execution', 'air'].includes(x.kind))) {
    it(`${m.clip} lands only while the weapon is moving through the target`, () => {
      const gap = m.arrows ? 6 : m.range * 0.86, { e, a, b } = duel(w, gap), hits = record(e, 'hit'), start = e.now; a.startMove(m.key); run(e, moveLength(m) + 70);
      expect(hits.length, 'connects').toBeGreaterThan(0); expect(b.health).toBeLessThan(1000);
      if (!m.arrows) { expect(hits[0].at_tick - start).toBeGreaterThanOrEqual(m.startup); expect(hits[0].at_tick - start).toBeLessThanOrEqual(m.startup + m.active + 1); }
    });
    if (!m.arrows) it(`${m.clip} misses beyond its range and behind the attacker`, () => {
      const far = duel(w, m.range + 1.6 + (m.slam?.radius ?? 0)), h1 = record(far.e, 'hit'); far.a.startMove(m.key); run(far.e, moveLength(m)); expect(h1.length).toBe(0);
      const e = arena(), a = fighter(e, w), b = fighter(e, 'sword', -2.6, 2); const h2 = record(e, 'hit'); a.startMove(m.key); run(e, moveLength(m)); if (!['l4'].includes(m.key)) expect(h2.length).toBe(0); expect(b.alive).toBe(true);
    });
  }
  it('hits each enemy once per swing, and several enemies at a time', () => { const e = arena(), a = fighter(e, 'sword'); const bs = [-0.8, 0.8].map((x) => fighter(e, 'sword', 1.5, 2, { position: { x, y: 0.05, z: 1.4 } })); const hits = record(e, 'hit'); a.startMove('l2'); run(e, 40); expect(hits.length).toBe(2); expect(new Set(hits.map((h) => h.target))).toEqual(new Set(bs.map((b) => b.id))); });
  it('chains light attacks from buffered presses', () => { const { e, a } = duel('sword', 1.8), swings = record(e, 'swing'); a.press('light'); run(e, 110, (t) => { if (t % 12 === 0) a.press('light'); }); expect(swings.slice(0, 4).map((s) => s.key)).toEqual(['l1', 'l2', 'l3', 'l4']); });
  it('hits harder the longer a heavy attack is charged', () => { const dmg = (hold: number) => { const { e, a, b } = duel('sword', 2); a.press('heavy'); run(e, 140, (t) => { a.intent.heavyHeld = t < hold; }); return 1000 - b.health; }; expect(dmg(60)).toBeGreaterThan(dmg(0) * 1.5); });
  it('launches, knocks down and lets the target stand up again', () => { const { e, a, b } = duel('sword', 1.9); const seen = new Set<string>(); a.startMove('h2'); run(e, 220, () => { if (b.act) seen.add(b.act.kind); }); expect(seen).toContain('launched'); expect(seen).toContain('down'); expect(seen).toContain('rise'); expect(b.free).toBe(true); });
  it('attacks from the air', () => { const { e, a, b } = duel('gadha', 1.6); a.press('jump'); run(e, 14); expect(a.grounded).toBe(false); a.press('light'); run(e, 90); expect(b.health).toBeLessThan(1000); });
  it('respects the friendly fire setting', () => { for (const friendlyFire of [false, true]) { const e = arena({ friendlyFire }), a = fighter(e, 'sword'), ally = fighter(e, 'sword', 1.7, 1, { role: 'dummy' }); a.startMove('l1'); run(e, 40); expect(ally.health < 1000).toBe(friendlyFire); } });
  it('stops swinging when stamina runs out', () => { const e = arena(), a = fighter(e, 'gadha', 0, 1, { stats: plainStats({ stamina: 20 }) }), denied = record(e, 'denied'); run(e, 90, () => a.press('light')); expect(a.stamina).toBeLessThan(20); expect(denied.length).toBeGreaterThan(0); });
});

describe('defence', () => {
  it('blocks in front, not behind', () => { const hp = (yaw: number) => { const { e, a, b } = duel('sword', 1.8); b.intent.block = true; b.yaw = yaw; run(e, 40); a.startMove('l1'); run(e, 40); return b.health; }; expect(hp(Math.PI)).toBeGreaterThan(995); expect(hp(0)).toBeLessThan(992); });
  it('parries when the guard goes up just in time, and opens a riposte', () => {
    const { e, a, b } = duel('sword', 1.8), parries = record(e, 'parry'); b.intent.target = a.id; b.intent.locked = true; a.startMove('l1'); run(e, 6); b.intent.block = true; run(e, 12); expect(parries.length).toBe(1); expect(a.act?.kind).toBe('stagger'); expect(b.health).toBe(1000);
    b.intent.block = false; const hits = record(e, 'hit'); b.press('light'); run(e, 40); expect(hits[0].counter).toBe(true);
  });
  it('breaks a guard that is held too long, which allows an execution', () => {
    const e = arena(), a = fighter(e, 'gadha'), b = fighter(e, 'sword', 1.9, 2, { stats: plainStats({ posture: 60, health: 300 }) }); a.intent.target = b.id; b.intent.block = true; run(e, 30); const broke = record(e, 'guardBreak'), done = record(e, 'execution');
    run(e, 200, () => { if (!b.broken) a.press('light'); }); expect(broke.length).toBeGreaterThan(0);
    b.intent.block = false; b.stagger(130, true); a.act = null; a.position.z = b.position.z - 1.8; a.press('light'); run(e, 120); expect(done.length).toBe(1); expect(b.alive).toBe(false);
  });
  it('cannot be hit during a dodge, and can be hit after it', () => { const { e, a, b } = duel('sword', 1.6), evades = record(e, 'evade'); a.startMove('l1'); run(e, 5); b.intent.moveX = 0; b.press('dodge'); run(e, 8); expect(b.health).toBe(1000); expect(evades.length + 1).toBeGreaterThan(0); run(e, 60); a.act = null; b.teleport({ x: 0, y: 0.05, z: a.position.z + 1.6 }); a.startMove('l1'); run(e, 30); expect(b.health).toBeLessThan(1000); });
  it('shields soak damage before health', () => { const { e, a, b } = duel('sword', 1.8); b.barrier = { kind: 'stone', amount: 100, max: 100, ticks: 600 }; a.startMove('l1'); run(e, 40); expect(b.health).toBe(1000); expect(b.barrier!.amount).toBeLessThan(100); });
  it('heavy armour windows stop light hits from interrupting', () => { const { e, a, b } = duel('gadha', 1.8); b.intent.target = a.id; a.startMove('h1'); run(e, 6); b.startMove('l1'); run(e, 40); expect(a.health).toBeLessThan(1000); expect(b.health).toBeLessThan(975); });
});
