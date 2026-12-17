import { anatomy } from '../anatomy';
import { rgb, type Recipe } from '../recipe';
import { makeJoints } from '../rig';
import { above, add, along, at, back, below, blend, box, cone, cut, ellipsoid, front, grow, mirror, smax, torus, union, within, type Sdf, type V3 } from '../sdf';

/** Porcelain shell over a graphite body, mended with gold, a fan crest behind a featureless mask. */
const proportions = { hipHeight: 1.0, hipWidth: 0.098, torso: 0.98, shoulderWidth: 0.19, upperArm: 0.275, foreArm: 0.25, neck: 0.1 };
const build = { width: 1.0, depth: 0.98, waist: 0.96, muscle: 0.98, limb: 0.96 };
const j = makeJoints(proportions), a = anatomy(j, build), h = proportions.hipHeight, Y = (f: number) => h + f * proportions.torso;
const A = j.LeftArm, F = j.LeftForeArm, H = j.LeftHand, U = j.LeftUpLeg, K = j.LeftLeg, N = j.LeftFoot, C = add(j.Head, [0, 0.1, 0.012]);

const chest = cut(within(grow(a.torso, 0.016), above(Y(0.255), -0.35), below(Y(0.505), -0.25)), ellipsoid([0, Y(0.58), 0.03], [0.085, 0.1, 0.12]));
const lame = (y0: number, y1: number, g: number): Sdf => within(grow(a.torso, g), above(y0, -0.22), below(y1, -0.22));
const belly = union(lame(Y(0.185), Y(0.248), 0.013), lame(Y(0.115), Y(0.178), 0.011));
const pauldron = mirror(within(blend(0.01,
  ellipsoid(add(A, [0.022, 0.028, 0]), [0.098, 0.088, 0.1]), at(add(A, [0.05, -0.015, 0]), [0, 0, 24], ellipsoid([0, 0, 0], [0.066, 0.092, 0.088]))), along(A, F, -0.6, 0.36)));
const bracer = within(grow(a.foreArm, 0.015), along(F, H, 0.22, 0.9)), elbow = mirror(within(ellipsoid(add(F, [0, 0, -0.014]), [0.053, 0.058, 0.055]), back(-0.012)));
const cuisse = within(grow(a.thigh, 0.015), along(U, K, 0.2, 0.85), front(-0.03)), knee = mirror(ellipsoid(add(K, [0, 0.005, 0.03]), [0.052, 0.068, 0.044]));
const greave = within(grow(a.shin, 0.015), along(K, N, 0.17, 0.88)), sabaton = within(grow(a.boot, 0.009), above(0.012), below(0.12));
// The mask is a plain glazed oval: no nose, no mouth, only a narrow pair of sight lines.
const oval = blend(0.04, ellipsoid(C, [0.084, 0.112, 0.1]), ellipsoid(add(C, [0, -0.062, 0.03]), [0.052, 0.058, 0.062]));
const slit = mirror(at(add(C, [0.037, 0.012, 0.085]), [0, 22, 14], box([0.027, 0.0055, 0.04], 0.004)));
const mask = cut(within(oval, front(C[2] - 0.004)), slit);
const cap = within(grow(oval, 0.007), back(C[2] + 0.012));
const blade = (deg: number, len: number): Sdf => {
  const t = (deg * Math.PI) / 180, d: V3 = [Math.sin(t), Math.cos(t), -0.28], o = add(C, [Math.sin(t) * 0.07, 0.035 + Math.cos(t) * 0.05, -0.06]);
  const f = cone(o, add(o, [d[0] * len, d[1] * len, d[2] * len]), 0.013, 0.034);
  return (x, y, z) => smax(f(x, y, z), Math.abs(z - o[2] - ((x - o[0]) * d[0] + (y - o[1]) * d[1]) * d[2]) - 0.0085, 0.008);
};
const fan = mirror(union(blade(0, 0.19), blade(26, 0.175), blade(52, 0.15), blade(78, 0.12)));
const hub = at(add(C, [0, 0.045, -0.085]), [0, 0, 0], ellipsoid([0, 0, 0], [0.05, 0.05, 0.022]));
const trims = union(
  within(grow(a.torso, 0.022), above(Y(0.255), -0.35), below(Y(0.266), -0.35)),
  mirror(within(grow(mirror(ellipsoid(add(A, [0.05, -0.015, 0]), [0.083, 0.083, 0.094])), 0.004), along(A, F, 0.32, 0.38))),
  within(grow(a.foreArm, 0.019), along(F, H, 0.2, 0.26)), within(grow(a.foreArm, 0.019), along(F, H, 0.87, 0.93)),
  within(grow(a.shin, 0.019), along(K, N, 0.15, 0.19)), within(grow(a.shin, 0.019), along(K, N, 0.86, 0.91)),
  torus([0, Y(0.045), 0.002], 0.142, 0.117, 0.013), hub);
const panel = (sx: number, z: number, deg: number, w: number, len: number): Sdf => {
  const f = box([w, len / 2, 0.0065], 0.006);
  return at([sx, Y(0.04) - len / 2, z], [z > 0 ? -9 : 9, deg, 0], (x, y, zz) => f(x * (1 - (y + len / 2) * -0.25), y, zz - 0.006 * Math.sin(x * 70)));
};
const skirt = union(panel(0, -0.125, 0, 0.1, 0.46), mirror(panel(0.117, -0.052, 62, 0.072, 0.42)), panel(0, 0.126, 0, 0.052, 0.4));
const cobalt = rgb('#16265c');
export const kiln: Recipe = {
  id: 'kiln', proportions, build, skin: a.body,
  style: { walkSpeed: 2.3, runSpeed: 6.0, walkPeriod: 0.82, runPeriod: 0.6, stance: [0.15, 0.22, 0.09], guard: [[0.16, 0.13, 0.4], [-0.11, 0.1, 0.24]], bounce: 0.012, breathe: 2, idlePeriod: 2.2, lean: 17, armSwing: 0.9, heavy: 1 },
  parts: [
    { name: 'suit', sdf: a.body, finish: 'weave', color: rgb('#1d1f27'), metalness: 0.25, roughness: 0.62, cell: 0.008, keep: 0.24 },
    { name: 'shell', sdf: union(chest, belly, bracer, cuisse, greave), finish: 'porcelain', color: rgb('#ece7dc'), metalness: 0, roughness: 0.16, cell: 0.0065, keep: 0.2 },
    { name: 'shoulders', sdf: pauldron, finish: 'porcelain', color: rgb('#ece7dc'), metalness: 0, roughness: 0.16, cell: 0.0065, keep: 0.22, bones: ['LeftArm', 'RightArm', 'LeftShoulder', 'RightShoulder'] },
    { name: 'joints', sdf: union(elbow, knee, sabaton), finish: 'lacquer', color: cobalt, metalness: 0.15, roughness: 0.24, cell: 0.0065, keep: 0.22 },
    { name: 'mask', sdf: mask, finish: 'porcelain', color: rgb('#f3efe6'), metalness: 0, roughness: 0.12, cell: 0.0035, keep: 0.22, bones: ['Head'] },
    { name: 'sight', sdf: within(grow(oval, -0.012), front(C[2] + 0.03), above(C[1] - 0.03), below(C[1] + 0.05)), finish: 'glow', color: [0, 0, 0], emissive: rgb('#ffb347'), metalness: 0, roughness: 0.5, cell: 0.007, keep: 0.3, bones: ['Head'] },
    { name: 'cap', sdf: cap, finish: 'lacquer', color: cobalt, metalness: 0.15, roughness: 0.22, cell: 0.005, keep: 0.2, bones: ['Head'] },
    { name: 'fan', sdf: fan, finish: 'metal', color: rgb('#e2a94a'), metalness: 1, roughness: 0.27, cell: 0.004, keep: 0.3, bones: ['Head'] },
    { name: 'gold', sdf: trims, finish: 'metal', color: rgb('#e2a94a'), metalness: 1, roughness: 0.25, cell: 0.0055, keep: 0.25 },
    { name: 'skirt', sdf: skirt, finish: 'cloth', color: rgb('#1d2a66'), metalness: 0, roughness: 0.82, cell: 0.0055, keep: 0.18, bones: ['Hips', 'LeftUpLeg', 'RightUpLeg'] },
  ],
};
