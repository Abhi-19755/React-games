import { anatomy } from '../anatomy';
import { rgb, type Recipe } from '../recipe';
import { makeJoints } from '../rig';
import { above, add, at, below, box, chisel, cone, cut, ellipsoid, front, grow, mirror, mix, noise, smoothstep, torus, union, within, type Sdf, type V3 } from '../sdf';

/** Wool and rope holding up a walking standing stone. The head is an unworked slab with one carved spiral. */
const proportions = { hipHeight: 0.98, hipWidth: 0.135, torso: 1.2, shoulderWidth: 0.275, upperArm: 0.32, foreArm: 0.31, neck: 0.085 };
const build = { width: 1.42, depth: 1.42, waist: 1.42, muscle: 1.25, limb: 1.32 };
const j = makeJoints(proportions), a = anatomy(j, build), h = proportions.hipHeight, Y = (f: number) => h + f * proportions.torso;
const A = j.LeftArm, F = j.LeftForeArm, H = j.LeftHand, K = j.LeftLeg, N = j.LeftFoot, C = add(j.Head, [0, 0.13, 0.015]);

const slabHead: Sdf = (() => { const f = box([0.13, 0.235, 0.095], 0.03); return at(C, [-3, 0, 2.5], (x, y, z) => f(x * (1 + (y + 0.2) * 0.75), y + x * 0.22, z * (1 + (y + 0.2) * 0.35))); })();
const face = (x: number, y: number): number => {
  // Archimedean spiral: distance to the nearest arm, in metres.
  const px = x, py = y - C[1] - 0.02, r = Math.hypot(px, py), g = 0.0235, th = Math.atan2(py, px) / (Math.PI * 2);
  const k = r / g - th; return r > 0.078 ? r - 0.078 + 0.004 : Math.abs(k - Math.round(k)) * g - 0.0042;
};
const groove: Sdf = (x, y, z) => Math.max(face(x, y), C[2] + 0.04 - z);
const chestSlab = cut(within(grow(a.torso, 0.045), above(Y(0.24), -0.25), below(Y(0.47), -0.15), front(0.03)), (x) => Math.abs(x) - 0.008);
const backSlabs = union(...[0, 1, 2].map((i) => at([(i - 1) * 0.13, Y(0.42 - Math.abs(i - 1) * 0.05), -0.2], [14, 0, (1 - i) * 12], box([0.056, 0.19 - Math.abs(i - 1) * 0.04, 0.045], 0.014))));
const shoulderStone = mirror(union(
  at(add(A, [0.06, 0.06, 0]), [0, 0, 28], box([0.135, 0.075, 0.14], 0.03)),
  at(add(A, [0.1, -0.045, 0]), [0, 0, 52], box([0.07, 0.085, 0.115], 0.022))));
const dir = add(H, [-F[0], -F[1], -F[2]]), ang = (Math.atan2(dir[0], -dir[1]) * 180) / Math.PI;
const gauntlet = mirror(at(mix(F, H, 0.6), [0, 0, ang], (() => { const f = box([0.083, 0.155, 0.088], 0.025); return (x: number, y: number, z: number) => f(x * (1 + y * 0.9), y, z * (1 + y * 0.9)); })()));
const knuckles = mirror(at(add(j.LeftFist, [0.004, -0.004, 0]), [0, 0, ang], box([0.066, 0.06, 0.074], 0.02)));
const shinStone = mirror(at(add(mix(K, N, 0.55), [0.004, 0, 0.008]), [2, 0, 0], (() => { const f = box([0.097, 0.17, 0.104], 0.024); return (x: number, y: number, z: number) => f(x * (1 - y * 0.6), y, z * (1 - y * 0.6)); })()));
const kneeStone = mirror(at(add(K, [0, 0.03, 0.062]), [0, 0, 45], box([0.052, 0.052, 0.035], 0.014)));
const footStone = mirror(at(add(j.LeftToeBase, [0, 0.03, 0.012]), [0, 0, 0], box([0.084, 0.056, 0.1], 0.022)));
const heelStone = mirror(at(add(N, [0, -0.018, -0.005]), [0, 0, 0], box([0.076, 0.058, 0.074], 0.022)));
const stone = chisel(union(heelStone, chestSlab, backSlabs, shinStone, kneeStone, footStone), 0.02, 15);
const rope = (c: V3, rx: number, rz: number): Sdf => { const f = torus(c, rx, rz, 0.017); return (x, y, z) => f(x, y, z) - 0.0035 * Math.sin(Math.atan2(z / rz, x / rx) * 44 + (y - c[1]) * 190); };
const ropes = union(rope([0, Y(0.065), 0], 0.212, 0.172), rope([0, Y(0.09), 0], 0.202, 0.162), rope([0, Y(0.04), 0.002], 0.22, 0.18),
  mirror(cone([0.1, Y(0.06), 0.166], [0.112, Y(-0.14), 0.18], 0.014, 0.013)), mirror(ellipsoid([0.113, Y(-0.155), 0.181], [0.022, 0.03, 0.022])));
const kilt: Sdf = (x, y, z) => {
  const t = Y(0.06) - y, th = Math.atan2(z, x), r = 0.98 + 0.15 * smoothstep(0, 0.1, t) + t * 1.0 + Math.sin(th * 13) * 0.022 * Math.min(1, t * 5);
  const k = Math.hypot(x / (0.206 * r), z / (0.166 * r)), hem = t - 0.36 + 0.035 * Math.sin(th * 5 + 1) + 0.02 * noise(th * 9, 0, 3);
  return Math.max(Math.abs((k - 1) * 0.18) - 0.008, -t, hem);
};
const mantle: Sdf = (() => { const ring = cut(within(grow(union(a.torso, a.neck), 0.034), above(Y(0.42), -0.28), below(Y(0.56))), (x, y, z) => Math.hypot(x, (y - Y(0.6)) * 0.8, z - 0.04) - 0.085); return (x, y, z) => ring(x, y, z) - 0.012 * noise(x * 38, y * 38, z * 38); })();

/** Lichen and moss settle on anything that faces the sky. */
const moss = (x: number, y: number, z: number, n: V3): V3 => {
  const v = noise(x * 17, y * 17, z * 17) * 0.6 + noise(x * 44, y * 44, z * 44) * 0.4, k = smoothstep(0.5, 0.72, v + n[1] * 0.3), g = 0.62 + 0.5 * noise(x * 8, y * 8, z * 8);
  return [g * (1 - k) + 0.2 * k, g * (1 - k) + 0.33 * k, g * (1 - k) + 0.09 * k];
};

export const dolmen: Recipe = {
  id: 'dolmen', proportions, build, skin: a.body,
  style: { walkSpeed: 1.9, runSpeed: 4.8, walkPeriod: 1.06, runPeriod: 0.74, stance: [0.24, 0.17, 0.08], guard: [[0.3, -0.02, 0.46], [-0.27, -0.06, 0.36]], bounce: 0.004, breathe: 3.4, idlePeriod: 3.4, lean: 20, armSwing: 1, heavy: 1.25 },
  parts: [
    { name: 'suit', sdf: a.body, finish: 'weave', color: rgb('#2a2523'), metalness: 0, roughness: 0.94, cell: 0.0095, keep: 0.26 },
    { name: 'stone', sdf: stone, finish: 'stone', color: rgb('#8d949b'), metalness: 0, roughness: 0.8, cell: 0.0075, keep: 0.2, tint: moss },
    { name: 'shoulders', sdf: chisel(shoulderStone, 0.024, 13), finish: 'stone', color: rgb('#8d949b'), metalness: 0, roughness: 0.8, cell: 0.0075, keep: 0.2, bones: ['LeftArm', 'RightArm'], tint: moss },
    { name: 'gauntlets', sdf: chisel(gauntlet, 0.02, 15), finish: 'stone', color: rgb('#7f868e'), metalness: 0, roughness: 0.78, cell: 0.0075, keep: 0.2, bones: ['LeftForeArm', 'RightForeArm'], tint: moss },
    { name: 'knuckles', sdf: chisel(knuckles, 0.014, 18), finish: 'stone', color: rgb('#6d747c'), metalness: 0, roughness: 0.74, cell: 0.0065, keep: 0.22, bones: ['LeftHand', 'RightHand'], tint: moss },
    { name: 'head', sdf: cut(chisel(slabHead, 0.018, 12), groove), finish: 'stone', color: rgb('#8d949b'), metalness: 0, roughness: 0.78, cell: 0.004, keep: 0.22, bones: ['Head'], tint: moss },
    { name: 'spiral', sdf: within(grow(slabHead, -0.014), (x, y, z) => Math.max(face(x, y) - 0.004, C[2] + 0.03 - z)), finish: 'glow', color: [0, 0, 0], emissive: rgb('#35e2bb'), metalness: 0, roughness: 0.5, cell: 0.004, keep: 0.3, bones: ['Head'] },
    { name: 'mantle', sdf: mantle, finish: 'cloth', color: rgb('#3d4724'), metalness: 0, roughness: 1, cell: 0.0075, keep: 0.25 },
    { name: 'rope', sdf: ropes, finish: 'cloth', color: rgb('#c9a66b'), metalness: 0, roughness: 0.9, cell: 0.006, keep: 0.28, bones: ['Hips', 'Spine'] },
    { name: 'kilt', sdf: kilt, finish: 'cloth', color: rgb('#6e2f1b'), metalness: 0, roughness: 0.92, cell: 0.0065, keep: 0.16, bones: ['Hips', 'LeftUpLeg', 'RightUpLeg'] },
  ],
};
