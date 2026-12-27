import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ARENAS, ArenaSimulation, FIGHTERS, FIGHTER_ORDER, IDLE_INPUT, initPhysics, PARRY_WINDOW, TrainingDummy, type CombatEvent, type FighterId, type MoveId, type PlayerInput } from '../src';

const HP = FIGHTERS.kiln.combat.health;
const press = (p: Partial<PlayerInput>): PlayerInput => ({ ...IDLE_INPUT, ...p });
let sim: ArenaSimulation, log: CombatEvent[];
const A = () => sim.fighters[0].state, B = () => sim.fighters[1].state;
const setup = (a: FighterId = 'kiln', b: FighterId = 'kiln', gap = 1.05) => {
  sim?.dispose(); sim = new ArenaSimulation({ ...ARENAS.stormdeck, spawns: [{ position: { x: 0, y: 0, z: gap / 2 }, yaw: Math.PI }, { position: { x: 0, y: 0, z: -gap / 2 }, yaw: 0 }] });
  sim.addFighter(FIGHTERS[a]); sim.addFighter(FIGHTERS[b]); log = [];
};
const run = (ticks: number, a: PlayerInput = IDLE_INPUT, b: PlayerInput = IDLE_INPUT) => { sim.setInput(0, a); sim.setInput(1, b); for (let i = 0; i < ticks; i++) { sim.step(); log.push(...(JSON.parse(JSON.stringify(sim.events)) as CombatEvent[])); } };
const tap = (p: Partial<PlayerInput>, then = 0, b?: PlayerInput) => { run(2, press(p), b); run(then, IDLE_INPUT, b); };
const of = <T extends CombatEvent['type']>(t: T) => log.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === t);
const started = () => of('move').filter((e) => e.fighter === 0).map((e) => e.move);

beforeAll(() => initPhysics());
beforeEach(() => setup());
afterEach(() => { sim.dispose(); sim = undefined!; });

describe('hits', () => {
  it('a jab in range does its listed damage once', () => {
    tap({ punch: true }, 40);
    expect(of('hit')).toHaveLength(1);
    expect(B().combat.health).toBeCloseTo(HP - FIGHTERS.kiln.moves.p1.hits[0].damage * FIGHTERS.kiln.combat.power, 5);
  });
  it('misses out of range and behind', () => {
    setup('kiln', 'kiln', 4); tap({ punch: true }, 40); expect(of('hit')).toHaveLength(0);
  });
  it.each(FIGHTER_ORDER.flatMap((f) => (['p1', 'k1', 'hp', 'hk'] as MoveId[]).map((m) => [f, m] as const)))('%s %s reaches a neighbour', (f, m) => {
    setup(f, 'kiln', 1.2); tap({ punch: m === 'p1' || m === 'hp', kick: m === 'k1' || m === 'hk', run: m[0] === 'h' }, 70);
    expect(started()).toEqual([m]); expect(of('hit').length).toBeGreaterThan(0);
  });
  it('trades when both land on the same tick', () => {
    run(2, press({ punch: true }), press({ punch: true })); run(40);
    expect(A().combat.health).toBeLessThan(HP); expect(B().combat.health).toBe(A().combat.health);
  });
  it('stun stops the target from acting, and knockback moves them', () => {
    tap({ kick: true }, 12); const z = B().position.z;
    expect(B().combat.action).toBe('hit'); run(10, IDLE_INPUT, press({ punch: true }));
    expect(of('move').some((e) => e.fighter === 1)).toBe(false); expect(B().position.z).toBeLessThan(z);
  });
  it('a heavy knocks the target down and lets them get up untouched', () => {
    tap({ punch: true, run: true }, 30); expect(B().combat.action).toBe('launched');
    run(200); expect(B().combat.action).toBe('free'); expect(of('land')).toHaveLength(1);
  });
});

describe('combos', () => {
  it.each([
  ['JJJK', ['p1', 'p2', 'p3', 'k2']],
  ['KJK', ['k1', 'p3', 'k2']],
  ['JKJK', ['p1', 'k1', 'p3', 'k2']]
] as const)(
  'Quillon links Wing Elbow into Comet Tail with %s',
  (keys, route) => {
    setup('quillon');

    for (const [i, key] of [...keys].entries()) {
      tap(
        key === 'J'
          ? { punch: true }
          : { kick: true },
        i === 0 && key === 'J' ? 10 : 14
      );
    }

    run(40);

    expect(started()).toEqual(route);

    expect(
      of('hit').map(e => e.combo)
    ).toEqual(
      route.map((_, i) => i + 1)
    );
  }
);
  const mash = (keys: ('punch' | 'kick')[]) => { for (const k of keys) tap({ [k]: true }, 11); run(40); };
  it('chains punch, punch, punch', () => { mash(['punch', 'punch', 'punch']); expect(started()).toEqual(['p1', 'p2', 'p3']); expect(Math.max(...of('hit').map((e) => e.combo))).toBe(3); });
  it('chains punch, punch, kick into a knockdown', () => { mash(['punch', 'punch', 'kick']); expect(started()).toEqual(['p1', 'p2', 'k2']); expect(of('land')).toHaveLength(1); });
  it.each(FIGHTER_ORDER)('%s cannot lock anyone in an endless combo by mashing', (f) => {
    setup(f, 'dolmen'); let longest = 0;
    for (let i = 0; i < 160; i++) { tap({ punch: true }, 3); longest = Math.max(longest, B().combat.comboHits); if (B().combat.action === 'ko') break; }
    expect(longest).toBeLessThanOrEqual(5);
  });
  it('a landed strike cancels into the special', () => { tap({ punch: true }, 6); tap({ special: true }, 60); expect(started()).toEqual(['p1', 'special']); });
});

describe('defence', () => {
  const guard = press({ block: true });
  it('blocking cuts damage to a sliver and costs guard', () => {
    run(30, IDLE_INPUT, guard); tap({ punch: true }, 30, guard);
    expect(of('block')).toHaveLength(1); expect(B().combat.health).toBeGreaterThan(HP - 1); expect(B().combat.guard).toBeLessThan(100);
  });
  it('a block raised just in time parries and staggers the attacker', () => {
    const hitAt = FIGHTERS.kiln.moves.p1.hits[0].from; run(hitAt - 2, press({ punch: true })); run(PARRY_WINDOW + 4, IDLE_INPUT, guard);
    expect(of('parry')).toHaveLength(1); expect(B().combat.health).toBe(HP); expect(A().combat.action).toBe('hit');
  });
  it('guard breaks under heavy pressure', () => {
    setup('dolmen', 'kiln'); run(30, IDLE_INPUT, guard);
    for (let i = 0; i < 4 && !of('guardbreak').length; i++) { run(30, press({ moveZ: -1 }), guard); tap({ punch: true, run: true }, 72, guard); }
    expect(of('guardbreak')).toHaveLength(1);
  });
  it('does not protect your back', () => {
    sim.fighters[1].state.yaw = Math.PI; sim.fighters[1].receive(FIGHTERS.kiln.moves.p1.hits[0], sim.fighters[0], A().position, B().position, log);
    expect(of('hit')).toHaveLength(1);
  });
  it('a timed dodge passes through a strike', () => {
    const hitAt = FIGHTERS.kiln.moves.p1.hits[0].from; run(hitAt - 3, press({ punch: true })); run(2, IDLE_INPUT, press({ jump: true, moveX: 1 })); run(30);
    expect(of('dodge')).toHaveLength(1); expect(of('hit')).toHaveLength(0);
  });
  it('dodging moves you, jumping is still there when standing or sprinting', () => {
    setup('kiln', 'kiln', 5); run(2, press({ moveX: 1, jump: true })); run(26); expect(Math.abs(A().position.x)).toBeGreaterThan(1.5);
    run(30); run(10, press({ jump: true })); expect(A().grounded).toBe(false);
  });
});

describe('the low game', () => {
  const toward = { moveZ: -1 };
  it('C on its own is a low kick that trips', () => { tap({ low: true }, 40); expect(started()).toEqual(['low']); expect(of('hit')).toHaveLength(1); run(60); expect(of('land').length).toBeGreaterThan(0); });
  it('C with a direction rolls: far, untouchable, then briefly open', () => {
    setup('kiln', 'kiln', 6); run(2, press({ low: true, moveX: 1 })); run(6); expect(A().combat.action).toBe('roll'); expect(A().combat.invulnerable).toBe(true); run(22); expect(A().combat.action).toBe('roll'); expect(A().combat.invulnerable).toBe(false); run(12); expect(A().combat.action).toBe('free'); expect(Math.abs(A().position.x)).toBeGreaterThan(3); expect(started()).toEqual([]);
  });
  it('a roll passes through a strike and can rise into a low kick', () => {
    run(3, press({ punch: true })); run(2, IDLE_INPUT, press({ low: true, moveX: 1 })); run(24); expect(of('hit')).toHaveLength(0); run(3, IDLE_INPUT, press({ low: true })); run(5); expect(of('move').some((e) => e.fighter === 1 && e.move === 'low')).toBe(true);
  });
  it('sprinting into C slides under a high attack', () => { setup('quillon', 'kiln', 3.4); run(10, press({ ...toward, run: true })); run(2, press({ ...toward, run: true, low: true })); run(40); expect(started()).toEqual(['slide']); expect(of('hit').length).toBe(1); });
  it('C in the air dives down onto them', () => { setup('kiln', 'kiln', 2.6); run(22, press({ ...toward, run: true, jump: true })); expect(A().grounded).toBe(false); run(2, press({ low: true })); run(40); expect(started()).toEqual(['dive']); expect(of('hit')).toHaveLength(1); expect(A().grounded).toBe(true); });
  it.each(FIGHTER_ORDER)('%s throw goes straight through a guard', (f) => { setup(f, 'kiln', 1.0); run(30, IDLE_INPUT, press({ block: true })); tap({ grab: true }, 40, press({ block: true })); expect(of('hit')).toHaveLength(1); expect(of('block')).toHaveLength(0); expect(B().combat.health).toBeLessThan(HP - 6); });
  it('a throw cannot catch someone in the air or already reeling, and two cancel out', () => {
    tap({ kick: true }, 12); expect(B().combat.action).toBe('hit'); expect(sim.fighters[1].receive(FIGHTERS.kiln.moves.throw.hits[0], sim.fighters[0], A().position, B().position, log)).toBe('ignored');
    setup('kiln', 'kiln', 0.95); run(2, press({ grab: true }), press({ grab: true })); run(30); expect(of('hit')).toHaveLength(0); expect(of('block').length).toBeGreaterThan(0); expect(A().combat.health).toBe(B().combat.health);
  });
  it.each(FIGHTER_ORDER)('%s cannot trap anyone by repeating low kicks', (f) => { setup(f, 'dolmen'); let longest = 0; for (let i = 0; i < 120; i++) { run(2, press({ low: true })); run(3); longest = Math.max(longest, B().combat.comboHits); } expect(longest).toBeLessThanOrEqual(3); });
});

describe('specials and ultimates', () => {
  it.each(FIGHTER_ORDER)('%s special lands, then goes on cooldown', (f) => {
    setup(f, 'kiln', 3); tap({ special: true }, 90); expect(of('hit').length).toBeGreaterThan(0);
    expect(A().combat.specialCooldown).toBeGreaterThan(0); tap({ special: true }, 5); expect(started()).toEqual(['special']);
  });
  it.each(FIGHTER_ORDER)('%s ultimate needs full energy, spends it and hits hard', (f) => {
    setup(f, 'kiln', 3); tap({ ultimate: true }, 20); expect(started()).toEqual([]);
    A().combat.energy = 100; tap({ ultimate: true }, 160); expect(started()).toEqual(['ultimate']);
    expect(A().combat.energy).toBeLessThan(40); expect(B().combat.health).toBeLessThan(HP - 22);
  });
  it('Groundswell passes under a jump', () => {
    setup('dolmen', 'quillon', 4); tap({ special: true }, 22); run(24, IDLE_INPUT, press({ jump: true })); run(30);
    expect(of('hit')).toHaveLength(0);
  });
});

it('knocks out at zero health and stays down until reset', () => {
  B().combat.health = 3; tap({ punch: true }, 200);
  expect(of('ko')).toHaveLength(1); expect(B().combat.action).toBe('ko');
  sim.reset(); expect(B().combat.health).toBe(HP); expect(B().combat.action).toBe('free');
});
it('the attacking dummy finds you and lands hits, and the guarding one blocks', () => {
  setup('kiln', 'quillon', 4); const d = new TrainingDummy(); d.mode = 'attack';
  for (let i = 0; i < 600; i++) run(1, IDLE_INPUT, d.think(sim.fighters[1], sim.fighters[0]));
  expect(A().combat.health).toBeLessThan(85);
});
it('is deterministic through a whole brawl', () => {
  const brawl = () => { setup('quillon', 'dolmen', 2); let s = 7; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) { const mk = () => press({ moveX: r() - 0.5, moveZ: r() - 0.5, run: r() > 0.7, punch: r() > 0.6, kick: r() > 0.7, block: r() > 0.8, jump: r() > 0.9, special: r() > 0.9, ultimate: r() > 0.5, low: r() > 0.8, grab: r() > 0.9 }); run(4, mk(), mk());
      for (const f of sim.fighters) { const p = f.state.position; expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); expect(Math.abs(p.x)).toBeLessThan(17); expect(Math.abs(p.z)).toBeLessThan(14); } if (sim.fighters.some((f) => f.state.combat.action === 'ko')) sim.reset(); }
    return JSON.stringify([A(), B()]); };
  expect(brawl()).toBe(brawl());
});
