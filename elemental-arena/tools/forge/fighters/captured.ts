import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { Quaternion, Vector3 } from 'three';
import type { StrikeLimb } from '../../../packages/game-config/src/types';
import { BONES, PARENT, type Bone, type Joints } from '../rig';
import { clamp, smoothstep } from '../sdf';

/** Motions of real martial artists, from KungFuAthleteBot (MIT, Zhongxiang Lei). World rotations at 30 frames a second. */
const DATA = JSON.parse(gunzipSync(readFileSync(fileURLToPath(new URL('../assets/kungfu.json.gz', import.meta.url)))).toString()) as Record<string, { fps: number; frames: number; world: Record<Bone, number[]> }>;
export type Limb = StrikeLimb;
/** A passage of a routine: where it starts, the frame of impact, and where it ends. */
export interface Passage { take: keyof typeof DATA & string; from: number; hit: number; to: number; limb: Limb; /** Height of the leap in metres, if the feet leave the ground. */ leap?: number; /** Extra turn in degrees. */ yaw?: number }
export interface Frame { local: Map<Bone, Quaternion>; hips: Vector3 }

const T_POSE: Partial<Record<Bone, Vector3>> = Object.fromEntries((['Left', 'Right'] as const).flatMap((s) => { const x = s === 'Left' ? 1 : -1; return [[`${s}Arm`, new Vector3(x, 0, 0)], [`${s}ForeArm`, new Vector3(x, 0, 0)], [`${s}Hand`, new Vector3(x, 0, 0)], [`${s}UpLeg`, new Vector3(0, -1, 0)], [`${s}Leg`, new Vector3(0, -1, 0)]]; }));
const NEXT: Partial<Record<Bone, Bone>> = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };

/** Positions of every joint for a pose, in the fighter's own space. */
export function joints(j: Joints, f: Frame): Record<Bone, Vector3> & { q: Record<Bone, Quaternion> } {
  const pos = {} as Record<Bone, Vector3>, q = {} as Record<Bone, Quaternion>;
  for (const b of BONES) { const p = PARENT[b]; if (!p) { pos[b] = f.hips.clone(); q[b] = f.local.get(b)!.clone(); } else { pos[b] = new Vector3(...j[b]).sub(new Vector3(...j[p])).applyQuaternion(q[p]).add(pos[p]); q[b] = q[p].clone().multiply(f.local.get(b)!); } }
  return Object.assign(pos, { q });
}
/** The striking part of a limb: base and tip. */
export function striker(j: Joints, f: Frame, limb: Limb): [Vector3, Vector3] {
  const p = joints(j, f), side = limb[0] === 'L' ? 'Left' : 'Right';
  if (limb[1] === 'H') { const a = p[`${side}ForeArm` as Bone], b = p[`${side}Hand` as Bone], d = b.clone().sub(a).normalize(); return [a.clone().lerp(b, 0.5), b.clone().addScaledVector(new Vector3(...j[`${side}Hand` as Bone]).sub(new Vector3(...j[`${side}ForeArm` as Bone])).normalize().applyQuaternion(p.q[`${side}Hand` as Bone]).lerp(d, 0.5), 0.13)]; }
  const past = (a: Bone, b: Bone, from: number, beyond: number): [Vector3, Vector3] => { const d = p[b].clone().sub(p[a]).normalize(); return [p[a].clone().lerp(p[b], from), p[b].clone().addScaledVector(d, beyond)]; };
  if (limb === 'RE') return past('RightArm', 'RightForeArm', 0.4, 0.08); if (limb === 'RK') return past('RightUpLeg', 'RightLeg', 0.4, 0.12);
  const toe = p[`${side}ToeBase` as Bone]; return [p[`${side}Leg` as Bone].clone().lerp(p[`${side}Foot` as Bone], 0.35), toe.clone().add(new Vector3(0, 0, 0.07).applyQuaternion(p.q[`${side}ToeBase` as Bone]))];
}

/** Plays a passage on our skeleton, turned so the blow lands straight ahead and the feet stay on the ground. */
export function passage(j: Joints, s: Passage): (frame: number) => Frame {
  const d = DATA[s.take]; if (!d) throw new Error(`No captured take ${s.take}`);
  const align = new Map<Bone, Quaternion>(); for (const b of BONES) { const n = NEXT[b], t = T_POSE[b], q = new Quaternion(); if (n && t) { const from = n === b ? (b.replace('Hand', 'ForeArm') as Bone) : b; q.setFromUnitVectors(new Vector3(...j[n === b ? b : n]).sub(new Vector3(...j[from])).normalize(), t); } align.set(b, q); }
  const raw = (frame: number, turn: Quaternion): Frame => {
    const i = clamp(Math.floor(frame), 0, d.frames - 2), u = clamp(frame - i), world = new Map<Bone, Quaternion>(), local = new Map<Bone, Quaternion>();
    for (const b of BONES) world.set(b, turn.clone().multiply(new Quaternion().fromArray(d.world[b], i * 4).slerp(new Quaternion().fromArray(d.world[b], i * 4 + 4), u)).multiply(align.get(b)!));
    for (const b of BONES) { const p = PARENT[b]; local.set(b, p ? world.get(p)!.clone().invert().multiply(world.get(b)!) : world.get(b)!); }
    return { local, hips: new Vector3(0, j.Hips[1], 0) };
  };
  const [, tip] = striker(j, raw(s.hit, new Quaternion()), s.limb), turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.atan2(tip.x, tip.z) + ((s.yaw ?? 0) * Math.PI) / 180);
  const low = (f: Frame) => { const p = joints(j, f); return Math.min(p.LeftToeBase.y - j.LeftToeBase[1], p.RightToeBase.y - j.RightToeBase[1], p.LeftFoot.y - j.LeftFoot[1], p.RightFoot.y - j.RightFoot[1]); };
  return (frame) => {
    const f = raw(frame, turn); f.hips.y -= low(f); if (s.leap) { const a = s.from + (s.hit - s.from) * 0.35, b = s.hit + (s.to - s.hit) * 0.55, u = clamp((frame - a) / (b - a)); f.hips.y += s.leap * 4 * u * (1 - u); } return f;
  };
}
/** Joins two poses bone by bone. */
export const blendFrames = (a: Frame, b: Frame, k: number): Frame => k <= 0 ? a : k >= 1 ? b : { local: new Map(BONES.map((n) => [n, a.local.get(n)!.clone().slerp(b.local.get(n)!, k)])), hips: a.hips.clone().lerp(b.hips, k) };
export const ease = (k: number) => smoothstep(0, 1, clamp(k));
