import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Clip } from '../clips';
import { BONES, PARENT, type Bone, type Joints } from '../rig';
import { clamp, smoothstep, type V3 } from '../sdf';

/** Foot target: ball x, lift, z, then pitch and yaw in degrees. */
export type Step = [number, number, number, number, number];
/** Weapon direction as [azimuth, elevation] in degrees. 0,0 points forward; positive azimuth is to the fighter's left. */
export type Aim = [number, number];

/**
 * A weapon pose. Hands are fist positions in the fighter's own space, not wrists, so a shaft can run
 * exactly through both of them. Weapon directions blend as angles, which lets a swing pass 180 degrees.
 */
export interface Pose {
  hips: V3; hipsRot: V3; spine: V3; head: V3; shrug: number;
  right: V3; left: V3;
  /** Direction of the shaft in the right and left hand. */
  aimR: Aim; aimL: Aim;
  /** 1 puts the left hand on the right hand's weapon, `along` metres towards its tip. */
  join: number; along: number;
  elbowR: V3; elbowL: V3;
  feet: [Step, Step];
  /** Turns the whole pose about the vertical axis, in degrees. */
  turn: number;
  /** Bare hands: the wrist stays in line with the forearm instead of turning to hold a shaft. */
  straight?: boolean;
}
const RAD = Math.PI / 180;
const v3 = (a: V3) => new Vector3(...a);
export const euler = (d: V3) => new Quaternion().setFromEuler(new Euler(d[0] * RAD, d[1] * RAD, d[2] * RAD, 'YXZ'));
export const direction = ([az, el]: Aim, turn = 0) => {
  const a = (az + turn) * RAD, e = el * RAD;
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
};
const basis = (dir: Vector3, pole: Vector3) => {
  const y = dir.clone().normalize(), z = pole.clone().addScaledVector(y, -pole.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z));
};
export interface Solved { local: Map<Bone, Quaternion>; hips: Vector3; fist: Vector3; dir: Vector3 }
/** Wrist to the middle of the closed fist, along the forearm. */
export const FIST = 0.086;

/** Bends the wrist the shortest way that lines the shaft up with `dir`. The shaft runs along the hand's own Z axis. */
const gripRotation = (forearm: Quaternion, dir: Vector3) =>
  new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1).applyQuaternion(forearm), dir).multiply(forearm);

export function solve(j: Joints, p: Pose): Solved {
  const about = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), p.turn * RAD), spun = (a: V3) => v3(a).applyQuaternion(about);
  const rest = (b: Bone) => v3(j[b]), world = new Map<Bone, Quaternion>(), pos = new Map<Bone, Vector3>();
  const place = (b: Bone, q: Quaternion) => {
    const par = PARENT[b];
    pos.set(b, par ? rest(b).sub(rest(par)).applyQuaternion(world.get(par)!).add(pos.get(par)!) : rest(b).add(spun(p.hips)));
    world.set(b, q);
  };
  const yawed = (a: V3): V3 => [a[0], a[1] + p.turn, a[2]], third = euler([p.spine[0] / 3, p.spine[1] / 3, p.spine[2] / 3]);
  place('Hips', euler(yawed(p.hipsRot)));
  for (const [b, par] of [['Spine', 'Hips'], ['Spine1', 'Spine'], ['Spine2', 'Spine1']] as const) place(b, world.get(par)!.clone().multiply(third));
  const chest = world.get('Spine2')!, gaze = euler(yawed(p.head));
  place('Neck', chest.clone().slerp(gaze, 0.5)); place('Head', gaze);

  const limb = (a: Bone, b: Bone, c: Bone, target: Vector3, pole: Vector3, restPole: Vector3) => {
    const root = pos.get(a)!, l1 = rest(b).distanceTo(rest(a)), l2 = rest(c).distanceTo(rest(b));
    const to = target.clone().sub(root), d = clamp(to.length(), Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.997);
    to.normalize();
    const bend = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    const knee = root.clone().addScaledVector(to, l1 * cos).addScaledVector(bend, l1 * sin), end = root.clone().addScaledVector(to, d);
    const q = (from: Bone, next: Bone, dir: Vector3) => basis(dir, bend).multiply(basis(rest(next).sub(rest(from)), restPole).invert());
    place(a, q(a, b, knee.clone().sub(root))); place(b, q(b, c, end.sub(knee)));
  };
  /** Solves an arm so the fist, not the wrist, lands on the target. */
  const arm = (side: 'Left' | 'Right', fist: Vector3, dir: Vector3, elbow: V3) => {
    const s = side === 'Left' ? 1 : -1, B = (n: string) => (side + n) as Bone, restArm = rest(B('Hand')).sub(rest(B('ForeArm'))).normalize();
    // Raised hands lift the shoulder with them, as a real clavicle does.
    const raise = clamp((fist.y - pos.get('Spine2')!.y - 0.1) * 40, 0, 20);
    place(B('Shoulder'), chest.clone().multiply(euler([0, 0, s * (p.shrug + raise)]))); place(B('Arm'), chest.clone());
    const pole = spun(elbow), wrist = fist.clone();
    let q = new Quaternion();
    for (let i = 0; i < 5; i++) {
      limb(B('Arm'), B('ForeArm'), B('Hand'), wrist, pole, new Vector3(0, 0, -1));
      place(B('Hand'), world.get(B('ForeArm'))!.clone());
      q = p.straight ? world.get(B('ForeArm'))!.clone() : gripRotation(world.get(B('ForeArm'))!, dir);
      wrist.copy(fist).sub(restArm.clone().multiplyScalar(FIST).applyQuaternion(q));
    }
    place(B('Hand'), q);
    return restArm.clone().multiplyScalar(FIST).applyQuaternion(q).add(pos.get(B('Hand'))!);
  };
  const dirR = direction(p.aimR, p.turn), fistR = arm('Right', spun(p.right), dirR, p.elbowR);
  const joined = fistR.clone().addScaledVector(dirR, p.along), free = spun(p.left);
  const dirL = direction(p.aimL, p.turn).lerp(dirR, p.join).normalize();
  arm('Left', free.lerp(joined, p.join), dirL, p.elbowL);

  (['Left', 'Right'] as const).forEach((side, i) => {
    const s = i ? -1 : 1, B = (n: string) => (side + n) as Bone, [x, lift, z, pitch, yaw] = p.feet[i];
    const fq = euler([pitch, yaw + p.turn, 0]), ankle = rest(B('Foot')).sub(rest(B('ToeBase'))).applyQuaternion(fq).add(spun([x, j.LeftToeBase[1] + lift, z]));
    place(B('UpLeg'), world.get('Hips')!.clone());
    limb(B('UpLeg'), B('Leg'), B('Foot'), ankle, spun([Math.sin(yaw * RAD) * 0.9 + s * 0.18, 0.1, Math.cos(yaw * RAD * 0.8)]), new Vector3(0, 0, 1));
    place(B('Foot'), fq); place(B('ToeBase'), euler([pitch > 0 ? pitch * 0.25 : pitch, yaw + p.turn, 0]));
  });
  const local = new Map<Bone, Quaternion>();
  for (const b of BONES) { const par = PARENT[b]; local.set(b, par ? world.get(par)!.clone().invert().multiply(world.get(b)!) : world.get(b)!.clone()); }
  return { local, hips: pos.get('Hips')!, fist: fistR, dir: dirR };
}

export function mix(a: Pose, b: Pose, k: number): Pose {
  const n = (p: number, q: number) => p + (q - p) * k, l = <T extends number[]>(p: T, q: T) => p.map((x, i) => n(x, q[i])) as T;
  return {
    hips: l(a.hips, b.hips), hipsRot: l(a.hipsRot, b.hipsRot), spine: l(a.spine, b.spine), head: l(a.head, b.head), shrug: n(a.shrug, b.shrug),
    right: l(a.right, b.right), left: l(a.left, b.left), aimR: l(a.aimR, b.aimR), aimL: l(a.aimL, b.aimL), join: n(a.join, b.join), along: n(a.along, b.along),
    elbowR: l(a.elbowR, b.elbowR), elbowL: l(a.elbowL, b.elbowL), feet: [l(a.feet[0], b.feet[0]), l(a.feet[1], b.feet[1])], turn: n(a.turn, b.turn), straight: a.straight,
  };
}

/** `ease` shapes the move INTO the key: `snap` accelerates and hits, `out` arrives and settles, `flow` keeps constant speed. */
export interface Key { at: number; pose: Pose; ease?: 'snap' | 'out' | 'flow' }
export function sample(keys: Key[], at: number): Pose {
  let i = 0;
  while (i < keys.length - 2 && at > keys[i + 1].at) i++;
  const a = keys[i], b = keys[i + 1], u = clamp((at - a.at) / Math.max(1e-3, b.at - a.at));
  return mix(a.pose, b.pose, b.ease === 'snap' ? u * u * (1.7 - 0.7 * u) : b.ease === 'out' ? 1 - (1 - u) ** 2.4 : b.ease === 'flow' ? u : smoothstep(0, 1, u));
}

export function bake(j: Joints, name: string, ticks: number, loop: boolean, pose: (tick: number) => Pose, speed?: number, every = 2): Clip {
  return bakeLocal(name, ticks, loop, (t) => { const s = solve(j, pose(t)); return { local: s.local, hips: s.hips }; }, speed, every);
}
export function bakeLocal(name: string, ticks: number, loop: boolean, at: (tick: number) => { local: Map<Bone, Quaternion>; hips: Vector3 }, speed?: number, every = 2): Clip {
  const duration = ticks / 60, frames = Math.max(2, Math.round(ticks / every)), times: number[] = [], hips: number[] = [];
  const rotations = Object.fromEntries(BONES.map((b) => [b, [] as number[]])) as Record<Bone, number[]>, last = new Map<Bone, Quaternion>();
  for (let i = 0; i <= frames; i++) {
    const t = i / frames, s = at(loop && i === frames ? 0 : t * ticks);
    times.push(t * duration); hips.push(...s.hips.toArray());
    for (const b of BONES) {
      const q = s.local.get(b)!.clone(), p = last.get(b);
      if (p && p.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      last.set(b, q); rotations[b].push(q.x, q.y, q.z, q.w);
    }
  }
  return { name, duration, loop, speed, times, rotations, hips };
}
