import { Quaternion, Vector3 } from 'three';
import { ACTION as T } from '../../../packages/game-config/src/moves';
import type { Clip } from '../clips';
import type { Bone, Joints } from '../rig';
import type { V3 } from '../sdf';
import { E_L, E_R } from './arts';
import type { Frame } from './captured';
import { bake, bakeLocal, sample, type Key, type Pose } from './pose';
import type { Motion } from './retarget';

const P = (base: Pose, o: Partial<Pose>): Pose => ({ ...base, ...o });
export interface Motions { walk: Motion; run: Motion; sprint: Motion; roll: Motion; death: Motion }
/** Reads a pose back out of a baked clip. */
export function frameAt(clip: Clip, time: number): Frame {
  let i = 0; while (i < clip.times.length - 2 && clip.times[i + 1] < time) i++;
  const u = Math.min(1, Math.max(0, (time - clip.times[i]) / (clip.times[i + 1] - clip.times[i])));
  return { local: new Map((Object.keys(clip.rotations) as Bone[]).map((b) => [b, new Quaternion().fromArray(clip.rotations[b], i * 4).slerp(new Quaternion().fromArray(clip.rotations[b], i * 4 + 4), u)])), hips: new Vector3().fromArray(clip.hips, i * 3).lerp(new Vector3().fromArray(clip.hips, i * 3 + 3), u) };
}
/** Ground speed a cycle was made for: how fast the planted foot travels backwards. */
export function strideSpeed(j: Joints, m: Motion) {
  const at = (t: number) => {
    const s = m.at(t), rot = s.local.get('Hips')!.clone(), pos = s.hips.clone();
    for (const [b, p] of [['LeftUpLeg', 'Hips'], ['LeftLeg', 'LeftUpLeg'], ['LeftFoot', 'LeftLeg'], ['LeftToeBase', 'LeftFoot']] as const) { pos.add(new Vector3(...j[b]).sub(new Vector3(...j[p])).applyQuaternion(rot)); rot.multiply(s.local.get(b)!); }
    return pos;
  };
  const n = 60, dt = m.duration / n, samples = Array.from({ length: n }, (_, i) => at(i * dt)), low = Math.min(...samples.map((s) => s.y));
  const v = samples.slice(1).map((s, i) => ({ y: s.y, v: -(s.z - samples[i].z) / dt })).filter((s) => s.y < low + 0.025 && s.v > 0).map((s) => s.v).sort((a, b) => a - b);
  return Math.round((v[Math.floor(v.length / 2)] ?? 1) * 100) / 100;
}

/** Clips every weapon shares: falling, being hit, rolling and dying. */
export function sharedClips(j: Joints, motions: Motions): Clip[] {
  const S = j.LeftArm[1], H = j.Hips[1];
  const stand: Pose = { hips: [0, -0.12, 0], hipsRot: [4, -10, 0], spine: [8, 0, 0], head: [2, 0, 0], shrug: 3, right: [-0.36, 1.06, 0.3], left: [0.36, 1.08, 0.28], aimR: [16, 24], aimL: [-16, 60], join: 0, along: 0, elbowR: E_R, elbowL: E_L, feet: [[0.16, 0, 0.2, 0, 8], [-0.16, 0.02, -0.2, 12, -34]], turn: 0 };
  const seq = (name: string, ticks: number, keys: Key[]) => bake(j, name, ticks, false, (t) => sample(keys, t));
  const fly = (tuck: number, spread: number): Pose => P(stand, { hips: [0, 0, 0], hipsRot: [8, -8, 0], spine: [8 + tuck * 8, 0, 0], right: [-0.44 - spread * 0.14, 1.12 + spread * 0.3, 0.2], left: [0.44 + spread * 0.14, 1.12 + spread * 0.34, 0.16], aimR: [-20, 30], feet: [[0.12, 0.12 + 0.34 * tuck, 0.18, 26, 6], [-0.12, 0.05 + 0.12 * tuck, -0.2, 50, -8]] });
  const crouch = P(stand, { hips: [0, -0.38, 0.02], hipsRot: [18, -6, 0], spine: [26, 0, 0], head: [4, 0, 0], right: [-0.42, 0.8, 0.3], left: [0.4, 0.78, 0.3] });
  const dash = (x: number, z: number): Pose => P(stand, { hips: [x * 0.1, -0.36, z * 0.1], hipsRot: [10 + z * 20, -10, -x * 24], spine: [14 + z * 8, 0, -x * 10], feet: [[0.17 + Math.max(x, 0) * 0.32, 0.02, 0.2 + z * 0.24, 10, 8], [-0.17 + Math.min(x, 0) * 0.32, 0.03, -0.2 + z * 0.24, 26, -30]] });
  const dodge = (d: string, x: number, z: number) => seq(`dodge${d}`, T.dodge, [{ at: 0, pose: stand }, { at: 5, pose: dash(x, z), ease: 'snap' }, { at: 15, pose: dash(x * 0.8, z * 0.8) }, { at: T.dodge, pose: stand }]);
  const jolt = (s: number): Pose => P(stand, { hips: [s * 0.04, -0.16, -0.1], hipsRot: [-6, -10 + s * 18, 0], spine: [-14, s * 18, s * 8], head: [-18, s * 24, s * 8], right: [-0.46, 1.12, 0.24], left: [0.44, 1.14, 0.2] });
  const fold = P(stand, { hips: [0, -0.24, -0.22], hipsRot: [26, -6, 0], spine: [38, 0, 0], head: [28, 0, 0], right: [-0.2, 0.92, 0.26], left: [0.16, 0.96, 0.22], feet: [[0.17, 0.01, 0.2, 4, 8], [-0.17, 0.04, -0.34, 30, -30]] });
  const flung = P(stand, { hips: [0, 0.04, -0.06], hipsRot: [-56, 0, 0], spine: [18, 0, 0], head: [-18, 0, 0], right: [-0.52, S - 0.1, 0.36], left: [0.54, S - 0.02, 0.4], feet: [[0.15, 0.62, 0.52, -10, 4], [-0.14, 0.4, 0.6, -4, -4]] });
  const lie = P(stand, { hips: [0, -H + 0.16, -0.1], hipsRot: [-86, 0, 0], spine: [-2, 0, 0], head: [-74, 10, 0], shrug: 0, right: [-0.6, 0.14, -0.4], left: [0.62, 0.14, -0.62], aimR: [-60, 0], aimL: [60, 0], elbowR: [-0.6, -0.2, 0.8], elbowL: [0.6, -0.2, 0.8], feet: [[0.2, 0.04, 0.76, -50, 20], [-0.18, 0.06, 0.52, 0, -12]] });
  const kneel = P(stand, { hips: [0, -0.46, 0], hipsRot: [14, 0, 0], spine: [34, 0, 0], head: [30, 0, 0], right: [-0.3, 0.62, 0.38], left: [0.3, 0.66, 0.36], aimR: [10, -30], feet: [[0.17, 0, 0.26, 0, 10], [-0.15, 0.07, -0.34, 62, -6]] });
  const reel = P(stand, { hips: [0, -0.18, -0.2], hipsRot: [-16, 14, 0], spine: [-20, 16, 0], head: [-10, 0, 0], right: [-0.62, 1.36, 0], left: [0.5, 1.5, 0.12], feet: [[0.17, 0.05, 0.22, -14, 10], [-0.2, 0.02, -0.42, 10, -40]] });
  const motionClip = (name: string, ticks: number, m: Motion, from = 0, to = 1) => bakeLocal(name, ticks, false, (t) => {
    const s = m.at((from + (to - from) * (t / ticks)) * m.duration);
    // Root motion is the simulation's job, so clips stay in place.
    s.hips.x = 0; s.hips.z = 0; return s;
  });
  return [
    seq('jump', 20, [{ at: 0, pose: crouch }, { at: 6, pose: P(fly(0, 0.3), { hips: [0, 0.02, 0] }), ease: 'snap' }, { at: 20, pose: fly(1, 0.6) }]),
    bake(j, 'fall', 48, true, (t) => fly(0.35 + 0.06 * Math.sin((t / 48) * Math.PI * 2), 1 + 0.1 * Math.cos((t / 48) * Math.PI * 2))),
    seq('land', T.land, [{ at: 0, pose: fly(0.2, 0.6) }, { at: 4, pose: crouch, ease: 'snap' }, { at: T.land, pose: stand }]),
    dodge('F', 0, 1), dodge('B', 0, -1), dodge('L', 1, 0), dodge('R', -1, 0),
    motionClip('death', T.death, motions.death),
    seq('hitA', T.hitLight, [{ at: 0, pose: stand }, { at: 3, pose: jolt(1), ease: 'snap' }, { at: T.hitLight, pose: stand }]),
    seq('hitB', T.hitLight, [{ at: 0, pose: stand }, { at: 3, pose: jolt(-1), ease: 'snap' }, { at: T.hitLight, pose: stand }]),
    seq('hitHeavy', T.hitHeavy, [{ at: 0, pose: stand }, { at: 4, pose: fold, ease: 'snap' }, { at: 14, pose: fold }, { at: T.hitHeavy, pose: stand }]),
    seq('stagger', T.stagger, [{ at: 0, pose: jolt(1) }, { at: 12, pose: kneel }, ...[18, 26, 34].map((at, i) => ({ at, pose: P(kneel, { spine: [34 + (i % 2 ? 4 : -4), 0, i % 2 ? 4 : -4], head: [30, i % 2 ? 8 : -8, 0] as V3 }) }) as Key), { at: T.stagger - 16, pose: kneel }, { at: T.stagger, pose: stand }]),
    seq('parried', T.parried, [{ at: 0, pose: jolt(1) }, { at: 7, pose: reel, ease: 'out' }, { at: 26, pose: reel }, { at: T.parried, pose: stand }]), seq('guardBreak', T.guardBreak, [{ at: 0, pose: jolt(-1) }, { at: 8, pose: P(reel, { right: [-0.62, 1.5, -0.1], left: [0.62, 1.5, -0.1] }), ease: 'out' }, { at: 22, pose: reel }, { at: 40, pose: kneel }, { at: T.guardBreak, pose: stand }]),
    seq('launched', T.launched, [{ at: 0, pose: jolt(0) }, { at: 8, pose: flung, ease: 'snap' }, { at: T.launched, pose: P(flung, { hipsRot: [-74, 0, 0] }) }]),
    seq('down', T.down, [{ at: 0, pose: P(flung, { hips: [0, -H + 0.32, -0.1], hipsRot: [-76, 0, 0] }) }, { at: 6, pose: lie, ease: 'snap' }, { at: T.down, pose: lie }]),
    seq('rise', T.rise, [{ at: 0, pose: lie }, { at: 16, pose: kneel }, { at: T.rise, pose: stand }]),
  ];
}
