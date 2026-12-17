import { anatomy } from '../anatomy';
import { rgb, type Recipe } from '../recipe';
import { makeJoints } from '../rig';
import { above, add, along, at, below, blend, box, cone, cut, ellipsoid, front, grow, mirror, mix, smoothstep, union, within, type Sdf, type V3 } from '../sdf';

/** A kickboxer built on a cassowary: tall casque, blue throat, quill skirt, clawed shin guards. */
const proportions = { hipHeight: 1.04, hipWidth: 0.092, torso: 0.88, shoulderWidth: 0.172, upperArm: 0.26, foreArm: 0.24, neck: 0.115 };
const build = { width: 0.9, depth: 0.9, waist: 0.88, muscle: 0.96, limb: 0.94 };
const j = makeJoints(proportions), a = anatomy(j, build), h = proportions.hipHeight, Y = (f: number) => h + f * proportions.torso;
const A = j.LeftArm, F = j.LeftForeArm, H = j.LeftHand, K = j.LeftLeg, N = j.LeftFoot, T = j.LeftToeBase, C = add(j.Head, [0, 0.095, 0.012]);

const skull = blend(0.035, ellipsoid(C, [0.082, 0.1, 0.102]), ellipsoid(add(C, [0, -0.045, 0.04]), [0.056, 0.056, 0.07]));
const bill = blend(0.03, cone(add(C, [0, -0.012, 0.07]), add(C, [0, -0.058, 0.142]), 0.042, 0.012), cone(add(C, [0, -0.045, 0.06]), add(C, [0, -0.07, 0.12]), 0.036, 0.011));
const visorBand: Sdf = (x, y, z) => Math.max(Math.abs(y - C[1] - 0.012 + Math.abs(x) * -0.28) - 0.019, C[2] + 0.012 - z);
const helm = cut(blend(0.02, grow(skull, 0.004), bill), visorBand);
const casque: Sdf = (x, y, z) => {
  // A blade standing on the skull: rounded outline in profile, thin from the front.
  const py = y - C[1] - 0.035, pz = z - C[2] + 0.012, lean = pz + py * 0.34;
  const prof = Math.hypot(lean / 0.092, (py - 0.05) / 0.185) - 1, d = prof * 0.09, thick = 0.02 * Math.sqrt(Math.max(0.05, 1 - Math.max(0, py) / 0.26));
  return Math.max(d, Math.abs(x) - thick, -py) * 0.8 - 0.003;
};
const throat = within(grow(a.neck, 0.011), below(C[1] - 0.045), above(Y(0.5), 0, 0.2));
const vest = cut(within(grow(a.torso, 0.013), above(Y(0.2), -0.5), below(Y(0.53), -0.15)), ellipsoid([0, Y(0.6), 0.06], [0.085, 0.15, 0.12]), (x, y, z) => Math.max(Math.abs(x - (y - Y(0.35)) * 0.45) - 0.006, 0.02 - z));
const shoulderQuills = mirror(union(...[0, 1, 2].map((i) => {
  const o = add(A, [-0.005 + i * 0.026, 0.048 - i * 0.022, -0.01]), f = box([0.088, 0.01, 0.064 - i * 0.006], 0.008);
  return at(o, [0, 14, -22 - i * 21], (x, y, z) => f(x - 0.05, y + x * x * 1.5, z * (1 + Math.max(0, x) * 5)));
})));
const quill = (az: number, len: number, w: number, out: number, y0: number): Sdf => {
  const t = (az * Math.PI) / 180, f = box([w, len / 2, 0.0065], 0.006);
  return at([Math.sin(t) * (0.118 + out), y0 - len / 2 + 0.02, -Math.cos(t) * (0.098 + out)], [13, -az, 0], (x, y, z) => {
    const v = (y + len / 2) / len, taper = 0.22 + 0.78 * Math.sqrt(Math.min(1, Math.max(0, v) * 1.9));
    return f(x / taper, y, z + x * x * 2) * 0.8;
  });
};
const quills = mirror(union(quill(9, 0.5, 0.034, 0.03, Y(0.05)), quill(28, 0.46, 0.036, 0.026, Y(0.05)), quill(47, 0.4, 0.035, 0.02, Y(0.05)), quill(70, 0.33, 0.033, 0.026, Y(0.05)), quill(92, 0.26, 0.03, 0.02, Y(0.05))));
const underQuills = mirror(union(quill(16, 0.56, 0.034, 0.004, Y(0.045)), quill(36, 0.51, 0.034, 0.006, Y(0.045)), quill(59, 0.44, 0.032, 0.004, Y(0.045)), quill(81, 0.36, 0.03, 0.006, Y(0.045))));
const sash = union(within(grow(a.torso, 0.02), above(Y(0.015)), below(Y(0.085))), within(grow(a.pelvis, 0.02), above(Y(0.015)), below(Y(0.085))),
  at([0.075, Y(-0.09), 0.112], [-8, 12, 5], box([0.026, 0.11, 0.0065], 0.006)), at([0.112, Y(-0.065), 0.1], [-8, 34, 10], box([0.024, 0.085, 0.0065], 0.006)), ellipsoid([0.083, Y(0.05), 0.112], [0.028, 0.028, 0.02]));
const wrapT = along(F, H, 0.1, 1.15);
const wraps: Sdf = ((f: Sdf, g: Sdf): Sdf => (x, y, z) => Math.max(f(x, y, z) - 0.0065 - 0.0028 * Math.abs(Math.sin((y * 1.2 - Math.abs(x)) * 74 + z * 24)), wrapT(Math.abs(x), y, z), -g(x, y, z) - 1))(blend(0.02, a.foreArm, a.fist), a.fist);
const guardPlate = within(grow(a.shin, 0.018), along(K, N, 0.12, 0.86), front(-0.012)), kneeCap = mirror(at(add(K, [0, 0.022, 0.032]), [-12, 0, 0], ellipsoid([0, 0, 0], [0.047, 0.078, 0.04])));
const spur = mirror(cone(add(mix(K, N, 0.12), [0, 0, 0.066]), add(K, [0, 0.085, 0.092]), 0.018, 0.004));
const claws = mirror(union(...[-0.03, 0.002, 0.034].map((x, i) => cone(add(T, [x, 0.012, 0.045]), add(T, [x * 1.35, -0.012, i === 1 ? 0.125 : 0.102]), 0.018, 0.005))));
const tips = (x: number, y: number): V3 => { const k = smoothstep(Y(-0.16), Y(-0.44), y); return [1 + k * 2.2, 1 + k * 0.35 + Math.abs(x) * 0, 1 + k * 0.2]; };

export const quillon: Recipe = {
  id: 'quillon', proportions, build, skin: a.body,
  style: { walkSpeed: 2.5, runSpeed: 7.1, walkPeriod: 0.78, runPeriod: 0.54, stance: [0.12, 0.2, 0.06], guard: [[0.17, 0.17, 0.33], [-0.1, 0.15, 0.22]], bounce: 0.034, breathe: 1.6, idlePeriod: 1.1, lean: 22, armSwing: 1.1, heavy: 0.85 },
  parts: [
    { name: 'suit', sdf: a.body, finish: 'weave', color: rgb('#2a2140'), metalness: 0.1, roughness: 0.55, cell: 0.008, keep: 0.24 },
    { name: 'vest', sdf: vest, finish: 'lacquer', color: rgb('#3d2a66'), metalness: 0.2, roughness: 0.38, cell: 0.0065, keep: 0.2 },
    { name: 'throat', sdf: throat, finish: 'lacquer', color: rgb('#1387c4'), metalness: 0.1, roughness: 0.42, cell: 0.0055, keep: 0.25, bones: ['Neck', 'Head', 'Spine2'] },
    { name: 'helm', sdf: helm, finish: 'lacquer', color: rgb('#241a38'), metalness: 0.3, roughness: 0.25, cell: 0.004, keep: 0.2, bones: ['Head'] },
    { name: 'visor', sdf: within(grow(skull, -0.004), front(C[2] + 0.005), above(C[1] - 0.04), below(C[1] + 0.06)), finish: 'glow', color: [0, 0, 0], emissive: rgb('#ff5a1f'), metalness: 0, roughness: 0.3, cell: 0.006, keep: 0.3, bones: ['Head'] },
    { name: 'casque', sdf: casque, finish: 'porcelain', color: rgb('#e0521f'), metalness: 0, roughness: 0.3, cell: 0.005, keep: 0.22, bones: ['Head'], tint: (_x, y) => { const k = smoothstep(C[1] + 0.03, C[1] + 0.24, y); return [0.45 + 0.55 * k, 0.4 + 0.6 * k, 0.5 + 0.5 * k]; } },
    { name: 'quills', sdf: quills, finish: 'feather', color: rgb('#54306f'), metalness: 0.2, roughness: 0.46, cell: 0.005, keep: 0.16, bones: ['Hips'], tint: tips },
    { name: 'underquills', sdf: underQuills, finish: 'feather', color: rgb('#1a6f9c'), metalness: 0.2, roughness: 0.5, cell: 0.005, keep: 0.16, bones: ['Hips'] },
    { name: 'shoulders', sdf: shoulderQuills, finish: 'feather', color: rgb('#54306f'), metalness: 0.25, roughness: 0.42, cell: 0.005, keep: 0.18, bones: ['LeftArm', 'RightArm', 'LeftShoulder', 'RightShoulder'] },
    { name: 'sash', sdf: sash, finish: 'cloth', color: rgb('#d92f5d'), metalness: 0, roughness: 0.78, cell: 0.0055, keep: 0.2, bones: ['Hips', 'Spine', 'LeftUpLeg', 'RightUpLeg'] },
    { name: 'wraps', sdf: wraps, finish: 'cloth', color: rgb('#e3d3b4'), metalness: 0, roughness: 0.9, cell: 0.005, keep: 0.22 },
    { name: 'guards', sdf: union(guardPlate, kneeCap), finish: 'lacquer', color: rgb('#d24e1e'), metalness: 0.1, roughness: 0.3, cell: 0.0055, keep: 0.2 },
    { name: 'claws', sdf: union(claws, spur), finish: 'metal', color: rgb('#d8d3c6'), metalness: 0.85, roughness: 0.3, cell: 0.005, keep: 0.3 },
  ],
};
