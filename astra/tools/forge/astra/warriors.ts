import { anatomy, type Build } from '../anatomy';
import { rgb, type Finish, type Part, type Recipe } from '../recipe';
import { makeJoints, type Bone, type Proportions } from '../rig';
import { above, add, along, at, below, blend, box, cone, cut, ellipsoid, front, grow, mirror, mix, noise, smax, smin, sphere, torus, union, within, type Sdf, type V3 } from '../sdf';

/** Every ASTRA character shares one skeleton, so one set of clips and one set of blade paths fits them all. */
export const PROPORTIONS: Proportions = { hipHeight: 1.0, hipWidth: 0.1, torso: 1.0, shoulderWidth: 0.205, upperArm: 0.285, foreArm: 0.26, neck: 0.1 };
const j = makeJoints(PROPORTIONS), h = 1.0, Y = (f: number) => h + f;
const A = j.LeftArm, F = j.LeftForeArm, H = j.LeftHand, U = j.LeftUpLeg, K = j.LeftLeg, N = j.LeftFoot, C = add(j.Head, [0, 0.085, 0.014]);
const c = (x: number, y: number, z: number): V3 => add(C, [x, y, z]);

/** Solid of revolution about a vertical axis from [radius, height] points, bottom to top. */
const lathe = (o: V3, pts: [number, number][], flutes = 0, depth = 0): Sdf => (x, y, z) => {
  const px = x - o[0], pz = z - o[2], py = y - o[1];
  let r = Math.hypot(px, pz); if (flutes) r += depth * (0.5 + 0.5 * Math.cos(Math.atan2(pz, px) * flutes));
  let d = Infinity, inside = false;
  const poly: [number, number][] = [[0, pts[0][1]], ...pts, [0, pts[pts.length - 1][1]]];
  for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) {
    const [ax, ay] = poly[k], [bx, by] = poly[i], ex = bx - ax, ey = by - ay, wx = r - ax, wy = py - ay, t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
    if (ax !== 0 || bx !== 0) d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
    if (ay > py !== by > py && r < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
};
const curve = (pts: V3[], r0: number, r1: number): Sdf => union(...pts.slice(1).map((p, i) => cone(pts[i], p, r0 + ((r1 - r0) * i) / (pts.length - 1), r0 + ((r1 - r0) * (i + 1)) / (pts.length - 1))));

export type Crown = 'mukuta' | 'helm' | 'band' | 'horns' | 'antlers' | 'war' | 'none';
export interface Look {
  id: string; build: Build; skin: string; cloth: string; cloth2: string; metal: string; metalRough?: number;
  crown: Crown; hair?: string; hairLength?: number; topknot?: boolean; beard?: 'moustache' | 'full'; tusks?: boolean;
  /** How much armour: bare straps, a chest plate, or full plate. */
  armor: 'bare' | 'light' | 'plate'; mask?: boolean; glowEyes?: string; bodyFinish?: Finish; tint?: Part['tint']; ragged?: boolean; claws?: boolean;
}

export function warrior(l: Look): Recipe {
  const a = anatomy(j, l.build), parts: Part[] = [], m = l.build.muscle;
  const part = (name: string, sdf: Sdf, finish: Finish, color: string, o: Partial<Part> = {}) => {
    const metal = finish === 'gold' || finish === 'metal';
    parts.push({ name, sdf, finish, color: rgb(color), metalness: metal ? 1 : 0, roughness: metal ? (l.metalRough ?? 0.3) : finish === 'skin' ? 0.52 : finish === 'hair' ? 0.5 : 0.8, cell: 0.0068, keep: 0.2, ...o });
    // The mesher is generous; the shader draws the fine detail.
    const last = parts[parts.length - 1]; last.keep = last.keep! * 0.42;
  };

  // Defined abdomen, collarbones and serratus, added to the shared anatomy.
  const cuts: Sdf = (x, y, z) => {
    let d = a.body(x, y, z); if (d > 0.05 || d < -0.05) return d;
    if (z > 0.02 && Math.abs(x) < 0.075 * l.build.waist) {
      for (const f of [0.03, 0.095, 0.16, 0.222]) d = smax(d, -(Math.hypot((y - Y(f)) * 1.4, Math.max(0, Math.abs(x) - 0.05)) - 0.006 * m), 0.024);
      if (y > Y(0) && y < Y(0.4)) d = smax(d, -(Math.abs(x) - 0.003 * m), 0.026);
    }
    return d;
  };
  const collar = mirror(cone([0.02, Y(0.485), 0.052], add(A, [-0.02, 0.028, 0.03]), 0.011, 0.012));
  const body: Sdf = (x, y, z) => smin(cuts(x, y, z), collar(x, y, z), 0.03);
  const under: Sdf[] = [];
  part('body', body, l.bodyFinish ?? 'skin', l.skin, { cell: 0.0078, keep: 0.2, tint: l.tint });

  // Face, built feature by feature. A heavier build gets a heavier jaw.
  const jaw = 0.96 + (m - 1) * 0.35;
  let head: Sdf = blend(0.035, ellipsoid(c(0, 0.036, -0.014), [0.077, 0.09, 0.096]), ellipsoid(c(0, -0.03, 0.018), [0.063, 0.066, 0.074]), ellipsoid(c(0, -0.07, 0.036), [0.044 * jaw, 0.036, 0.046]), mirror(ellipsoid(c(0.044 * jaw, -0.055, 0.004), [0.027, 0.034, 0.042])));
  head = blend(0.016, head, mirror(ellipsoid(c(0.046, -0.014, 0.056), [0.021, 0.015, 0.021])), mirror(cone(c(0.011, 0.028, 0.0885), c(0.052, 0.036, 0.068), 0.0112, 0.0085)));
  head = blend(0.007, head, cone(c(0, 0.024, 0.087), c(0, -0.017, 0.101), 0.0062, 0.0074), ellipsoid(c(0, -0.0205, 0.1), [0.0086, 0.0072, 0.0092]), mirror(ellipsoid(c(0.0095, -0.0235, 0.0925), [0.0064, 0.0056, 0.0086])));
  head = cut(head, mirror(ellipsoid(c(0.031, 0.011, 0.1), [0.0178, 0.0074, 0.021])));
  head = blend(0.004, head, mirror(cone(c(0.016, 0.0165, 0.0905), c(0.047, 0.0175, 0.077), 0.0056, 0.0048)), mirror(cone(c(0.018, 0.0045, 0.0875), c(0.046, 0.006, 0.076), 0.0038, 0.0032)));
  const lips = union(ellipsoid(c(0, -0.0465, 0.0885), [0.0225, 0.0062, 0.0098]), ellipsoid(c(0, -0.0565, 0.0875), [0.019, 0.0068, 0.0098]));
  head = blend(0.0035, head, lips);
  head = cut(head, ellipsoid(c(0, -0.0515, 0.1), [0.0235, 0.0014, 0.012]));
  head = blend(0.01, head, mirror(within(ellipsoid(c(0.081, 0.002, -0.008), [0.011, 0.031, 0.02]), cut(sphere(c(0.081, 0.002, -0.008), 0.05), ellipsoid(c(0.092, 0.004, -0.004), [0.009, 0.018, 0.011])))));
  const face = blend(0.03, head, within(a.neck, above(j.Neck[1] - 0.005)));
  if (!l.mask) {
    const base = l.tint;
    part('face', face, l.bodyFinish ?? 'skin', l.skin, {
      cell: 0.0033, keep: 0.3, bones: ['Head', 'Neck', 'Spine2'],
      tint: (x, y, z, n) => {
        const t = base?.(x, y, z, n) ?? [1, 1, 1], dy = y - C[1], ax = Math.abs(x);
        const lip = Math.max(0, 1 - Math.hypot((x) / 0.024, (dy + 0.0515) / 0.013)) * (z > C[2] + 0.07 ? 1 : 0), brow = z > C[2] + 0.055 && ax > 0.01 && ax < 0.056 ? Math.max(0, 1 - Math.abs(dy - 0.036 + (ax - 0.03) ** 2 * 5) / 0.0075) : 0;
        const kohl = z > C[2] + 0.06 ? Math.max(0, 1 - Math.hypot((ax - 0.032) / 0.024, (dy - 0.011) / 0.0125)) : 0, mark = z > C[2] + 0.07 && ax < 0.0045 && dy > 0.04 && dy < 0.072 ? 1 : 0;
        const k = 1 - 0.8 * Math.min(1, brow * 1.8) - 0.5 * Math.min(1, kohl * 1.6);
        return mark && l.crown !== 'horns' ? [1, 0.12, 0.06] : [t[0] * k * (1 - lip * 0.12), t[1] * k * (1 - lip * 0.5), t[2] * k * (1 - lip * 0.42)];
      },
    });
    part('eyes', mirror(sphere(c(0.0305, 0.0105, 0.0745), 0.0148)), l.glowEyes ? 'glow' : 'eye', l.glowEyes ? '#000000' : '#cfc7bb', {
      cell: 0.0028, keep: 0.7, bones: ['Head'], roughness: 0.12, emissive: l.glowEyes ? rgb(l.glowEyes) : undefined,
      tint: l.glowEyes ? undefined : (x, y, z) => { const d = Math.hypot(Math.abs(x) - 0.0305, y - C[1] - 0.0105); return z < C[2] + 0.08 ? [1, 1, 1] : d < 0.0032 ? [0.01, 0.01, 0.01] : d < 0.0072 ? [0.16, 0.07, 0.03] : [1, 1, 1]; },
    });
  } else {
    // A closed face plate with a stern relief and burning sight.
    const plate = blend(0.01, ellipsoid(c(0, 0, 0.004), [0.09, 0.122, 0.106]), cone(c(0, 0.03, 0.1), c(0, -0.03, 0.116), 0.008, 0.012));
    const slit = mirror(at(c(0.034, 0.013, 0.095), [0, 18, 16], box([0.024, 0.0062, 0.05], 0.004))), mouth = union(...[-0.026, -0.013, 0, 0.013, 0.026].map((x) => at(c(x, -0.062, 0.09), [0, 0, 0], box([0.0028, 0.022, 0.05], 0.002))));
    part('face', cut(plate, slit, mouth), 'gold', l.metal, { cell: 0.0036, keep: 0.25, bones: ['Head'] });
    part('eyes', within(ellipsoid(c(0, 0, 0), [0.08, 0.1, 0.092]), front(C[2] + 0.02)), 'glow', '#000000', { cell: 0.007, keep: 0.3, bones: ['Head'], emissive: rgb(l.glowEyes ?? '#ffb347') });
  }

  // Hair: a combed shell, then locks that fall behind the shoulders.
  const hairs: Sdf[] = [];
  if (l.hair) {
    const len = l.hairLength ?? 0.3, comb = (f: Sdf, amp: number): Sdf => (x, y, z) => { const d = f(x, y, z); return d > 0.03 ? d : d + amp * Math.sin(Math.atan2(x, z - C[2]) * 46 + y * 16 + noise(x * 24, y * 9, z * 24) * 7); };
    const shell = cut(ellipsoid(c(0, 0.042, -0.02), [0.09, 0.098, 0.106]), at(c(0, -0.028, 0.076), [0, 0, 0], ellipsoid([0, 0, 0], [0.083, 0.105, 0.075])));
    const top = Y(0.62), end = top - len, z0 = -0.095;
    const fall = blend(0.03, cone([0, top + 0.06, z0 + 0.015], [0, top - 0.06, z0 - 0.01], 0.07, 0.075), ellipsoid([0, (top + end) / 2, z0 - 0.055], [0.1 + len * 0.1, len * 0.62, 0.036]), mirror(cone([0.07, top + 0.03, -0.05], [0.085, end + len * 0.25, z0 - 0.03], 0.03, 0.022)));
    hairs.push(comb(blend(0.03, shell, fall), 0.0026));
    if (l.topknot) hairs.push(comb(blend(0.014, ellipsoid(c(0, 0.155, -0.045), [0.043, 0.037, 0.043]), cone(c(0, 0.11, -0.03), c(0, 0.15, -0.045), 0.026, 0.024)), 0.0024));
  }
  if (l.beard) {
    const grain = (f: Sdf): Sdf => (x, y, z) => f(x, y, z) + 0.0012 * Math.sin(x * 900 + noise(x * 60, y * 40, z * 60) * 8);
    hairs.push(grain(mirror(curve([c(0.002, -0.0365, 0.0985), c(0.018, -0.0395, 0.0935), c(0.034, -0.0495, 0.0815), c(0.045, -0.052, 0.074), c(0.053, -0.041, 0.07)], 0.0062, 0.0022))));
    if (l.beard === 'full') hairs.push(grain(cut(within(grow(head, 0.0095), below(C[1] - 0.034, 0.32), above(C[1] - 0.12)), ellipsoid(c(0, -0.0505, 0.1), [0.026, 0.0105, 0.04]), ellipsoid(c(0, -0.01, 0.12), [0.05, 0.034, 0.05]))), grain(ellipsoid(c(0, -0.112, 0.052), [0.032, 0.042, 0.028])));
  }
  if (hairs.length) part('hair', union(...hairs), 'hair', l.hair ?? '#140d0a', { cell: 0.0045, keep: 0.2, bones: ['Head', 'Neck', 'Spine2'] });

  // Headgear.
  const HEAD: Partial<Part> = { cell: 0.0042, keep: 0.26, bones: ['Head'] }, gold: Sdf[] = [], gems: Sdf[] = [];
  const o = c(0, 0.056, -0.012), rim = torus(o, 0.0945, 0.108, 0.0085), earring = mirror(union(at(c(0.088, -0.043, -0.004), [0, 90, 90], torus([0, 0, 0], 0.014, 0.014, 0.0042)), sphere(c(0.088, -0.063, -0.004), 0.0085)));
  if (l.crown === 'mukuta') {
    gold.push(lathe(o, [[0.097, -0.012], [0.101, 0.03], [0.09, 0.05], [0.093, 0.066], [0.077, 0.096], [0.08, 0.11], [0.06, 0.142], [0.063, 0.154], [0.041, 0.19], [0.043, 0.2], [0.018, 0.235], [0.021, 0.247], [0.004, 0.29]], 16, 0.0045), rim,
      at(c(0, 0.118, 0.088), [-12, 0, 0], within(ellipsoid([0, 0, 0], [0.036, 0.062, 0.02]), above(-0.06))), mirror(at(c(0.092, 0.094, 0.012), [0, 0, -16], within(ellipsoid([0, 0.012, 0], [0.014, 0.06, 0.042]), above(-0.03)))), earring);
    gems.push(ellipsoid(c(0, 0.116, 0.108), [0.0125, 0.021, 0.009]), mirror(sphere(c(0.105, 0.1, 0.014), 0.009)));
  } else if (l.crown === 'helm') {
    gold.push(cut(lathe(o, [[0.103, -0.055], [0.108, -0.01], [0.104, 0.03], [0.083, 0.075], [0.05, 0.102], [0.018, 0.114], [0.014, 0.135], [0.02, 0.148], [0.003, 0.2]], 12, 0.003), at(c(0, -0.03, 0.09), [0, 0, 0], box([0.066, 0.068, 0.09], 0.03))), torus(o, 0.105, 0.112, 0.0075), cone(c(0, 0.078, 0.1), c(0, 0.0, 0.123), 0.0075, 0.006), mirror(at(c(0.092, -0.045, 0.02), [0, 0, 6], box([0.006, 0.044, 0.032], 0.006))));
    gems.push(sphere(c(0, 0.088, 0.103), 0.0105));
  } else if (l.crown === 'war') {
    // Winged war crown for champions.
    const wing = (deg: number, len: number, z: number): Sdf => { const t = (deg * Math.PI) / 180, s: V3 = [Math.sin(t) * 0.09 + 0.01, 0.05 + Math.cos(t) * 0.05, z]; return cone(c(...s), c(s[0] + Math.sin(t) * len, s[1] + Math.cos(t) * len, z - len * 0.35), 0.013, 0.003); };
    gold.push(lathe(o, [[0.099, -0.014], [0.103, 0.03], [0.092, 0.06], [0.066, 0.094], [0.03, 0.112], [0.026, 0.13], [0.003, 0.2]], 10, 0.004), rim, mirror(union(wing(34, 0.16, 0), wing(52, 0.17, -0.01), wing(70, 0.15, -0.02))), at(c(0, 0.12, 0.09), [-10, 0, 0], ellipsoid([0, 0, 0], [0.026, 0.07, 0.014])), earring);
    gems.push(ellipsoid(c(0, 0.11, 0.106), [0.013, 0.017, 0.009]));
  } else if (l.crown === 'band') {
    gold.push(torus(c(0, 0.056, -0.012), 0.0945, 0.11, 0.0072), at(c(0, 0.075, 0.098), [-8, 0, 0], ellipsoid([0, 0, 0], [0.022, 0.032, 0.008])), earring);
    if (l.topknot) gold.push(torus(c(0, 0.13, -0.038), 0.03, 0.03, 0.0065));
    gems.push(ellipsoid(c(0, 0.075, 0.106), [0.009, 0.0135, 0.007]));
  } else if (l.crown === 'horns' || l.crown === 'antlers') {
    const main = mirror(curve(l.crown === 'horns' ? [c(0.055, 0.09, 0.03), c(0.115, 0.13, 0.025), c(0.16, 0.2, 0.0), c(0.165, 0.29, 0.02), c(0.13, 0.36, 0.06)] : [c(0.045, 0.1, 0), c(0.09, 0.19, -0.03), c(0.17, 0.27, -0.03), c(0.2, 0.39, 0.0), c(0.16, 0.49, 0.03)], 0.027, 0.003));
    const extra = l.crown === 'horns' ? mirror(curve([c(0.03, 0.115, 0.06), c(0.045, 0.16, 0.08), c(0.045, 0.2, 0.075)], 0.012, 0.002)) : mirror(union(curve([c(0.09, 0.19, -0.03), c(0.1, 0.27, 0.05), c(0.08, 0.33, 0.08)], 0.015, 0.002), curve([c(0.17, 0.27, -0.03), c(0.25, 0.31, 0.02), c(0.29, 0.38, 0.03)], 0.014, 0.002), curve([c(0.2, 0.39, 0), c(0.26, 0.45, -0.03), c(0.27, 0.52, -0.03)], 0.01, 0.002)));
    const ringed = union(main, extra);
    part('horns', (x, y, z) => { const d = ringed(x, y, z); return d > 0.02 ? d : d + 0.0016 * Math.sin((y + Math.abs(x)) * 260); }, 'bone', l.crown === 'horns' ? '#2b211c' : '#8d8067', { cell: 0.0055, keep: 0.24, bones: ['Head'] });
    gold.push(torus(c(0, 0.056, -0.012), 0.0945, 0.11, 0.007), earring);
  }
  if (l.tusks) part('tusks', mirror(curve([c(0.021, -0.058, 0.086), c(0.027, -0.042, 0.103), c(0.028, -0.018, 0.106)], 0.0058, 0.0012)), 'bone', '#e8dcc0', { ...HEAD, cell: 0.0028, keep: 0.6 });
  if (gold.length) part('crown', union(...gold), 'gold', l.metal, HEAD);

  // Chest: a layered plate with a sun medallion, or a crossed baldric.
  const chest = cut(within(grow(a.torso, 0.018), above(Y(0.262), -0.4), below(Y(0.49), -0.35)), ellipsoid([0, Y(0.58), 0.04], [0.09, 0.11, 0.13]));
  const bands = [0, 1, 2, 3].map((i) => within(grow(a.torso, 0.015 - i * 0.001), above(Y(0.205 - i * 0.052), -0.3), below(Y(0.25 - i * 0.052), -0.3)));
  const disc = at([0, Y(0.36), 0.122 * l.build.depth], [90 - 6, 0, 0], lathe([0, 0, 0], [[0.052, -0.02], [0.055, 0.004], [0.044, 0.01], [0.042, 0.006], [0.028, 0.008], [0.026, 0.016], [0.004, 0.022]], 14, 0.004));
  const TORSO: Bone[] = ['Hips', 'Spine', 'Spine1', 'Spine2'], plates: Sdf[] = [];
  const baldric: Sdf = (x, y, z) => smax(grow(a.torso, 0.012)(x, y, z), Math.abs((y - Y(0.3)) * 0.78 - x * 0.62) - 0.023, 0.006);
  if (l.armor === 'plate') plates.push(chest, ...bands, disc); else if (l.armor === 'light') plates.push(chest, disc);
  if (l.armor !== 'plate') part('straps', union(baldric, l.armor === 'light' ? within(grow(a.torso, 0.011), above(Y(0.215), -0.3), below(Y(0.245), -0.3)) : baldric), 'leather', '#4a2a18', { bones: TORSO, keep: 0.16 });
  if (plates.length) part('chest', union(...plates), 'gold', l.metal, { cell: 0.0058, keep: 0.2, bones: TORSO });
  gems.push(...(plates.length ? [at([0, Y(0.36) + 0.002, 0.146 * l.build.depth], [0, 0, 0], sphere([0, 0, 0], 0.0145))] : []));

  // Necklaces lie on the chest rather than cutting through it.
  const drape = (drop: number, r: number, beads: number): Sdf => (x, y, z) => { const t = grow(a.torso, l.armor === 'bare' ? 0.006 : 0.022)(x, y, z), line = y - (Y(0.5) - drop * (1 - (x / 0.15) ** 2)); return z < -0.02 || Math.abs(x) > 0.15 ? 1 : Math.hypot(t, line) - r * (0.75 + 0.25 * Math.cos(x * beads)); };
  part('necklace', union(drape(0.05, 0.0085, 320), drape(0.095, 0.0065, 420)), 'gold', l.metal, { cell: 0.0045, keep: 0.22, bones: ['Spine2', 'Neck', 'Spine1'] });

  // Shoulders in three overlapping, upturned lames.
  if (l.armor !== 'bare') {
    const lame = (t: number, s: number, tilt: number): Sdf => mirror(at(add(mix(A, F, t), [0.012, 0.016, 0]), [0, 0, tilt], within(cut(ellipsoid([0, 0, 0], [0.098 * s, 0.076 * s, 0.1 * s]), ellipsoid([0, -0.014, 0], [0.09 * s, 0.07 * s, 0.092 * s])), above(-0.018))));
    const flare = mirror(curve([add(A, [0.06, 0.05, 0.0]), add(A, [0.12, 0.066, 0]), add(A, [0.155, 0.11, 0])], 0.022, 0.004));
    part('shoulders', union(lame(0.02, 1.12, -14), lame(0.2, 1.02, -32), lame(0.36, 0.9, -44), ...(l.armor === 'plate' ? [flare] : [])), 'gold', l.metal, { cell: 0.0056, keep: 0.22, bones: ['LeftArm', 'RightArm', 'LeftShoulder', 'RightShoulder'] });
  }
  // Arm guards, armlets, anklets and greaves.
  const limbs: Sdf[] = [within(grow(a.foreArm, 0.012), along(F, H, 0.24, 0.93)), within(grow(a.foreArm, 0.018), along(F, H, 0.2, 0.28)), within(grow(a.foreArm, 0.018), along(F, H, 0.88, 0.96)), mirror(within(grow(cone(A, F, 0.056 * l.build.limb * m, 0.05 * l.build.limb * m), 0.006), along(A, F, 0.56, 0.66))), within(grow(a.shin, 0.014), along(K, N, 0.86, 0.95))];
  if (l.armor === 'plate') limbs.push(within(grow(a.shin, 0.013), along(K, N, 0.14, 0.86)), mirror(ellipsoid(add(K, [0, 0.012, 0.036]), [0.056, 0.07, 0.04])));
  part('guards', union(...limbs), 'gold', l.metal, { cell: 0.0058, keep: 0.2 });
  if (l.claws) part('claws', mirror(union(...[-0.026, -0.008, 0.01, 0.028].map((z) => { const f = mix(H, j.LeftFist, 0.8), b = add(f, [-0.012, -0.036, z]); return curve([b, add(b, [-0.022, -0.016, 0.004]), add(b, [-0.05, -0.01, 0.006])], 0.0085, 0.001); }))), 'bone', '#1d1714', { cell: 0.004, keep: 0.4, bones: ['LeftHand', 'RightHand'] });

  // Dhoti: gathered at the waist, full at the thigh, tied below the knee, with deep falling folds.
  const fold: Sdf = (x, y, z) => 0.0055 * Math.sin(Math.atan2(z, Math.abs(x) - 0.1) * 11 + y * 9) + 0.007 * noise(x * 16, y * 7, z * 16) + 0.003 * Math.sin(y * 48 + noise(x * 9, y * 5, z * 9) * 7);
  const trouser = blend(0.05, grow(a.thigh, 0.015), grow(a.pelvis, 0.013), ellipsoid([0, h - 0.03, -0.004], [0.158 * l.build.waist, 0.115, 0.13 * l.build.depth]), mirror(cone(add(U, [0.004, -0.02, 0]), add(K, [0, 0.02, 0]), 0.106 * l.build.limb, 0.082 * l.build.limb)), mirror(cone(add(K, [0, 0.02, 0]), mix(K, N, 0.36), 0.082 * l.build.limb, 0.056)));
  const LEGS: Bone[] = ['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'], border = (y: number): V3 => (y < mix(K, N, 0.25)[1] ? [2.4, 1.5, 0.35] : [1, 1, 1]);
  const hem = above(mix(K, N, 0.31)[1]), cloth: Sdf = (x, y, z) => smax(trouser(x, y, z) - fold(x, y, z), hem(x, y, z), 0.01);
  under.push(cloth);
  part('dhoti', cloth, 'cloth', l.cloth2, { cell: 0.0068, keep: 0.16, bones: LEGS, tint: (_x, y) => border(y) });
  // The sash hangs in pleats at the front and sides.
  const panel = (sx: number, z: number, deg: number, w: number, len: number): Sdf => {
    const f = box([w, len / 2, 0.0068], 0.006);
    return at([sx, Y(0.045) - len / 2, z], [z > 0 ? -7 : 8, deg, 0], (x, y, zz) => { const t = 1 - (y + len / 2) / len; return f(x / (1 + t * 0.3), y + (l.ragged ? 0.05 * noise(x * 60, 1, 2) : 0.016 * Math.abs(Math.sin(x * 40))), zz - 0.009 * Math.sin(x * 85) * (0.3 + 0.7 * t)); });
  };
  const sash = union(panel(0, 0.146 * l.build.depth, 0, 0.058, 0.56), panel(0, -0.146 * l.build.depth, 0, 0.1, 0.5), mirror(panel(0.152 * l.build.waist, 0.0, 84, 0.075, 0.4)));
  part('sash', sash, 'cloth', l.cloth, { cell: 0.0056, keep: 0.18, bones: ['Hips', 'LeftUpLeg', 'RightUpLeg'], tint: (_x, y, z) => (y < Y(0.045) - (Math.abs(z) > 0.1 ? (z > 0 ? 0.52 : 0.46) : 0.365) ? [2.2, 1.7, 0.6] : [1, 1, 1]) });
  const belt = union(torus([0, Y(0.045), 0], 0.158 * l.build.waist, 0.132 * l.build.depth, 0.017), torus([0, Y(0.078), 0], 0.15 * l.build.waist, 0.124 * l.build.depth, 0.0075), at([0, Y(0.045), 0.146 * l.build.depth], [84, 0, 0], lathe([0, 0, 0], [[0.05, -0.014], [0.052, 0.008], [0.038, 0.014], [0.034, 0.01], [0.012, 0.024], [0.002, 0.026]], 10, 0.004)));
  part('belt', belt, 'gold', l.metal, { cell: 0.0052, keep: 0.22, bones: ['Hips'] });
  if (l.armor !== 'bare') under.push(chest);
  if (l.armor === 'plate') under.push(...bands);
  parts[0].under = union(...under);
  // Sandals and their straps.
  part('sandals', union(within(grow(a.boot, 0.006), below(0.017)), within(grow(a.boot, 0.0055), along(add(N, [0, 0, 0]), j.LeftToeBase, 0.5, 0.72))), 'leather', '#3a2114', { keep: 0.18 });
  if (gems.length) part('gems', union(...gems), 'glow', '#120202', { cell: 0.0034, keep: 0.45, bones: ['Head', 'Spine2', 'Spine1'], roughness: 0.1, emissive: rgb(l.glowEyes ?? '#c2150f') });
  return { id: l.id, proportions: PROPORTIONS, build: l.build, skin: a.body, parts, style: { walkSpeed: 0, runSpeed: 0, walkPeriod: 1, runPeriod: 1, stance: [0, 0, 0], guard: [[0, 0, 0], [0, 0, 0]], bounce: 0, breathe: 0, idlePeriod: 1, lean: 0, armSwing: 0, heavy: 1 } };
}

const HERO: Build = { width: 1.08, depth: 1.04, waist: 0.94, muscle: 1.1, limb: 1.05 };
const stone = (hot: V3): Part['tint'] => (x, y, z) => { const v = Math.abs(noise(x * 9, y * 9, z * 9) - 0.5) + Math.abs(noise(x * 21, y * 21, z * 21) - 0.5) * 0.4; return v < 0.045 ? hot : [0.75 + v * 0.5, 0.75 + v * 0.5, 0.75 + v * 0.5]; };
const hide = (dark: V3): Part['tint'] => (x, y, z) => { const v = noise(x * 13, y * 6, z * 13); return v > 0.62 ? dark : [0.85 + v * 0.3, 0.85 + v * 0.3, 0.85 + v * 0.3]; };

export const LOOKS: Look[] = [
  { id: 'swordsman', build: HERO, skin: '#8a5230', cloth: '#8a120d', cloth2: '#c4ae84', metal: '#d9a441', crown: 'mukuta', hair: '#120c0a', hairLength: 0.34, beard: 'moustache', armor: 'plate' },
  { id: 'gadhaWarrior', build: { width: 1.2, depth: 1.16, waist: 1.1, muscle: 1.26, limb: 1.2 }, skin: '#74431f', cloth: '#b5480f', cloth2: '#c9a15a', metal: '#cf9434', crown: 'war', hair: '#1a110c', hairLength: 0.24, beard: 'full', armor: 'light' },
  { id: 'archer', build: { width: 1.0, depth: 0.98, waist: 0.88, muscle: 1.02, limb: 0.98 }, skin: '#99623a', cloth: '#1f5f45', cloth2: '#e2d6b8', metal: '#dcae55', crown: 'band', hair: '#100b0a', hairLength: 0.42, topknot: true, armor: 'light' },
  { id: 'spearman', build: { width: 1.06, depth: 1.02, waist: 0.92, muscle: 1.08, limb: 1.02 }, skin: '#623618', cloth: '#1c3a78', cloth2: '#ccc3b0', metal: '#d3a24a', crown: 'helm', hair: '#0f0b0b', hairLength: 0.26, beard: 'moustache', armor: 'plate' },
  { id: 'soldier', build: { width: 1.02, depth: 1, waist: 1, muscle: 1.02, limb: 1 }, skin: '#6b3e20', cloth: '#4d1410', cloth2: '#6d5a42', metal: '#8a6234', metalRough: 0.46, crown: 'helm', beard: 'moustache', hair: '#130d0b', hairLength: 0.16, armor: 'light' },
  { id: 'guardian', build: { width: 1.18, depth: 1.12, waist: 1.04, muscle: 1.18, limb: 1.14 }, skin: '#4d5355', cloth: '#1d2a33', cloth2: '#2b2b30', metal: '#9c7a3c', metalRough: 0.4, crown: 'helm', armor: 'plate', mask: true, glowEyes: '#39f0dc', bodyFinish: 'stone' },
  { id: 'rakshasa', build: { width: 1.24, depth: 1.18, waist: 1.08, muscle: 1.32, limb: 1.24 }, skin: '#5b3a4a', cloth: '#5c1412', cloth2: '#2e2220', metal: '#7a5a30', metalRough: 0.5, crown: 'horns', hair: '#1c0c08', hairLength: 0.5, beard: 'full', tusks: true, armor: 'bare', glowEyes: '#ff5a1e', bodyFinish: 'demon', tint: hide([0.55, 0.4, 0.45]), claws: true },
  { id: 'vetala', build: { width: 0.94, depth: 0.88, waist: 0.76, muscle: 0.88, limb: 0.86 }, skin: '#7e9486', cloth: '#26352e', cloth2: '#3b4038', metal: '#5f6a55', metalRough: 0.55, crown: 'none', hair: '#c9d2c4', hairLength: 0.6, tusks: true, armor: 'bare', glowEyes: '#9dff6a', bodyFinish: 'demon', tint: hide([0.6, 0.7, 0.62]), ragged: true, claws: true },
  { id: 'shilaraja', build: { width: 1.3, depth: 1.24, waist: 1.16, muscle: 1.32, limb: 1.3 }, skin: '#5e6663', cloth: '#143c3a', cloth2: '#33403e', metal: '#6f7f74', metalRough: 0.52, crown: 'mukuta', armor: 'plate', mask: true, glowEyes: '#2ff5de', bodyFinish: 'stone', tint: stone([0.25, 1.9, 1.7]) },
  { id: 'suvarna', build: { width: 1.16, depth: 1.1, waist: 0.98, muscle: 1.2, limb: 1.12 }, skin: '#a06c38', cloth: '#7a0f1d', cloth2: '#f0e2bd', metal: '#f0bd4c', metalRough: 0.2, crown: 'mukuta', hair: '#e9e4da', hairLength: 0.44, beard: 'full', armor: 'plate', glowEyes: '#ffd36a' },
  { id: 'vajrakaya', build: { width: 1.24, depth: 1.14, waist: 1.0, muscle: 1.3, limb: 1.2 }, skin: '#5d6f96', cloth: '#2a2f7a', cloth2: '#d8dcea', metal: '#c9ced8', metalRough: 0.24, crown: 'war', hair: '#e6ecff', hairLength: 0.4, beard: 'full', armor: 'plate', glowEyes: '#7fb4ff' },
  { id: 'kalavetala', build: { width: 1.1, depth: 1, waist: 0.82, muscle: 1.06, limb: 1.0 }, skin: '#56685a', cloth: '#1b2a1f', cloth2: '#2a3027', metal: '#6b6a45', metalRough: 0.55, crown: 'antlers', hair: '#1b231c', hairLength: 0.68, tusks: true, armor: 'bare', glowEyes: '#a6ff4d', bodyFinish: 'demon', tint: hide([0.42, 0.6, 0.42]), ragged: true, claws: true },
  { id: 'agnisura', build: { width: 1.34, depth: 1.26, waist: 1.12, muscle: 1.4, limb: 1.32 }, skin: '#3a2420', cloth: '#6e1408', cloth2: '#1c1412', metal: '#5c3a22', metalRough: 0.45, crown: 'horns', hair: '#ff6a1c', hairLength: 0.55, beard: 'full', tusks: true, armor: 'light', glowEyes: '#ff7a1a', bodyFinish: 'stone', tint: stone([9, 1.9, 0.25]), claws: true },
];
