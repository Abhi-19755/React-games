import { Vector3 } from 'three';
import { ACTION as T, MOVES, moveLength } from '../../../packages/game-config/src/moves';
import type { AbilitySpec, MoveSpec, WarriorId } from '../../../packages/game-config/src/types';
import { WARRIORS } from '../../../packages/game-config/src/warriors';
import type { Clip } from '../clips';
import type { Bone, Joints } from '../rig';
import { smoothstep, type V3 } from '../sdf';
import { BEARING, BLOWS, CASTS, PERFORMED } from './blows';
import { blendFrames, ease, passage, striker, type Frame } from './captured';
import { bake, bakeLocal, mix, sample, solve, type Key, type Pose, type Step } from './pose';
import { frameAt, strideSpeed, type Motions } from './bodyClips';
import type { Motion } from './retarget';

const P = (base: Pose, o: Partial<Pose>): Pose => ({ ...base, ...o });

function attack(j: Joints, w: WarriorId, m: MoveSpec): Clip {
  const base = BEARING[w].stance, name = `${w}_${m.key}`, total = moveLength(m), hit = m.startup, end = hit + m.active, real = PERFORMED[m.blow];
  if (real) {
    const play = passage(j, real), s = solve(j, base), rest: Frame = { local: s.local, hips: s.hips };
    return bakeLocal(name, total, false, (t) => {
      const peak = hit + m.active * 0.5, f = t < peak ? real.from + (real.hit - real.from) * (t / peak) ** 1.15 : real.hit + (real.to - real.hit) * ((t - peak) / (total - peak)) ** 0.8;
      return blendFrames(rest, play(f), Math.min(ease(t / (hit * 0.55)), ease((total - t) / (m.recovery * 0.75))));
    }, undefined, 1);
  }
  const b = BLOWS[m.blow]; if (!b) throw new Error(`No blow named ${m.blow}`);
  const wind = P(base, b.wind), last = P(base, b.end), done = P(base, { turn: b.turn ?? 0 });
  const keys: Key[] = [{ at: 0, pose: base }, { at: hit * (b.slow ? 0.62 : 0.68), pose: wind, ease: 'out' }, { at: hit - 1, pose: mix(wind, P(base, b.mid ?? b.end), 0.06) }];
  // A turning blow comes round to the front halfway through the ticks in which it can hit.
  const arrive = b.turn ? hit + m.active * 0.62 : end;
  if (b.mid) keys.push({ at: hit + m.active * (b.turn ? 0.2 : 0.45), pose: P(base, b.mid), ease: 'flow' });
  keys.push({ at: arrive, pose: last, ease: b.mid ? 'flow' : 'out' }, { at: end + m.recovery * 0.3, pose: b.hold ? P(base, b.hold) : mix(last, done, 0.06), ease: 'out' }, { at: total, pose: done });
  return bake(j, name, total, false, (t) => sample(keys, t), undefined, 1);
}
/** Base and tip of the striking limb for every tick it can hit, in the fighter's own space. */
export type StrikePath = { from: number; rows: number[][] };
export function strikePath(j: Joints, m: MoveSpec, clip: Clip): StrikePath {
  const rows: number[][] = [], from = m.startup - 1;
  for (let t = from; t <= m.startup + m.active; t++) rows.push(striker(j, frameAt(clip, t / 60), m.limb).flatMap((p) => p.toArray()).map((n) => Math.round(n * 1000) / 1000));
  return { from, rows };
}
function cast(j: Joints, w: WarriorId, a: AbilitySpec, slot: number): Clip {
  const base = BEARING[w].stance, keys: Key[] = [{ at: 0, pose: base }], list = CASTS[a.clip]; if (!list) throw new Error(`No gesture named ${a.clip}`);
  let turn = 0;
  for (const k of list) { const at = typeof k.at === 'number' ? k.at * a.length : a.release + Number(k.at.slice(1)); turn = k.pose.turn ?? turn; keys.push({ at: Math.max(1, Math.min(a.length - 1, at)), pose: P(base, { turn, ...k.pose }), ease: k.ease }); }
  keys.push({ at: a.length, pose: P(base, { turn }) }); return bake(j, `${w}_c${slot}`, a.length, false, (t) => sample(keys, t), undefined, 1);
}

export function warriorClips(j: Joints, w: WarriorId, motions: Motions): { clips: Clip[]; paths: Record<string, StrikePath> } {
  const { stance: base, carry, guard, idleTicks, sway } = BEARING[w], TAU = Math.PI * 2, clips: Clip[] = [], paths: Record<string, StrikePath> = {};
  const seq = (name: string, ticks: number, keys: Key[]) => bake(j, `${w}_${name}`, ticks, false, (t) => sample(keys, t));
  for (const m of Object.values(MOVES[w])) { const c = attack(j, w, m); clips.push(c); paths[m.key] = strikePath(j, m, c); }
  [...WARRIORS[w].abilities, WARRIORS[w].ultimate].forEach((a, i) => clips.push(cast(j, w, a, i)));
  if (w === 'vidyut') { const keys: Key[] = [{ at: 0, pose: base }, ...CASTS.counterStrike.map((k) => ({ at: (k.at as number) * 34, pose: P(base, k.pose), ease: k.ease })), { at: 34, pose: base }]; clips.push(bake(j, `${w}_counterStrike`, 34, false, (t) => sample(keys, t), undefined, 1)); }

  clips.push(bake(j, `${w}_idle`, idleTicks, true, (t) => {
    const a = (t / idleTicks) * TAU, b = Math.sin(a), c = Math.sin(a + 0.8), d = Math.sin(a * 2 + 0.4);
    return P(base, {
      hips: [base.hips[0] + 0.007 * sway * Math.sin(a + 2), base.hips[1] - 0.008 * sway * b, base.hips[2] + 0.005 * sway * c], hipsRot: [base.hipsRot[0], base.hipsRot[1] + 0.8 * sway * c, base.hipsRot[2]], spine: [base.spine[0] + 1.2 + 1.4 * b, base.spine[1] + sway * c, 0], shrug: base.shrug + 1.8 * b,
      right: [base.right[0] - 0.006 * sway * d, base.right[1] + 0.011 * sway * c, base.right[2] + 0.009 * sway * b], left: [base.left[0] + 0.006 * sway * d, base.left[1] + 0.013 * sway * Math.sin(a + 1.7), base.left[2] + 0.007 * sway * c],
    });
  }));

  // Legs and spine come from motion data; the arms are drawn towards how this warrior carries them.
  const held = solve(j, P(base, { hips: [0, 0, 0], hipsRot: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0], ...carry.pose })).local, arms = (side: string) => ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((n) => (side + n) as Bone);
  const carried = (name: string, m: Motion, speed: number, share: number) => clips.push(bakeLocal(`${w}_${name}`, Math.round(m.duration * 60), true, (t) => { const s = m.at(Math.min(m.duration, t / 60)); for (const [side, k] of [['Right', carry.right], ['Left', carry.left]] as const) for (const b of arms(side)) s.local.get(b)!.slerp(held.get(b)!, k * share); return s; }, speed));
  carried('walk', motions.walk, strideSpeed(j, motions.walk), 1); carried('run', motions.run, strideSpeed(j, motions.run), 1); carried('sprint', motions.sprint, strideSpeed(j, motions.sprint), w === 'vidyut' || w === 'vayu' ? 1 : 0.6);

  const shuffle = (name: string, dx: number, dz: number) => {
    const ticks = 38, speed = 3, planted = 0.6, reach = (speed * (ticks / 60) * planted) / 2;
    const step = (p: number, f: Step): Step => { p -= Math.floor(p); const u = p < planted ? p / planted : (p - planted) / (1 - planted), c = p < planted ? 1 - 2 * u : -1 + 2 * smoothstep(0, 1, u); return [f[0] * (dx ? 0.8 : 1) + dx * reach * c, p < planted ? 0 : 0.075 * Math.sin(Math.PI * u), f[2] * (dz ? 0.35 : 0.8) + dz * reach * c, p < planted ? 20 * smoothstep(0.65, 1, u) : 20 * (1 - u), f[4]]; };
    clips.push(bake(j, `${w}_${name}`, ticks, true, (t) => { const p = t / ticks, a = p * TAU; return P(base, { hips: [base.hips[0], Math.min(base.hips[1], -0.1) - 0.014 * Math.cos(a * 2), 0], hipsRot: [base.hipsRot[0] + dz * 4, base.hipsRot[1] * 0.7 + 4 * Math.sin(a), -dx * 4], feet: [step(p, base.feet[0]), step(p + 0.5, base.feet[1])] }); }, speed));
  };
  shuffle('stepF', 0, 1); shuffle('stepB', 0, -1); shuffle('stepL', 1, 0); shuffle('stepR', -1, 0);

  const block = P(base, guard), back = (v: V3, y: number, z: number): V3 => [v[0], v[1] + y, v[2] + z];
  const punched = P(block, { hips: back(block.hips, -0.05, -0.14), spine: [block.spine[0] - 10, block.spine[1], 0], right: back(block.right, 0, -0.1), left: back(block.left, 0, -0.1) }), beat = P(block, { hips: [0, -0.16, 0.1], hipsRot: [4, 20, 0], spine: [4, 24, 0], left: [0.44, 1.46, 0.46], right: [-0.1, 1.3, 0.42] });
  clips.push(bake(j, `${w}_block`, 72, true, (t) => P(block, { spine: [block.spine[0] + Math.sin((t / 72) * TAU), block.spine[1], 0] })), seq('guardHit', T.guardHit, [{ at: 0, pose: block }, { at: 3, pose: punched, ease: 'snap' }, { at: T.guardHit, pose: block }]), seq('parry', T.parry, [{ at: 0, pose: block }, { at: 4, pose: beat, ease: 'snap' }, { at: 9, pose: beat }, { at: T.parry, pose: base }]));

  const bow = P(base, { hips: [0, -0.02, 0], hipsRot: [18, 0, 0], spine: [22, 0, 0], head: [18, 0, 0], right: [-0.03, 1.22, 0.32], left: [0.05, 1.24, 0.3], aimR: [90, 0], feet: [[0.09, 0, 0.02, 0, 6], [-0.09, 0, 0.02, 0, -6]] }), upright = P(bow, { hipsRot: [0, 0, 0], spine: [-2, 0, 0], head: [0, 0, 0], right: [-0.03, 1.3, 0.3], left: [0.05, 1.32, 0.28] });
  clips.push(seq('intro', T.intro, [{ at: 0, pose: upright }, { at: 24, pose: upright }, { at: 48, pose: bow }, { at: 62, pose: bow }, { at: 84, pose: upright }, { at: 104, pose: base, ease: 'out' }, { at: T.intro, pose: base }]));
  const arms1: Record<WarriorId, Partial<Pose>> = { agni: { right: [-0.16, 2.02, 0.14], left: [0.34, 1.06, 0.1], elbowR: [-1, 0.1, 0.2], spine: [-8, 10, 0] }, varuna: { right: [-0.16, 1.18, 0.32], left: [0.4, 1.36, 0.42], spine: [0, -12, 0] }, prithvi: { right: [-0.1, 1.26, 0.28], left: [0.1, 1.18, 0.3], elbowR: [-1, -0.2, 0.2], elbowL: [1, -0.2, 0.2], shrug: 6 }, vayu: { right: [-0.6, 1.6, 0], left: [0.6, 1.6, 0], hipsRot: [-4, 0, 0], feet: [[0.06, 0.42, 0.16, 40, 0], [-0.05, 0, 0, 0, -14]] }, vidyut: { right: [-0.32, 0.92, -0.04], left: [0.16, 1.52, 0.4], aimL: [-84, 30], spine: [-2, -24, 0], hipsRot: [0, -30, 0] } };
  const pride = P(P(upright, { feet: plantWide(w === 'prithvi' ? 0.26 : 0.14) }), arms1[w]);
  clips.push(seq('victory', T.victory, [{ at: 0, pose: base }, { at: 30, pose: P(upright, { feet: plantWide(0.14) }) }, { at: 62, pose: pride, ease: 'out' }, { at: 110, pose: P(pride, { spine: [pride.spine[0] - 4, pride.spine[1], 0], head: [-6, 0, 0] }) }, { at: T.victory, pose: pride }]));
  return { clips, paths };
}
const plantWide = (w: number): [Step, Step] => [[w, 0, 0.06, 0, 14], [-w, 0, -0.04, 0, -20]];
/** Where each hand is when an ability is released, so effects leave from the palm. */
export function palms(j: Joints, clip: Clip, tick: number): number[] {
  const f = frameAt(clip, tick / 60); return (['RH', 'LH'] as const).flatMap((l) => striker(j, f, l)[1].toArray()).map((n) => Math.round(n * 100) / 100);
}
export type { Vector3 };
