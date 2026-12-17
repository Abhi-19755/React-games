import { add, blend, box, cone, at, ellipsoid, mirror, mix, union, type Sdf, type V3 } from './sdf';
import type { Joints } from './rig';

export interface Build { width: number; depth: number; waist: number; muscle: number; limb: number }
export interface Anatomy {
  torso: Sdf; pelvis: Sdf; neck: Sdf; upperArm: Sdf; foreArm: Sdf; fist: Sdf; thigh: Sdf; shin: Sdf; boot: Sdf; deltoid: Sdf;
  /** Everything above, blended into one skin. */
  body: Sdf;
}

/** A fighter's body under the costume. Limb fields are mirrored, so recipes only describe the left side. */
export function anatomy(j: Joints, b: Build): Anatomy {
  const h = j.Hips[1], t = (j.Neck[1] - h) / 0.54, m = b.muscle, l = b.limb, w = b.width, dp = b.depth;
  const Y = (f: number) => h + f * t, A = j.LeftArm, F = j.LeftForeArm, H = j.LeftHand, U = j.LeftUpLeg, K = j.LeftLeg, N = j.LeftFoot, T = j.LeftToeBase;
  const off = (p: V3, x: number, y: number, z: number) => add(p, [x, y, z]);

  const torso = blend(0.07,
    ellipsoid([0, Y(0.36), -0.012], [0.158 * w, 0.17 * t, 0.112 * dp]),
    ellipsoid([0, Y(0.15), 0], [0.118 * b.waist, 0.15 * t, 0.092 * dp]),
    mirror(ellipsoid([0.072 * w, Y(0.385), 0.062 * dp], [0.084 * w, 0.062, 0.052 * m])),
    mirror(ellipsoid([0.105 * w, Y(0.31), -0.06 * dp], [0.07 * w, 0.14 * t, 0.05 * m])),
    mirror(cone([0.02, Y(0.555), -0.035], off(A, -0.03, 0.022, -0.005), 0.042 * m, 0.04 * m)));
  const pelvis = blend(0.06,
    ellipsoid([0, h - 0.015, 0], [0.142 * b.waist, 0.1, 0.1 * dp]),
    mirror(ellipsoid([0.072, h - 0.065, -0.045], [0.082, 0.085, 0.078 * dp])));
  const neck = cone([0, Y(0.5), -0.02], add(j.Head, [0, 0.03, 0]), 0.062 * m, 0.052 * m);
  const deltoid = mirror(ellipsoid(off(mix(A, F, 0.12), 0.008, 0.01, 0), [0.066 * m * l, 0.082 * m * l, 0.066 * m * l]));
  const upperArm = mirror(blend(0.03,
    cone(A, F, 0.05 * l, 0.039 * l),
    ellipsoid(off(mix(A, F, 0.5), 0, 0, 0.018 * m), [0.041 * m * l, 0.085, 0.04 * m * l]),
    ellipsoid(off(mix(A, F, 0.45), 0.005, 0, -0.022 * m), [0.041 * m * l, 0.095, 0.037 * m * l])));
  const foreArm = mirror(blend(0.03, cone(F, H, 0.038 * l, 0.027 * l), cone(mix(F, H, 0.12), mix(F, H, 0.45), 0.044 * m * l, 0.036 * l)));
  const fistAt = mix(H, j.LeftFist, 0.78);
  const fist = mirror(blend(0.018,
    cone(H, fistAt, 0.027 * l, 0.034 * l),
    at(fistAt, [0, 0, -38], union(
      box([0.034 * l, 0.034 * l, 0.042 * l], 0.018),
      ...[-0.03, -0.01, 0.01, 0.03].map((z) => cone([0.02 * l, -0.03 * l, z * l], [0.027 * l, 0.004, z * l], 0.0135 * l, 0.0135 * l)),
      cone([-0.018 * l, 0.012, 0.042 * l], [0.018 * l, -0.018 * l, 0.047 * l], 0.0135 * l, 0.012 * l)))));
  const thigh = mirror(blend(0.04,
    cone(off(U, 0, 0.01, 0), K, 0.088 * l, 0.05 * l),
    ellipsoid(off(mix(U, K, 0.42), 0.006, 0, 0.026 * m), [0.064 * m * l, 0.17, 0.062 * m * l]),
    ellipsoid(off(mix(U, K, 0.5), 0, 0, -0.026 * m), [0.055 * l, 0.15, 0.052 * m * l])));
  const shin = mirror(blend(0.035,
    cone(K, N, 0.05 * l, 0.033 * l),
    ellipsoid(off(mix(K, N, 0.3), 0.004, 0, -0.032 * m), [0.046 * m * l, 0.11, 0.043 * m * l])));
  const boot = mirror(blend(0.03,
    cone(off(N, 0, 0.02, 0), off(N, 0, -0.035, 0), 0.042 * l, 0.046 * l),
    cone(off(N, 0, -0.04, -0.015), off(T, 0, 0.018, 0), 0.042 * l, 0.045 * l),
    cone(off(T, 0, 0.018, 0), off(T, 0.002, 0.008, 0.055), 0.045 * l, 0.034 * l)));
  return { torso, pelvis, neck, deltoid, upperArm, foreArm, fist, thigh, shin, boot,
    body: blend(0.035, blend(0.06, torso, pelvis), neck, deltoid, upperArm, foreArm, fist, thigh, shin, boot) };
}
