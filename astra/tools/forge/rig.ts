import { add, mix, smoothstep, sub, type V3 } from './sdf';

/** Mixamo's naming, so rigs and clips from that workflow line up bone for bone. */
export const BONES = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
] as const;
export type Bone = (typeof BONES)[number];
export const PARENT: Record<Bone, Bone | null> = {
  Hips: null, Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck',
  LeftShoulder: 'Spine2', LeftArm: 'LeftShoulder', LeftForeArm: 'LeftArm', LeftHand: 'LeftForeArm',
  RightShoulder: 'Spine2', RightArm: 'RightShoulder', RightForeArm: 'RightArm', RightHand: 'RightForeArm',
  LeftUpLeg: 'Hips', LeftLeg: 'LeftUpLeg', LeftFoot: 'LeftLeg', LeftToeBase: 'LeftFoot',
  RightUpLeg: 'Hips', RightLeg: 'RightUpLeg', RightFoot: 'RightLeg', RightToeBase: 'RightFoot',
};

export interface Proportions {
  hipHeight: number; hipWidth: number; torso: number; shoulderWidth: number;
  upperArm: number; foreArm: number; neck: number;
}
export type Joints = Record<Bone, V3> & { HeadTop: V3; LeftFist: V3; LeftToeEnd: V3 };

/** Joint positions for an A-pose with the arms 52 degrees below horizontal. */
export function makeJoints(p: Proportions): Joints {
  const h = p.hipHeight, t = p.torso, arm: V3 = [Math.cos(0.908), -Math.sin(0.908), 0];
  const hips: V3 = [0, h, 0], neck: V3 = [0, h + 0.54 * t, -0.015], head: V3 = [0, h + 0.54 * t + p.neck, 0.005];
  const shoulder: V3 = [0.05, h + 0.48 * t, -0.005], la: V3 = [p.shoulderWidth, h + 0.465 * t, -0.015];
  const lf: V3 = [la[0] + arm[0] * p.upperArm, la[1] + arm[1] * p.upperArm, -0.03];
  const lh: V3 = [lf[0] + arm[0] * p.foreArm, lf[1] + arm[1] * p.foreArm, -0.005];
  const ul: V3 = [p.hipWidth, h - 0.05, 0], foot: V3 = [p.hipWidth + 0.025, 0.085, -0.025];
  const leg = add(mix(ul, foot, 0.49), [0, 0, 0.02]), toe: V3 = [p.hipWidth + 0.035, 0.03, 0.105];
  const L = {
    LeftShoulder: shoulder, LeftArm: la, LeftForeArm: lf, LeftHand: lh,
    LeftUpLeg: ul, LeftLeg: leg, LeftFoot: foot, LeftToeBase: toe,
  };
  const R = Object.fromEntries(Object.entries(L).map(([k, [x, y, z]]) => [k.replace('Left', 'Right'), [-x, y, z]]));
  return {
    Hips: hips, Spine: [0, h + 0.1 * t, -0.005], Spine1: [0, h + 0.22 * t, -0.01], Spine2: [0, h + 0.35 * t, -0.012],
    Neck: neck, Head: head, ...L, ...R,
    HeadTop: add(head, [0, 0.22, 0]), LeftFist: add(lh, [arm[0] * 0.1, arm[1] * 0.1, 0.005]), LeftToeEnd: add(toe, [0, 0, 0.08]),
  } as Joints;
}

const CHILD: Partial<Record<Bone, keyof Joints>> = {
  Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop',
  LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftFist',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', LeftToeBase: 'LeftToeEnd',
};
const FALLOFF: Partial<Record<Bone, number>> = { Hips: 0.13, Spine: 0.13, Spine1: 0.14, Spine2: 0.16, Neck: 0.06, Head: 0.1, LeftShoulder: 0.09, LeftUpLeg: 0.085, LeftLeg: 0.06 };

/** Returns the four strongest bones for a point. Normalising distance by limb thickness keeps joints soft and limbs rigid. */
export function skinner(j: Joints, allowed?: Bone[]) {
  const segs = BONES.filter((b) => !b.startsWith('Right')).map((b) => ({
    bone: b, a: j[b], d: sub(j[CHILD[b]!], j[b]), r: FALLOFF[b] ?? 0.05,
  }));
  return (x: number, y: number, z: number): [number, number][] => {
    const ax = Math.abs(x), list: [number, number][] = [];
    for (const s of segs) {
      const bone = (x < 0 ? s.bone.replace('Left', 'Right') : s.bone) as Bone;
      if (allowed && !allowed.includes(bone)) continue;
      const px = ax - s.a[0], py = y - s.a[1], pz = z - s.a[2], l2 = s.d[0] ** 2 + s.d[1] ** 2 + s.d[2] ** 2;
      const t = Math.max(0, Math.min(1, (px * s.d[0] + py * s.d[1] + pz * s.d[2]) / l2));
      const dist = Math.hypot(px - s.d[0] * t, py - s.d[1] * t, pz - s.d[2] * t) / s.r;
      let w = 1 / (dist ** 7 + 1e-4);
      // Near the midline both thighs pull equally, so the crotch stays with the hips.
      // Skirts need a wider blend or the legs tear them apart.
      if (s.bone === 'LeftUpLeg') w *= allowed ? smoothstep(0, 0.13, ax) : Math.min(1, ax / (j.LeftUpLeg[0] * 0.5));
      list.push([BONES.indexOf(bone), w]);
    }
    list.sort((a, b) => b[1] - a[1]);
    const top = list.slice(0, 4), sum = top.reduce((s, w) => s + w[1], 0);
    return top.map(([b, w]) => [b, w / sum]);
  };
}
