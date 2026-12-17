import { anatomy } from '../anatomy';
import { rgb, type Recipe } from '../recipe';
import { makeJoints } from '../rig';
import { above, add, along, at, below, blend, box, cone, cut, ellipsoid, front, grow, mirror, noise, smax, smoothstep, sphere, torus, union, within, type Sdf, type V3 } from '../sdf';

/** Undertaker to the storm: weathered copper plate, ceramic insulators for shoulders and crown, a coffin lid strung with lightning rods. */
const proportions = { hipHeight: 1.13, hipWidth: 0.1, torso: 1.04, shoulderWidth: 0.215, upperArm: 0.32, foreArm: 0.3, neck: 0.12 };
const build = { width: 1.04, depth: 0.94, waist: 0.9, muscle: 0.92, limb: 0.98 };
const j = makeJoints(proportions), a = anatomy(j, build), h = proportions.hipHeight, Y = (f: number) => h + f * proportions.torso;
const A = j.LeftArm, F = j.LeftForeArm, H = j.LeftHand, K = j.LeftLeg, N = j.LeftFoot, C = add(j.Head, [0, 0.1, 0.01]);

/** A stack of flared discs, like the insulators on a pylon. */
const stack = (from: V3, dir: V3, n: number, r0: number, r1: number, gap: number): Sdf => {
  const parts: Sdf[] = [];
  for (let i = 0; i < n; i++) {
    const r = r0 + ((r1 - r0) * i) / Math.max(1, n - 1), c = add(from, [dir[0] * gap * i, dir[1] * gap * i, dir[2] * gap * i]), tilt = (Math.atan2(dir[0], dir[1]) * -180) / Math.PI;
    parts.push(at(c, [0, 0, tilt], (x, y, z) => { const q = Math.hypot(x, z), lip = Math.abs(y + (q / r) ** 2 * gap * 0.34) - gap * (0.3 - 0.16 * (q / r)); return smax(q - r, lip, 0.008) * 0.8; }));
  }
  return union(...parts);
};
const out: V3 = [0.62, 0.78, 0];
const shoulders = mirror(stack(add(A, [-0.012, 0.012, -0.005]), out, 4, 0.118, 0.052, 0.04));
// The head is a narrow copper bell with one tall slot; light leaks out where a face would be.
const bell = blend(0.03, ellipsoid(C, [0.078, 0.125, 0.092]), cone(add(C, [0, -0.06, 0.012]), add(C, [0, -0.13, 0.03]), 0.062, 0.04));
const slot: Sdf = (x, y, z) => Math.max(Math.abs(x) - 0.0115 - 0.012 * Math.max(0, 1 - ((y - C[1] - 0.03) / 0.07) ** 2), Math.abs(y - C[1] + 0.008) - 0.092, C[2] + 0.01 - z);
const crown = union(stack(add(C, [0, 0.112, -0.012]), [0, 1, 0], 4, 0.1, 0.05, 0.038), cone(add(C, [0, 0.2, -0.012]), add(C, [0, 0.36, -0.012]), 0.012, 0.006));
const collar = cut(within(grow(a.torso, 0.03), above(Y(0.45), -0.5), below(Y(0.6), -0.2)), ellipsoid([0, Y(0.62), 0.06], [0.1, 0.17, 0.15]));

const ribs = union(...[0, 1, 2, 3, 4].map((i) => within(grow(a.torso, 0.016), above(Y(0.17 + i * 0.062), -0.32), below(Y(0.215 + i * 0.062), -0.32))));
const spine = within(grow(a.torso, 0.026), (x) => Math.abs(x) - 0.026, above(Y(0.12)), below(Y(0.47)));
const bracers = union(...[0.16, 0.34, 0.52, 0.7, 0.88].map((t) => within(grow(a.foreArm, 0.02), along(F, H, t, t + 0.1))));
const armPlate = within(grow(a.upperArm, 0.013), along(A, F, 0.4, 0.82)), greave = within(grow(a.shin, 0.016), along(K, N, 0.12, 0.9), front(-0.02)), knee = mirror(ellipsoid(add(K, [0, 0.012, 0.03]), [0.05, 0.078, 0.043]));
const toe = within(grow(a.boot, 0.01), above(0.012), below(0.13));

// Coffin lid: six-sided, worn across the back, broad at the shoulders.
const lid: Sdf = at([0, Y(0.2), -0.215], [7, 0, 0], (x, y, z) => {
  const w = y > 0.16 ? 0.215 - (y - 0.16) * 0.42 : 0.215 - (0.16 - y) * 0.17, side = (Math.abs(x) - w) * 0.92;
  const d = smax(smax(side, Math.abs(y + 0.02) - 0.42, 0.01), Math.abs(z) - 0.026, 0.008), panel = Math.max(side + 0.035, Math.abs(y + 0.02) - 0.385, -z - 0.014);
  return smax(d, -Math.max(panel, -0.02 - z), 0.004);
});
const rods = union(...[-0.15, -0.075, 0.075, 0.15].map((x, i) => { const top = i === 1 || i === 2 ? 0.62 : 0.5; return union(cone([x, Y(-0.12), -0.262], [x * 1.12, Y(top), -0.31], 0.0095, 0.0075), sphere([x * 1.12, Y(top), -0.31], 0.019)); }));
const straps = union(within(grow(a.torso, 0.024), (x, y) => Math.abs(Math.abs(x) - 0.1 - (y - Y(0.35)) * 0.1) - 0.014, above(Y(0.1)), below(Y(0.5))), torus([0, Y(0.055), 0], 0.138, 0.112, 0.019), at([0, Y(0.055), 0.124], [0, 0, 45], box([0.03, 0.03, 0.013], 0.008)));
const coat: Sdf = (x, y, z) => {
  const t = Y(0.06) - y, th = Math.atan2(x, -z), r = 1.02 + 0.1 * smoothstep(0, 0.1, t) + t * 0.5 + Math.sin(th * 9) * 0.02 * Math.min(1, t * 4), k = Math.hypot(x / (0.136 * r), z / (0.112 * r));
  const hem = t - 0.8 + 0.06 * noise(th * 7, 1, 2) + 0.05 * Math.abs(Math.sin(th * 3.5)), gap = Math.abs(th) - 2.05 - t * 0.05;
  return Math.max(Math.abs((k - 1) * 0.12 * r) - 0.0085, -t, hem, gap * 0.12) * 0.85;
};
const copper = (x: number, y: number, z: number, n: V3): V3 => {
  // Verdigris gathers where rain would sit, and runs down in streaks.
  const k = smoothstep(0.44, 0.66, noise(x * 22, y * 7, z * 22) * 0.6 + noise(x * 55, y * 30, z * 55) * 0.3 + n[1] * 0.14);
  return [1 - k * 0.82, 1 - k * 0.18, 1 - k * 0.05];
};

export const voltgrave: Recipe = {
  id: 'voltgrave', proportions, build, skin: a.body,
  style: { walkSpeed: 2.1, runSpeed: 5.4, walkPeriod: 0.98, runPeriod: 0.68, stance: [0.15, 0.24, 0.05], guard: [[0.2, -0.02, 0.46], [-0.16, 0.1, 0.22]], bounce: 0.004, breathe: 2.6, idlePeriod: 3, lean: 14, armSwing: 0.8, heavy: 1.02 },
  parts: [
    { name: 'suit', sdf: a.body, finish: 'weave', color: rgb('#17171c'), metalness: 0.1, roughness: 0.7, cell: 0.0085, keep: 0.24 },
    { name: 'plate', sdf: union(ribs, spine, armPlate, greave, knee, toe), finish: 'metal', color: [0.42, 0.3, 0.24], metalness: 0.75, roughness: 0.46, cell: 0.0065, keep: 0.2, tint: copper },
    { name: 'coils', sdf: bracers, finish: 'metal', color: rgb('#c77a45'), metalness: 1, roughness: 0.3, cell: 0.0055, keep: 0.22 },
    { name: 'shoulders', sdf: shoulders, finish: 'lacquer', color: rgb('#5a2f1c'), metalness: 0, roughness: 0.2, cell: 0.005, keep: 0.2, bones: ['LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm'] },
    { name: 'bell', sdf: cut(grow(bell, 0.004), slot), finish: 'metal', color: [0.42, 0.3, 0.24], metalness: 0.75, roughness: 0.42, cell: 0.0038, keep: 0.2, bones: ['Head'], tint: copper },
    { name: 'arc', sdf: within(grow(bell, -0.012), front(C[2] + 0.02), (x) => Math.abs(x) - 0.03), finish: 'glow', color: [0, 0, 0], emissive: rgb('#b9a0ff'), metalness: 0, roughness: 0.4, cell: 0.0055, keep: 0.3, bones: ['Head'] },
    { name: 'crown', sdf: crown, finish: 'lacquer', color: rgb('#e4e2da'), metalness: 0, roughness: 0.16, cell: 0.0042, keep: 0.2, bones: ['Head'] },
    { name: 'collar', sdf: collar, finish: 'cloth', color: rgb('#202028'), metalness: 0, roughness: 0.9, cell: 0.0065, keep: 0.22, bones: ['Spine2', 'Spine1'] },
    { name: 'lid', sdf: lid, finish: 'lacquer', color: rgb('#1d1916'), metalness: 0.05, roughness: 0.4, cell: 0.0055, keep: 0.12, bones: ['Spine1'] },
    { name: 'rods', sdf: rods, finish: 'metal', color: rgb('#c77a45'), metalness: 1, roughness: 0.28, cell: 0.005, keep: 0.25, bones: ['Spine1'] },
    { name: 'straps', sdf: straps, finish: 'lacquer', color: rgb('#3a2a1e'), metalness: 0.1, roughness: 0.5, cell: 0.006, keep: 0.22 },
    { name: 'coat', sdf: coat, finish: 'cloth', color: rgb('#24232c'), metalness: 0, roughness: 0.9, cell: 0.0065, keep: 0.14, bones: ['Hips', 'LeftUpLeg', 'RightUpLeg'] },
  ],
};
