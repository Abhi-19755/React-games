import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ARENA_ORDER, ARENAS, seeded, ArenaSimulation, FIGHTERS, FIGHTER_ORDER, IDLE_INPUT, initPhysics, TICK_RATE, type PlayerInput } from '../src';

const press = (p: Partial<PlayerInput>): PlayerInput => ({ ...IDLE_INPUT, ...p });
let sim: ArenaSimulation;
const run = (seconds: number, input: PlayerInput, each?: () => void) => {
  sim.setInput(0, input);
  for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) { sim.step(); each?.(); }
  return sim.fighters[0].state;
};

beforeAll(() => initPhysics());
beforeEach(() => { sim = new ArenaSimulation(ARENAS.stormdeck); sim.addFighter(FIGHTERS.kiln); });
afterEach(() => sim.dispose());

describe('ground movement', () => {
  it('stands still on the deck', () => {
    const s = run(1, IDLE_INPUT);
    expect(s.grounded).toBe(true);
    expect(s.move).toBe('idle');
    expect(Math.abs(s.position.y)).toBeLessThan(0.05);
    expect(s.position.x).toBeCloseTo(0, 3);
  });
  it.each(FIGHTER_ORDER)('%s reaches exactly its walk and run speeds', (id) => {
    sim.dispose(); sim = new ArenaSimulation(ARENAS.stormdeck); sim.addFighter(FIGHTERS[id]);
    const speed = () => Math.hypot(sim.fighters[0].state.velocity.x, sim.fighters[0].state.velocity.z);
    run(0.7, press({ moveX: 1 }));
    expect(speed()).toBeCloseTo(FIGHTERS[id].movement.walkSpeed, 1);
    expect(sim.fighters[0].state.move).toBe('walk');
    run(0.8, press({ moveX: 1, run: true }));
    expect(speed()).toBeCloseTo(FIGHTERS[id].movement.runSpeed, 1);
    expect(sim.fighters[0].state.move).toBe('run');
  });
  it('is no faster on the diagonal, or when a client sends an oversized vector', () => {
    const top = FIGHTERS.kiln.movement.runSpeed + 0.05;
    let s = run(0.6, press({ moveX: 1, moveZ: 1, run: true }));
    expect(Math.hypot(s.velocity.x, s.velocity.z)).toBeLessThan(top);
    s = run(0.4, press({ moveX: -500, run: true }));
    expect(Math.hypot(s.velocity.x, s.velocity.z)).toBeLessThan(top);
    s = run(0.2, press({ moveX: NaN }));
    expect(Number.isFinite(s.position.x)).toBe(true);
  });
  it('turns to face the way it moves', () => {
    expect(run(0.6, press({ moveX: 1 })).yaw).toBeCloseTo(Math.PI / 2, 2);
  });
});

describe('collision', () => {
  it.each([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]])(
    'keeps a runner who also jumps inside the roof going (%i, %i)', (x, z) => {
      const { halfExtent } = ARENAS.stormdeck;
      for (let i = 0; i < 12; i++) run(0.5, press({ moveX: x, moveZ: z, run: true, jump: i % 2 === 0 }), () => {
        const p = sim.fighters[0].state.position;
        expect(Math.abs(p.x)).toBeLessThan(halfExtent.x);
        expect(Math.abs(p.z)).toBeLessThan(halfExtent.z);
        expect(p.y).toBeGreaterThan(-0.1);
      });
    });
  it('walks up the steps onto the dais', () => {
    const s = run(6, press({ moveZ: -1 }));
    expect(s.position.y).toBeGreaterThan(0.65);
    expect(s.grounded).toBe(true);
  });
  it('drops to idle when pushed against a wall', () => {
    expect(run(6, press({ moveZ: 1, run: true })).move).toBe('idle');
  });
  it('does not let two fighters overlap', () => {
    sim.addFighter(FIGHTERS.dolmen);
    run(4, press({ moveZ: -1 }));
    const [a, b] = sim.fighters.map((f) => f.state.position);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(FIGHTERS.kiln.body.radius + FIGHTERS.dolmen.body.radius - 0.02);
  });
});

describe('jumping', () => {
  it('rises, falls, lands and returns to idle', () => {
    const seen = new Set<string>(); let peak = 0;
    const track = () => { const s = sim.fighters[0].state; seen.add(s.move); peak = Math.max(peak, s.position.y); };
    run(0.3, press({ jump: true }), track);
    const s = run(1.2, IDLE_INPUT, track);
    expect([...seen]).toEqual(expect.arrayContaining(['jump', 'fall', 'land', 'idle']));
    expect(peak).toBeGreaterThan(0.9);
    expect(s.grounded).toBe(true);
  });
  it('jumps once per press, even when held', () => {
    let takeoffs = 0, was = true;
    run(3, press({ jump: true }), () => { const g = sim.fighters[0].state.grounded; if (was && !g) takeoffs++; was = g; });
    expect(takeoffs).toBe(1);
  });
  it('hops lower on a tap than on a hold', () => {
    const peak = (hold: number) => {
      let y = 0; const t = () => { y = Math.max(y, sim.fighters[0].state.position.y); };
      sim.fighters[0].respawn(); run(0.1, IDLE_INPUT); run(hold, press({ jump: true }), t); run(1.5, IDLE_INPUT, t); return y;
    };
    expect(peak(0.05)).toBeLessThan(peak(0.5) * 0.7);
  });
});

it.each(ARENA_ORDER)('%s keeps a frantic runner in bounds, on the ground and never stuck', (id) => {
  sim.dispose(); sim = new ArenaSimulation(ARENAS[id]); sim.addFighter(FIGHTERS.quillon); const r = seeded(8); let still = 0, worst = 0;
  for (let i = 0; i < 160; i++) { const a = r() * 6.283; run(0.4, press({ moveX: Math.sin(a), moveZ: Math.cos(a), run: true, jump: r() > 0.5 })); const s = sim.fighters[0].state, p = s.position; expect(Math.abs(p.x)).toBeLessThan(17); expect(Math.abs(p.z)).toBeLessThan(14); expect(p.y).toBeGreaterThan(-0.1); still = Math.hypot(s.velocity.x, s.velocity.z) < 0.2 ? still + 1 : 0; worst = Math.max(worst, still); }
  expect(worst).toBeLessThan(6);
});

it('is deterministic: the same inputs give the same result', () => {
  const play = () => {
    sim.fighters[0].respawn();
    run(0.5, press({ moveX: 1, run: true })); run(0.3, press({ moveZ: -1, run: true, jump: true }));
    return JSON.stringify(run(0.8, press({ moveX: -0.4, moveZ: 0.2 })));
  };
  const first = play();
  sim.dispose(); sim = new ArenaSimulation(ARENAS.stormdeck); sim.addFighter(FIGHTERS.kiln);
  expect(play()).toBe(first);
});
