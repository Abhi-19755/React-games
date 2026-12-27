import type { FighterId, HitShape, HitSpec, HitWeight, MoveId, MoveSpec } from './types';

/** All timing is in ticks, 60 to the second. */
const front = (reach: number, low = 0.6, high = 1.8, width = 0.28): HitShape => ({ kind: 'front', reach, width, low, high });
const around = (radius: number, low = 0, high = 1.4): HitShape => ({ kind: 'around', radius, low, high });

interface Strike {
  anim: string; name: string; limb: MoveSpec['limb'];
  startup: number; active: number; recovery: number;
  damage: number; stun: number; push: number; lift?: number; guard?: number; weight: HitWeight; shape: HitShape;
  grab?: boolean;
  /** Speed of the step into the strike. */
  lunge?: number;
}
const strike = (id: MoveId, s: Strike, more: Partial<MoveSpec> = {}): MoveSpec => ({
  id, name: s.name, anim: s.anim, limb: s.limb, total: s.startup + s.active + s.recovery,
  hits: [{ from: s.startup, to: s.startup + s.active, shape: s.shape, damage: s.damage, stun: s.stun, push: s.push, lift: s.lift ?? 0, guardDamage: s.guard ?? s.damage * 1.6, weight: s.weight, grab: s.grab }],
  motion: s.lunge ? [{ from: Math.max(0, s.startup - 6), to: s.startup + 1, speed: s.lunge }] : undefined,
  ...more,
});
/** The low game. Everyone has the same four tools, with their own timing, reach and weight. */
const ground = (o: { names: [string, string, string, string]; slow: number; reach: number; dmg: number; slideSpeed: number; dive: number; toss: [number, number] }): Pick<Record<MoveId, MoveSpec>, 'low' | 'slide' | 'dive' | 'throw'> => {
  const t = (n: number) => Math.round(n * o.slow), d = (n: number) => Math.round(n * o.dmg), limb = 'RightFoot' as const;
  return {
    low: strike('low', { name: o.names[0], anim: 'lowKick', limb, startup: t(8), active: 3, recovery: t(17), damage: d(6), stun: 0, push: 2.2, lift: 2.6, guard: 8, weight: 'medium', shape: front(1.35 * o.reach, 0, 0.55), lunge: 2.5 }),
    slide: strike('slide', { name: o.names[1], anim: 'slide', limb, startup: t(9), active: 14, recovery: t(21), damage: d(9), stun: 0, push: 4, lift: 4.2, guard: 16, weight: 'medium', shape: front(1.3 * o.reach, 0, 0.6, 0.34) }, { motion: [{ from: 2, to: t(9) + 13, speed: o.slideSpeed }] }),
    dive: strike('dive', { name: o.names[2], anim: 'dive', limb, startup: t(7), active: 40, recovery: 6, damage: d(10), stun: 27, push: 4.5, guard: 20, weight: 'medium', shape: front(1.05 * o.reach, -0.5, 1, 0.42) }, { motion: [{ from: t(6), to: t(6) + 40, speed: o.dive, up: -15 }] }),
    throw: strike('throw', { name: o.names[3], anim: 'grab', limb: 'RightHand', startup: t(9), active: 3, recovery: t(28), damage: d(12), stun: 0, push: o.toss[0], lift: o.toss[1], guard: 0, weight: 'heavy', grab: true, shape: front(0.95 * o.reach, 0.4, 1.8, 0.3), lunge: 3 }),
  };
};
const P1 = { chain: { punch: 'p2', kick: 'k1' } } as const, P2 = { chain: { punch: 'p3', kick: 'k2' } } as const, K1 = { chain: { punch: 'p3', kick: 'k2' } } as const;
const burst = (from: number, shape: HitShape, damage: number, push: number, lift = 0, stun = 26): HitSpec =>
  ({ from, to: from + 3, shape, damage, stun, push, lift, guardDamage: damage * 1.3, weight: 'ultimate' });

/** Every number a designer would want to tune. Combos run punch, punch, then punch or kick; punch, kick also links. */
export const MOVES: Record<FighterId, Record<MoveId, MoveSpec>> = {
  kiln: {
    p1: strike('p1', { name: 'Glaze Jab', anim: 'jab', limb: 'LeftHand', startup: 6, active: 3, recovery: 12, damage: 4, stun: 17, push: 2.2, weight: 'light', shape: front(1.22), lunge: 3.5 }, P1),
    p2: strike('p2', { name: 'Cross', anim: 'cross', limb: 'RightHand', startup: 7, active: 3, recovery: 15, damage: 5, stun: 19, push: 2.6, weight: 'light', shape: front(1.29), lunge: 4.5 }, P2),
    p3: strike('p3', {
  name: 'Ember Elbow',
  anim: 'emberElbow',
  limb: 'LeftForeArm',
  startup: 11,
  active: 4,
  recovery: 22,
  damage: 9,
  stun: 28,
  push: 7,
  weight: 'medium',
  shape: front(1.3),
  lunge: 5
}),
    k1: strike('k1', { name: 'Front Kick', anim: 'frontKick', limb: 'RightFoot', startup: 10, active: 4, recovery: 16, damage: 7, stun: 22, push: 4.2, weight: 'medium', shape: front(1.5), lunge: 3.5 }, K1),
    k2: strike('k2', { name: 'Wheel Kick', anim: 'spinKick', limb: 'RightFoot', startup: 15, active: 4, recovery: 23, damage: 10, stun: 0, push: 6.5, lift: 4.6, weight: 'heavy', shape: front(1.45), lunge: 4 }),
    hp: strike('hp', { name: 'Kintsugi Upper', anim: 'uppercut', limb: 'RightHand', startup: 19, active: 4, recovery: 27, damage: 14, stun: 0, push: 3, lift: 7.6, guard: 34, weight: 'heavy', shape: front(1.15, 0.5, 2.4), lunge: 6.5 }),
    hk: strike('hk', { name: 'Crescent', anim: 'roundhouse', limb: 'RightFoot', startup: 18, active: 5, recovery: 25, damage: 13, stun: 0, push: 8.5, lift: 4, guard: 32, weight: 'heavy', shape: front(1.5), lunge: 5 }),
    air: strike('air', { name: 'Falling Glaze', anim: 'airKick', limb: 'RightFoot', startup: 7, active: 12, recovery: 10, damage: 7, stun: 24, push: 4.5, weight: 'medium', shape: front(1.2, -0.4, 1.5, 0.35) }),
    ...ground({ names: ['Footfault', 'Slipglaze', 'Plunge Cut', 'Turned Out'], slow: 0.96, reach: 1.06, dmg: 1.05, slideSpeed: 8.6, dive: 5.5, toss: [7, 5] }),
    special: {
      id: 'special', name: 'Shard Fan', anim: 'cast', limb: 'RightHand', total: 42, hits: [],
      projectiles: [-9, 0, 9].map((angle) => ({ kind: 'shard', at: 16, speed: 15, angle, radius: 0.2, height: 1.25, low: 0.9, life: 60, hit: { damage: 6, stun: 26, push: 4, lift: 0, guardDamage: 9, weight: 'special' } })),
    },
    ultimate: {
      id: 'ultimate', name: 'Thousandfold Mend', anim: 'flurry', limb: 'RightHand', total: 112, invulnerable: [0, 88], heal: 12,
      motion: [{ from: 10, to: 28, speed: 13, home: true }, { from: 30, to: 76, speed: 2.6, home: true }],
      hits: [...[30, 38, 46, 54, 62].map((t) => burst(t, front(1.9, 0.3, 2.2, 0.6), 5, 1.2)), burst(78, front(2.2, 0, 2.6, 0.8), 12, 11, 7)],
    },
  },
  dolmen: {
    p1: strike('p1', { name: 'Cobble', anim: 'jab', limb: 'LeftHand', startup: 9, active: 3, recovery: 15, damage: 5, stun: 21, push: 2.8, weight: 'light', shape: front(1.28), lunge: 2.6 }, P1),
    p2: strike('p2', { name: 'Millstone', anim: 'hook', limb: 'LeftHand', startup: 10, active: 4, recovery: 18, damage: 7, stun: 24, push: 3.4, weight: 'medium', shape: front(1.3), lunge: 3 }, P2),
    p3: strike('p3', {
  name: 'Lintel Drop',
  anim: 'stoneDrop',
  limb: 'RightHand',
  startup: 16,
  active: 4,
  recovery: 27,
  damage: 12,
  stun: 0,
  push: 5,
  lift: 3.6,
  guard: 30,
  weight: 'heavy',
  shape: front(1.4, 0, 2.2),
  lunge: 3.6
}),
    k1: strike('k1', { name: 'Doorbreaker', anim: 'frontKick', limb: 'RightFoot', startup: 14, active: 4, recovery: 19, damage: 8, stun: 26, push: 6.5, weight: 'medium', shape: front(1.42), lunge: 2.6 }, K1),
    k2: strike('k2', { name: 'Quake Step', anim: 'stomp', limb: 'RightFoot', startup: 17, active: 4, recovery: 26, damage: 12, stun: 0, push: 5, lift: 4.4, weight: 'heavy', shape: around(1.9, 0, 0.8) }),
    hp: strike('hp', { name: 'Cairn Breaker', anim: 'overhead', limb: 'RightHand', startup: 28, active: 5, recovery: 32, damage: 18, stun: 0, push: 7, lift: 5, guard: 62, weight: 'heavy', shape: front(1.6, 0, 2.4, 0.5), lunge: 6 }, { armor: [4, 33] }),
    hk: strike('hk', { name: 'Landslide', anim: 'sweep', limb: 'RightFoot', startup: 22, active: 5, recovery: 28, damage: 16, stun: 0, push: 4, lift: 5, guard: 36, weight: 'heavy', shape: around(1.85, 0, 0.7), lunge: 3 }, { armor: [4, 26] }),
    air: strike('air', { name: 'Boulder', anim: 'airKick', limb: 'RightFoot', startup: 10, active: 16, recovery: 12, damage: 11, stun: 28, push: 5, weight: 'medium', shape: front(1.2, -0.4, 1.5, 0.5) }),
    ...ground({ names: ['Kerbstone', 'Scree', 'Dead Weight', 'Uprooted'], slow: 1.3, reach: 1.1, dmg: 1.35, slideSpeed: 7, dive: 3, toss: [9.5, 6] }),
    special: {
      id: 'special', name: 'Groundswell', anim: 'stomp', limb: 'RightFoot', total: 54, hits: [], armor: [0, 26],
      projectiles: [{ kind: 'wave', at: 22, speed: 10.5, angle: 0, radius: 0.75, height: 0.3, low: 0, life: 75, hit: { damage: 14, stun: 0, push: 3, lift: 6.4, guardDamage: 30, weight: 'special' } }],
    },
    ultimate: {
      id: 'ultimate', name: 'The Ninth Stone', anim: 'ninth', limb: 'RightHand', total: 124, invulnerable: [0, 80],
      motion: [{ from: 16, to: 46, speed: 5, home: true }], hits: [burst(62, around(5.2, -0.5, 1.5), 36, 8, 9.5)],
    },
  },
  quillon: {
    p1: strike('p1', { name: 'Peck', anim: 'jab', limb: 'LeftHand', startup: 5, active: 2, recovery: 10, damage: 4, stun: 15, push: 2, weight: 'light', shape: front(1.22), lunge: 4 }, P1),
    p2: strike('p2', { name: 'Double Peck', anim: 'cross', limb: 'RightHand', startup: 6, active: 2, recovery: 13, damage: 5, stun: 17, push: 2.2, weight: 'light', shape: front(1.26), lunge: 5 }, P2),
    p3: strike('p3', {
  name: 'Wing Elbow',
  anim: 'wingElbow',
  limb: 'LeftForeArm',
  startup: 9,
  active: 3,
  recovery: 19,
  damage: 7,
  stun: 25,
  push: 5.5,
  weight: 'medium',
  shape: front(1.25),
  lunge: 6
}, {
  chain: {
    kick: 'k2'
  }
}),
    k1: strike('k1', { name: 'Snap Kick', anim: 'roundhouse', limb: 'RightFoot', startup: 9, active: 3, recovery: 14, damage: 7, stun: 22, push: 3.6, weight: 'medium', shape: front(1.55), lunge: 4.5 }, K1),
    k2: strike('k2', {
  name: 'Comet Tail',
  anim: 'skyWheel',
  limb: 'RightFoot',
  startup: 13,
  active: 4,
  recovery: 20,
  damage: 11,
  stun: 0,
  push: 7,
  lift: 5,
  weight: 'heavy',
  shape: front(1.55),
  lunge: 6
}),
    hp: strike('hp', { name: 'Rising Spur', anim: 'uppercut', limb: 'RightHand', startup: 16, active: 4, recovery: 25, damage: 11, stun: 0, push: 2.6, lift: 8.2, guard: 26, weight: 'heavy', shape: front(1.1, 0.4, 2.4), lunge: 7 }),
    hk: strike('hk', { name: 'Casque Drop', anim: 'axeKick', limb: 'RightFoot', startup: 18, active: 5, recovery: 22, damage: 15, stun: 0, push: 5, lift: 4, guard: 40, weight: 'heavy', shape: front(1.5, 0.2, 2.4), lunge: 6.5 }),
    air: strike('air', { name: 'Stoop', anim: 'airKick', limb: 'RightFoot', startup: 6, active: 14, recovery: 8, damage: 8, stun: 25, push: 4, weight: 'medium', shape: front(1.35, -0.5, 1.5, 0.35) }),
    ...ground({ names: ['Shin Peck', 'Skim', 'Stooping Dive', 'Fledged'], slow: 0.94, reach: 0.96, dmg: 0.85, slideSpeed: 10.4, dive: 8.5, toss: [6, 6.5] }),
    special: {
      id: 'special', name: 'Comet Dash', anim: 'comet', limb: 'RightFoot', total: 48, invulnerable: [6, 14],
      motion: [{ from: 9, to: 27, speed: 14, up: 2.6 }],
      hits: [{ from: 11, to: 28, shape: front(1.25, 0, 1.9, 0.4), damage: 14, stun: 0, push: 9, lift: 4.8, guardDamage: 24, weight: 'special' }],
    },
    ultimate: {
      id: 'ultimate', name: 'Skyfall', anim: 'skyfall', limb: 'RightFoot', total: 118, invulnerable: [0, 84],
      motion: [{ from: 18, to: 46, speed: 12, home: true, up: 12 }, { from: 50, to: 64, speed: 5, home: true, up: -24 }], hits: [burst(58, around(2.9, -3, 2), 33, 7, 8.5)],
    },
  },
  voltgrave: {
    p1: strike('p1', { name: 'Toll', anim: 'cross', limb: 'RightHand', startup: 8, active: 3, recovery: 14, damage: 4, stun: 20, push: 2.6, weight: 'light', shape: front(1.38), lunge: 3.5 }, P1),
    p2: strike('p2', { name: 'Second Toll', anim: 'hook', limb: 'LeftHand', startup: 9, active: 4, recovery: 17, damage: 6, stun: 23, push: 3.2, weight: 'medium', shape: front(1.4), lunge: 4 }, P2),
   p3: strike('p3', {
  name: 'Gravedigger',
  anim: 'gravePalm',
  limb: 'RightHand',
  startup: 15,
  active: 4,
  recovery: 26,
  damage: 10,
  stun: 0,
  push: 6,
  lift: 4,
  guard: 28,
  weight: 'heavy',
  shape: front(1.4, 0, 2.5),
  lunge: 4
}),
    k1: strike('k1', { name: 'Lid Kick', anim: 'frontKick', limb: 'RightFoot', startup: 12, active: 4, recovery: 18, damage: 8, stun: 25, push: 6, weight: 'medium', shape: front(1.58), lunge: 3 }, K1),
    k2: strike('k2', { name: 'Pallbearer', anim: 'spinKick', limb: 'RightFoot', startup: 16, active: 5, recovery: 24, damage: 11, stun: 0, push: 7, lift: 5, weight: 'heavy', shape: front(1.5), lunge: 4 }),
    hp: strike('hp', { name: 'Exhumation', anim: 'uppercut', limb: 'RightHand', startup: 22, active: 4, recovery: 29, damage: 16, stun: 0, push: 3, lift: 8, guard: 40, weight: 'heavy', shape: front(1.5, 0.4, 2.8), lunge: 7 }),
    hk: strike('hk', { name: 'Ground Fault', anim: 'sweep', limb: 'RightFoot', startup: 20, active: 5, recovery: 27, damage: 13, stun: 0, push: 5, lift: 4.6, guard: 30, weight: 'heavy', shape: around(2, 0, 0.7), lunge: 3 }),
    air: strike('air', { name: 'Downstroke', anim: 'airKick', limb: 'RightFoot', startup: 8, active: 14, recovery: 11, damage: 9, stun: 26, push: 5, weight: 'medium', shape: front(1.4, -0.5, 1.6, 0.4) }),
    ...ground({ names: ['Toe Tag', 'Undertow', 'Lowering', 'Interment'], slow: 1.12, reach: 1.12, dmg: 1.1, slideSpeed: 7.8, dive: 4.5, toss: [8, 5.5] }),
    special: {
      id: 'special', name: 'Arc Procession', anim: 'cast', limb: 'RightHand', total: 58, hits: [],
      projectiles: [[18, 0], [26, -14], [34, 14]].map(([at, angle]) => ({ kind: 'arc', at, speed: 12.5, angle, radius: 0.3, height: 1.2, low: 0.7, life: 80, hit: { damage: 8, stun: 28, push: 4, lift: 0, guardDamage: 14, weight: 'special' } })),
    },
    ultimate: {
      id: 'ultimate', name: 'Last Rites', anim: 'ninth', limb: 'RightHand', total: 136, invulnerable: [0, 96],
      motion: [{ from: 16, to: 44, speed: 6, home: true }],
      // Three widening rings. Jump or dodge each one in turn.
      hits: [burst(62, around(2.6, -0.5, 1.1), 14, 6, 5), burst(78, around(4.2, -0.5, 1.1), 14, 6, 5), burst(94, around(5.8, -0.5, 1.1), 14, 8, 8)],
    },
  },
};
