import { Euler, Quaternion, Vector3, Matrix4 } from 'three';
import type { MoveId, MoveSpec } from '@voltgrave/shared';
import { combatClips } from './combatClips';
import { BONES, PARENT, type Bone, type Joints } from './rig';
import { clamp, smoothstep, type V3 } from './sdf';

export interface ClipStyle {
  walkSpeed: number; runSpeed: number; walkPeriod: number; runPeriod: number;
  /** Fighting stance: half width, half length, crouch. */
  stance: [number, number, number];
  /** Guard hand positions in the chest's frame: lead (left) then rear (right). */
  guard: [V3, V3];
  bounce: number; breathe: number; idlePeriod: number; lean: number; armSwing: number; heavy: number;
}
export interface Clip { name: string; duration: number; loop: boolean; speed?: number; times: number[]; rotations: Record<Bone, number[]>; hips: number[] }

/** `pole` is where the knee points. */
export interface Foot { ball: V3; pitch: number; yaw: number; pole?: V3 }
export interface Pose {
  hips: V3; hipsRot: V3; spine: V3; head: V3;
  hands: [V3, V3]; elbows: [V3, V3]; feet: [Foot, Foot]; shrug: number;
  /** Hand targets in the fighter's own space, mixed over the chest-relative ones by `grip` (0..1 each). */
  aim?: [V3, V3]; grip?: [number, number];
  /** Degrees the whole pose is turned about the vertical axis. */
  turn?: number;
}
const TAU = Math.PI * 2, rad = Math.PI / 180;
const v3 = (a: V3) => new Vector3(...a);
/** Euler degrees as [pitch forward, yaw left, roll]. */
const rot = (d: V3) => new Quaternion().setFromEuler(new Euler(d[0] * rad, d[1] * rad, d[2] * rad, 'YXZ'));
const basis = (dir: Vector3, pole: Vector3) => {
  const y = dir.clone().normalize(), z = pole.clone().addScaledVector(y, -pole.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z));
};

export const kneePole = (f: Foot, side: number): V3 => [Math.sin(f.yaw * rad) * 0.8 + side * 0.12, 0.1, 1];

/** Turns a pose described by hands, feet and spine into local bone rotations using two-bone IK. */
function solve(j: Joints, p: Pose): { local: Map<Bone, Quaternion>; hips: Vector3 } {
  const turn = p.turn ?? 0, about = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn * rad);
  const spun = (a: V3) => v3(a).applyQuaternion(about), yawed = (a: V3): V3 => [a[0], a[1] + turn, a[2]];
  const rest = (b: Bone) => v3(j[b]), world = new Map<Bone, Quaternion>(), pos = new Map<Bone, Vector3>();
  const place = (b: Bone, q: Quaternion) => {
    const par = PARENT[b];
    pos.set(b, par ? rest(b).sub(rest(par)).applyQuaternion(world.get(par)!).add(pos.get(par)!) : rest(b).add(spun(p.hips)));
    world.set(b, q);
  };
  const third = rot([p.spine[0] / 3, p.spine[1] / 3, p.spine[2] / 3]);
  place('Hips', rot(yawed(p.hipsRot)));
  for (const [b, par] of [['Spine', 'Hips'], ['Spine1', 'Spine'], ['Spine2', 'Spine1']] as const) place(b, world.get(par)!.clone().multiply(third));
  const chest = world.get('Spine2')!;
  // The head aims in world space: eyes stay on the target while the torso twists.
  const gaze = rot(yawed(p.head));
  place('Neck', chest.clone().slerp(gaze, 0.5)); place('Head', gaze);

  const limb = (a: Bone, b: Bone, c: Bone, target: Vector3, pole: Vector3, restPole: Vector3) => {
    const root = pos.get(a)!, l1 = rest(b).distanceTo(rest(a)), l2 = rest(c).distanceTo(rest(b));
    const to = target.clone().sub(root), d = clamp(to.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
    to.normalize();
    const bend = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    const knee = root.clone().addScaledVector(to, l1 * cos).addScaledVector(bend, l1 * sin), end = root.clone().addScaledVector(to, d);
    const q = (from: Bone, next: Bone, dir: Vector3) => basis(dir, bend).multiply(basis(rest(next).sub(rest(from)), restPole).invert());
    place(a, q(a, b, knee.clone().sub(root)));
    place(b, q(b, c, end.sub(knee)));
  };
  (['Left', 'Right'] as const).forEach((side, i) => {
    const s = i ? -1 : 1, B = (n: string) => (side + n) as Bone;
    place(B('Shoulder'), chest.clone().multiply(rot([0, 0, s * p.shrug])));
    place(B('Arm'), chest.clone());
    const hand = v3(p.hands[i]).applyQuaternion(chest).add(pos.get('Spine2')!);
    if (p.aim && p.grip?.[i]) hand.lerp(spun(p.aim[i]), p.grip[i]);
    limb(B('Arm'), B('ForeArm'), B('Hand'), hand, v3(p.elbows[i]).applyQuaternion(chest), new Vector3(0, 0, -1));
    place(B('Hand'), world.get(B('ForeArm'))!.clone());

    const f0 = p.feet[i], f = { ...f0, yaw: f0.yaw + turn }, fq = rot([f.pitch, f.yaw, 0]);
    const ankle = rest(B('Foot')).sub(rest(B('ToeBase'))).applyQuaternion(fq).add(spun(f.ball));
    place(B('UpLeg'), world.get('Hips')!.clone());
    limb(B('UpLeg'), B('Leg'), B('Foot'), ankle, spun(f.pole ?? kneePole(f0, s)), new Vector3(0, 0, 1));
    place(B('Foot'), fq);
    // Toes stay flat while the heel peels off the ground.
    place(B('ToeBase'), rot([f.pitch > 0 ? f.pitch * 0.25 : f.pitch, f.yaw, 0]));
  });
  const local = new Map<Bone, Quaternion>();
  for (const b of BONES) { const par = PARENT[b]; local.set(b, par ? world.get(par)!.clone().invert().multiply(world.get(b)!) : world.get(b)!.clone()); }
  return { local, hips: pos.get('Hips')! };
}

export function bake(j: Joints, name: string, duration: number, loop: boolean, pose: (t: number) => Pose, speed?: number): Clip {
  const frames = Math.max(2, Math.round(duration * 30)), times: number[] = [], hips: number[] = [];
  const rotations = Object.fromEntries(BONES.map((b) => [b, [] as number[]])) as Record<Bone, number[]>, last = new Map<Bone, Quaternion>();
  for (let i = 0; i <= frames; i++) {
    const t = i / frames, s = solve(j, pose(loop && i === frames ? 0 : t));
    times.push(t * duration); hips.push(...s.hips.toArray());
    for (const b of BONES) {
      const q = s.local.get(b)!, p = last.get(b);
      if (p && p.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      last.set(b, q); rotations[b].push(q.x, q.y, q.z, q.w);
    }
  }
  return { name, duration, loop, speed, times, rotations, hips };
}

export function blendPose(a: Pose, b: Pose, k: number): Pose {
  const n = (p: number, q: number) => p + (q - p) * k, l = (p: V3, q: V3) => p.map((x, i) => n(x, q[i])) as V3;
  const f = (p: Foot, q: Foot, side: number): Foot => ({ ball: l(p.ball, q.ball), pitch: n(p.pitch, q.pitch), yaw: n(p.yaw, q.yaw), pole: l(p.pole ?? kneePole(p, side), q.pole ?? kneePole(q, side)) });
  const aa = a.aim ?? b.aim, ba = b.aim ?? a.aim, ag = a.grip ?? [0, 0], bg = b.grip ?? [0, 0];
  return {
    hips: l(a.hips, b.hips), hipsRot: l(a.hipsRot, b.hipsRot), spine: l(a.spine, b.spine), head: l(a.head, b.head), shrug: n(a.shrug, b.shrug), turn: n(a.turn ?? 0, b.turn ?? 0),
    hands: [l(a.hands[0], b.hands[0]), l(a.hands[1], b.hands[1])], elbows: [l(a.elbows[0], b.elbows[0]), l(a.elbows[1], b.elbows[1])],
    feet: [f(a.feet[0], b.feet[0], 1), f(a.feet[1], b.feet[1], -1)],
    aim: aa && ba ? [l(aa[0], ba[0]), l(aa[1], ba[1])] : undefined, grip: [n(ag[0], bg[0]), n(ag[1], bg[1])],
  };
}

export function makeClips(j: Joints, s: ClipStyle, moves: Record<MoveId, MoveSpec>): Clip[] {
  const ballY = j.LeftToeBase[1], hw = j.LeftToeBase[0], [sw, sl, crouch] = s.stance;
  const foot = (x: number, y: number, z: number, pitch = 0, yaw = 0): Foot => ({ ball: [x, ballY + y, z], pitch, yaw });
  const E: [V3, V3] = [[0.75, -0.75, -0.35], [-0.75, -0.75, -0.35]];
  const wave = (t: number, k = 1, o = 0) => Math.sin((t * k + o) * TAU);

  // Orthodox stance: left foot and left hand lead, chest turned away from the opponent.
  const idle = (t: number): Pose => {
    const b = wave(t), bob = (1 - Math.cos(t * TAU * 2)) * 0.5;
    return {
      hips: [0.012 * wave(t, 1, 0.2), -crouch - bob * s.bounce, 0.012 * b], hipsRot: [4, -26, 0], spine: [8 + b * s.breathe, -10, 0],
      head: [4 - b * s.breathe * 0.4, 0, 0], shrug: 5 + b * s.breathe,
      hands: s.guard.map((g, i) => [g[0], g[1] + 0.012 * wave(t, 1, 0.1 + i * 0.12) - bob * s.bounce * 0.5, g[2] + 0.014 * wave(t, 1, 0.3 + i * 0.2)] as V3) as [V3, V3],
      elbows: E, feet: [foot(sw, 0, sl, 0, 6), foot(-sw, 0.028, -sl, 18, -38)],
    };
  };

  const gait = (run: boolean) => {
    const speed = run ? s.runSpeed : s.walkSpeed, T = run ? s.runPeriod : s.walkPeriod, stance = run ? 0.36 : 0.6;
    const reach = (speed * T * stance) / 2, H = s.heavy;
    const step = (p: number, x: number): Foot => {
      p -= Math.floor(p);
      if (p < stance) {
        const u = p / stance, heel = smoothstep(run ? 0.4 : 0.55, 1, u) * (run ? 52 : 38), strike = (1 - smoothstep(0, 0.22, u)) * (run ? -4 : -20);
        return foot(x, 0, reach * (1 - 2 * u), heel + strike);
      }
      const u = (p - stance) / (1 - stance), e = u * u * (3 - 2 * u) * 0.55 + u * 0.45;
      const lift = run ? 0.36 * Math.sin(Math.PI * Math.min(1, u * 1.02) ** 0.72) : 0.085 * Math.sin(Math.PI * u ** 0.75);
      const pitch = run ? 52 * (1 - smoothstep(0.35, 0.95, u)) + 24 * Math.sin(Math.PI * u) - 4 * smoothstep(0.8, 1, u)
        : 38 * (1 - smoothstep(0.05, 0.6, u)) - 20 * smoothstep(0.55, 1, u);
      return foot(x, Math.max(0, lift), -reach + 2 * reach * e, pitch);
    };
    return bake(j, run ? 'run' : 'walk', T, true, (t): Pose => {
      const tw = Math.cos(t * TAU), track = run ? 0.5 : 0.8, swing = s.armSwing;
      // Two vertical beats per cycle: lowest at contact when walking, lowest mid-stance when running.
      const beat = Math.cos((t - (run ? stance / 2 : 0.04)) * TAU * 2);
      const arm = (side: 1 | -1): V3 => {
        const a = -tw * side * swing, fwd = Math.max(a, 0), bk = Math.max(-a, 0);
        return run ? [side * (0.235 - fwd * 0.12), -0.16 + fwd * 0.26 - bk * 0.1, 0.16 + a * 0.3]
          : [side * (0.27 - fwd * 0.06), -0.3 + fwd * 0.12 + bk * 0.01, 0.12 + a * 0.2];
      };
      return {
        hips: [0.018 * H * Math.sin(t * TAU) * (run ? 0.5 : 1), (run ? -0.085 : -0.05) - beat * (run ? 0.034 : 0.016) * H, 0],
        hipsRot: [run ? s.lean * 0.45 : 2, -tw * (run ? 11 : 8), Math.sin(t * TAU) * (run ? 3 : 3.5) * H],
        spine: [run ? s.lean * 0.55 : 4, tw * (run ? 24 : 15), -Math.sin(t * TAU) * 3 * H], head: [run ? 5 : 2, 0, 0], shrug: run ? 5 : 2,
        hands: [arm(1), arm(-1)], elbows: [[0.4, -0.35, -1], [-0.4, -0.35, -1]],
        feet: [step(t, hw * track), step(t + 0.5, -hw * track)],
      };
    }, speed);
  };

  const air = (tuck: number, arms: number, open: number): Pose => ({
    hips: [0, -0.03, 0], hipsRot: [8 - open * 12, -12, 0], spine: [10 * tuck + 4, 10, 0], head: [6, 0, 0], shrug: 4 + 10 * arms,
    hands: [[0.3 + 0.14 * open, -0.12 + 0.28 * arms, 0.26 - 0.1 * open], [-0.32 - 0.16 * open, -0.18 + 0.3 * arms, 0.14 - 0.12 * open]],
    elbows: [[0.8, -0.5, -0.5], [-0.8, -0.5, -0.5]],
    feet: [foot(hw * 0.9, 0.12 + 0.36 * tuck, 0.14 + 0.14 * tuck, 24), foot(-hw * 0.9, 0.05 + 0.1 * tuck, -0.16 - 0.14 * tuck, 48)],
  });
  const push: Pose = { ...air(0, 0.1, 0.2), hips: [0, 0, 0.02], feet: [foot(hw, -0.0, 0.02, 45), foot(-hw, -0.0, -0.1, 55)] };
  const crouched: Pose = {
    ...idle(0), hips: [0, -crouch - 0.17 * s.heavy, 0.02], hipsRot: [16, -18, 0], spine: [26, -4, 0], head: [10, 0, 0],
    hands: [[0.3, -0.26, 0.26], [-0.32, -0.28, 0.14]],
  };
  return [
    bake(j, 'idle', s.idlePeriod, true, idle), gait(false), gait(true),
    bake(j, 'jump', 0.36, false, (t) => blendPose(push, air(1, 0.8, 0.25), smoothstep(0, 1, t))),
    bake(j, 'fall', 0.7, true, (t) => air(0.3 + 0.06 * wave(t), 0.9 + 0.08 * wave(t, 1, 0.25), 1)),
    bake(j, 'land', 0.34, false, (t) => blendPose(crouched, idle(0), smoothstep(0.18, 1, t))),
    ...combatClips(j, s, moves, { idle, foot, air, elbows: E }),
  ];
}
