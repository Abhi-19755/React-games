import type { Build } from '../anatomy';
import { rgb, type Finish, type Part, type Recipe } from '../recipe';
import { BONES, makeJoints, type Bone, type Proportions } from '../rig';
import { above, add, along, at, below, blend, box, chisel, cone, cut, ellipsoid, grow, mirror, mix, noise, smax, smoothstep, sphere, torus, union, within, type Sdf, type V3 } from '../sdf';
import { human, type Figure, type Human } from './human';
import { paintSkin, type Paint } from './skin';

/** Every ASTRA character shares one skeleton, so one set of clips and one set of blade paths fits them all. */
export const PROPORTIONS: Proportions = { hipHeight: 1.0, hipWidth: 0.1, torso: 1.0, shoulderWidth: 0.205, upperArm: 0.285, foreArm: 0.26, neck: 0.1 };
const j = makeJoints(PROPORTIONS), h = 1.0, Y = (f: number) => h + f;
const A = j.LeftArm, F = j.LeftForeArm, H = j.LeftHand, U = j.LeftUpLeg, K = j.LeftLeg, N = j.LeftFoot, C = add(j.Head, [0, 0.085, 0.014]);
/** Headgear is drawn on a standard head, then fitted to each fighter's own. */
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


export type Crown = 'mukuta' | 'helm' | 'band' | 'horns' | 'antlers' | 'war' | 'mongkol' | 'kabuto' | 'diadem' | 'none';
export type Hair = 'long' | 'topknot' | 'bun' | 'braid' | 'short';
export interface Look {
  id: string; figure: Figure; tone: string; cloth: string; cloth2: string; metal: string; metalRough?: number; crown: Crown;
  hair?: Hair; hairColor?: string; hairLength?: number; beard?: 'moustache' | 'full' | 'long'; tusks?: boolean; horns?: boolean;
  /** Bare skin with straps, a chest plate, full plate, a robe over one shoulder, laced scales, or a wrapped bodice. */
  armor: 'bare' | 'light' | 'plate' | 'robe' | 'lamellar' | 'bodice';
  legs?: 'dhoti' | 'wide' | 'shorts'; wraps?: string; beads?: string; mask?: boolean; glowEyes?: string; iris?: V3; stone?: boolean; tint?: Part['tint']; ragged?: boolean; claws?: boolean;
  paint?: Partial<Omit<Paint, 'tone' | 'seed'>>; texture?: number;
  /** What plates are made of, and the colour of the lines of power cut into them. */
  plate?: 'gold' | 'metal' | 'stone'; runes?: string; necklace?: boolean; hem?: V3; sashHem?: V3; clothFinish?: Finish;
}

/** Eyeball with rings placed exactly at the pupil and the edge of the iris. */
function eyes(m: Human, iris: V3, glow: boolean): { mesh: NonNullable<Part['mesh']>; tint: Part['tint'] } {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], R = m.eyeRadius, S = 22, rings = [0, 0.09, 0.17, 0.185, 0.27, 0.36, 0.43, 0.47, 0.62, 0.85, 1.15, 1.5];
  for (const side of [1, -1]) {
    const base = pos.length / 3; for (const a of rings) for (let s = 0; s < S; s++) { const f = (s / S) * Math.PI * 2, n: V3 = [Math.sin(a) * Math.cos(f), Math.sin(a) * Math.sin(f), Math.cos(a)]; nor.push(...n); pos.push(m.eye[0] * side + n[0] * R, m.eye[1] + n[1] * R, m.eye[2] + n[2] * R); }
    for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < S; s++) { const a = base + r * S + s, b = base + r * S + ((s + 1) % S); idx.push(a, a + S, b, b, a + S, b + S); }
  }
  const n = pos.length / 3, joints = new Uint8Array(n * 4), weights = new Float32Array(n * 4); for (let i = 0; i < n; i++) { joints[i * 4] = BONES.indexOf('Head'); weights[i * 4] = 1; }
  return { mesh: { positions: new Float32Array(pos), normals: new Float32Array(nor), indices: new Uint32Array(idx), joints, weights }, tint: glow ? undefined : (x, y) => {
    const dx = Math.abs(x) - m.eye[0], dy = y - m.eye[1], a = Math.asin(Math.min(1, Math.hypot(dx, dy) / R)), f = Math.atan2(dy, dx);
    if (a < 0.178) return [0.006, 0.005, 0.005]; if (a < 0.45) { const k = (0.55 + 0.45 * Math.sin(f * 9) ** 2) * (a > 0.41 ? 0.28 : 1) * (dy > 0 ? 0.6 : 1.15); return [iris[0] * k, iris[1] * k, iris[2] * k]; }
    const shade = 0.82 - 0.3 * smoothstep(0.002, 0.009, dy); return [shade, shade * 0.93, shade * 0.88];
  } };
}

export async function warrior(l: Look): Promise<Recipe> {
  const PLATE: Finish = l.plate ?? 'gold', rough = (f: Sdf): Sdf => (l.plate === 'stone' ? chisel(f, 0.03, 17) : f), HEM: V3 = l.hem ?? [2.0, 1.4, 0.45], SASH: V3 = l.sashHem ?? [2.2, 1.7, 0.6];
  const m = human(l.figure, j), B = m.sdf, woman = l.figure.sex === 'female', bulk = l.figure.bulk ?? 1, parts: Part[] = [];
  const build: Build = { width: bulk, depth: bulk, waist: (woman ? 0.9 : 0.98) * bulk * (1 + 0.16 * Math.max(0, l.figure.weight)), muscle: 1, limb: bulk };
  // The body, divided where the arm leaves the chest, so plates fitted to one never catch the other.
  const armSide = (x: number, y: number) => (Math.abs(x) - 0.168) * 0.94 + (y - 1.405) * 0.33;
  const trunk: Sdf = (x, y, z) => Math.max(B(x, y, z), armSide(x, y)), limb: Sdf = (x, y, z) => Math.max(B(x, y, z), -armSide(x, y));
  const part = (name: string, sdf: Sdf, finish: Finish, color: string, o: Partial<Part> = {}) => {
    const metal = finish === 'gold' || finish === 'metal';
    parts.push({ name, sdf, finish, color: rgb(color), metalness: metal ? 1 : 0, roughness: metal ? (l.metalRough ?? 0.3) : finish === 'hair' ? 0.42 : 0.8, cell: 0.0062, keep: 0.14, ...o });
    // Sculpted parts are finer than they need to be; the shader draws the engraving and the weave.
    const last = parts[parts.length - 1]; last.keep = last.keep! * (['beard', 'gems', 'jewels', 'horns', 'tusks', 'claws'].includes(name) ? 0.9 : 0.55);
  };
  /** For parts that lie on the skin. */
  const worn = (allowed?: Bone[]): Partial<Part> => ({ weigh: (x, y, z) => m.follow(x, y, z, allowed) });
  const TORSO: Bone[] = ['Hips', 'Spine', 'Spine1', 'Spine2'], under: Sdf[] = [];
  /** A rounded bead that runs along the edge of a plate. */
  const piping = (surface: Sdf, lift: number, edge: Sdf, r: number, extent: Sdf): Sdf => (x, y, z) => Math.max(Math.hypot(surface(x, y, z) - lift, edge(x, y, z)) - r, extent(x, y, z));

  // Skin.
  // Hex colours are what the eye sees in shade; daylight in the realms adds the rest.
  const seed = [...l.id].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 997, 7) / 50, tone = rgb(l.tone).map((v) => v * 0.78) as V3;
  const skinPart: Part = { name: 'body', sdf: B, mesh: m, finish: l.stone ? 'stone' : 'skin', color: l.stone ? tone : [1, 1, 1], metalness: 0, roughness: 0.55, keep: 1, tint: l.tint };
  if (!l.stone) skinPart.texture = await paintSkin(m, { tone, seed, female: woman, brows: l.glowEyes ? undefined : rgb(l.hairColor ?? '#120c0a'), ...l.paint }, l.texture ?? 1024);
  parts.push(skinPart);
  const eye = eyes(m, l.iris ?? [0.16, 0.07, 0.03], !!l.glowEyes);
  parts.push({ name: 'eyes', sdf: mirror(sphere(m.eye, m.eyeRadius)), mesh: eye.mesh, tint: eye.tint, finish: l.glowEyes ? 'glow' : 'eye', color: l.glowEyes ? [0, 0, 0] : [1, 1, 1], metalness: 0, roughness: 0.08, emissive: l.glowEyes ? rgb(l.glowEyes) : undefined, keep: 1 });

  // Measure this head, then map the standard head onto it.
  let hx = 0, z0 = 9, z1 = -9, top = 0; const [, ey, ez] = m.eye;
  for (let i = 0; i < m.positions.length; i += 3) { const [x, y, z] = m.positions.subarray(i, i + 3); if (y < ey + 0.028 || Math.abs(x) > 0.12) continue; if (y > ey + 0.062) hx = Math.max(hx, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); top = Math.max(top, y); }
  const hs = Math.max(hx / 0.0765, (z1 - z0) / 2 / 0.094), o0 = c(0, 0.036, -0.014), o1: V3 = [0, top - 0.089 * hs, (z0 + z1) / 2];
  const fit = (f: Sdf): Sdf => (x, y, z) => hs * f((x - o1[0]) / hs + o0[0], (y - o1[1]) / hs + o0[1], (z - o1[2]) / hs + o0[2]);
  const HEAD: Partial<Part> = { cell: 0.004, keep: 0.2, bones: ['Head'] };

  // Hair grows from the scalp, then falls, or is tied.
  const hairs: Sdf[] = [], beard: Sdf[] = [], comb = (f: Sdf, amp: number): Sdf => (x, y, z) => { const d = f(x, y, z); return d > 0.03 ? d : d + amp * Math.sin(Math.atan2(x, z - o1[2]) * 52 + y * 16 + noise(x * 24, y * 9, z * 24) * 7) + amp * 0.6 * Math.sin(Math.atan2(x, z - o1[2]) * 131 + noise(x * 40, y * 12, z * 40) * 9); };
  if (l.hair) {
    const line: Sdf = (x, y, z) => { const ax = Math.abs(x), brow = ey + 0.063 - Math.max(0, ax - 0.04) * 0.75; return Math.min(brow - y, Math.max(z - (ez - 0.062) - Math.max(0, y - ey) * 0.5, ey - 0.092 + (woman ? 0 : 0.012) - y)); };
    const shell: Sdf = (x, y, z) => smax(smax(grow(B, 0.0105)(x, y, z), line(x, y, z), 0.012), Math.abs(x) - hx - 0.009, 0.008), len = l.hairLength ?? 0.3, crownAt: V3 = [0, top - 0.005, o1[2] - 0.045], bz = z0 - 0.002;
    if (l.hair === 'long') { const end = ey - 0.09 - len, a = ey - 0.05; hairs.push(comb(blend(0.03, shell, cone([0, ey + 0.02, bz + 0.03], [0, a - 0.05, bz - 0.004], 0.062, 0.066), ellipsoid([0, (a + end) / 2, bz - 0.042], [0.088 + len * 0.1, (a - end) * 0.56, 0.034]), mirror(cone([0.062, a, bz + 0.035], [0.08, end + len * 0.3, bz - 0.02], 0.026, 0.018))), 0.0022)); }
    else hairs.push(comb(shell, 0.0009));
    if (l.hair === 'topknot' || l.hair === 'bun') { const b = l.hair === 'bun' ? add(crownAt, [0, -0.028, -0.055]) : add(crownAt, [0, 0.034, 0.005]), r = l.hair === 'bun' ? 0.046 : 0.034; hairs.push(comb(blend(0.014, ellipsoid(b, [r, r * 0.86, r]), cone(mix(b, o1, 0.35), b, r * 0.8, r * 0.6)), 0.0022)); if (l.hair === 'topknot') hairs.push(comb(curve([b, add(b, [0, 0.03, -0.03]), add(b, [0, 0.0, -0.075]), add(b, [0, -0.07, -0.095])], 0.022, 0.008), 0.0016)); }
    if (l.hair === 'braid') { const pts: V3[] = [add(crownAt, [0, -0.05, -0.05]), [0, ey - 0.03, bz - 0.022], [0.01, ey - 0.16, bz - 0.05], [0.02, ey - 0.3, bz - 0.062], [0.015, ey - 0.3 - len * 0.6, bz - 0.052], [0.005, ey - 0.3 - len, bz - 0.04]]; const rope = curve(pts, 0.031, 0.013); hairs.push((x, y, z) => { const d = rope(x, y, z); return d > 0.03 ? d : d + 0.0052 * Math.abs(Math.sin(y * 74 + (x > 0.008 ? 1.2 : -0.4))) - 0.003; }); }
  }
  if (l.beard) {
    const grain = (f: Sdf): Sdf => (x, y, z) => f(x, y, z) + 0.001 * Math.sin(x * 900 + noise(x * 60, y * 40, z * 60) * 8);
    let ny = ey, nz = -9, chin = 9; for (let i = 0; i < m.positions.length; i += 3) { const [x, y, z] = m.positions.subarray(i, i + 3); if (Math.abs(x) < 0.006 && y > ey - 0.075 && y < ey + 0.02 && z > nz) { nz = z; ny = y; } if (Math.abs(x) < 0.02 && z > ez - 0.005 && y > ey - 0.15 && y < chin) chin = y; }
    const my = ny - (ny - chin) * 0.47, lip = (x: number, y: number, up: number): V3 => { let z = ez + 0.06; for (let i = 0; i < 40 && B(x, y, z) > up; i++) z -= Math.max(0.0008, B(x, y, z) - up); return [x, y, z]; };
    beard.push(grain(mirror(curve([lip(0.002, my + 0.0105, 0.001), lip(0.014, my + 0.0095, 0.002), lip(0.026, my + 0.002, 0.003), lip(0.034, my - 0.003, 0.006), add(lip(0.037, my + 0.002, 0.008), [0.005, 0.008, -0.002])], 0.0052, 0.0017))));
    if (l.beard !== 'moustache') { const area: Sdf = (x, y, z) => { const ax = Math.abs(x); return Math.max(y - (my - 0.011 + Math.max(0, ax - 0.026) * 1.15), chin - 0.028 - y, (ez - 0.062) - z, 0.0); }; beard.push(grain((x, y, z) => { const t = area(x, y, z); return smax(grow(B, 0.0075 * smoothstep(0.03, 0.0, t) + 0.001)(x, y, z), t - 0.002, 0.008); })); const p0: V3 = [0, chin + 0.006, ez - 0.004], L = l.beard === 'long' ? 0.15 : 0.035; beard.push(grain(blend(0.012, ellipsoid(p0, [0.031, 0.022, 0.025]), cone(p0, add(p0, [0, -L, 0.012]), 0.025, 0.007)))); }
  }
  if (hairs.length) part('hair', union(...hairs), 'hair', l.hairColor ?? '#140d0a', { cell: 0.0042, keep: 0.17, bones: ['Head', 'Neck', 'Spine2'] });
  if (beard.length) part('beard', union(...beard), 'hair', l.hairColor ?? '#140d0a', { cell: 0.0034, keep: 0.2, bones: ['Head'] });

  // Headgear.
  const gold: Sdf[] = [], gems: Sdf[] = [];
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
    if (l.hair === 'topknot') gold.push(torus(c(0, 0.112, -0.05), 0.024, 0.024, 0.006));
    gems.push(ellipsoid(c(0, 0.075, 0.106), [0.009, 0.0135, 0.007]));
  } else if (l.crown === 'horns' || l.crown === 'antlers') {
    const main = mirror(curve(l.crown === 'horns' ? [c(0.055, 0.09, 0.03), c(0.115, 0.13, 0.025), c(0.16, 0.2, 0.0), c(0.165, 0.29, 0.02), c(0.13, 0.36, 0.06)] : [c(0.045, 0.1, 0), c(0.09, 0.19, -0.03), c(0.17, 0.27, -0.03), c(0.2, 0.39, 0.0), c(0.16, 0.49, 0.03)], 0.027, 0.003));
    const extra = l.crown === 'horns' ? mirror(curve([c(0.03, 0.115, 0.06), c(0.045, 0.16, 0.08), c(0.045, 0.2, 0.075)], 0.012, 0.002)) : mirror(union(curve([c(0.09, 0.19, -0.03), c(0.1, 0.27, 0.05), c(0.08, 0.33, 0.08)], 0.015, 0.002), curve([c(0.17, 0.27, -0.03), c(0.25, 0.31, 0.02), c(0.29, 0.38, 0.03)], 0.014, 0.002), curve([c(0.2, 0.39, 0), c(0.26, 0.45, -0.03), c(0.27, 0.52, -0.03)], 0.01, 0.002)));
    const ringed = union(main, extra);
    part('horns', fit((x, y, z) => { const d = ringed(x, y, z); return d > 0.02 ? d : d + 0.0016 * Math.sin((y + Math.abs(x)) * 260); }), 'bone', l.crown === 'horns' ? '#2b211c' : '#8d8067', { cell: 0.0055, keep: 0.24, bones: ['Head'] });
    gold.push(torus(c(0, 0.056, -0.012), 0.0945, 0.11, 0.007), earring);
  }
  if (l.tusks) part('tusks', fit(mirror(curve([c(0.0205, -0.064, 0.084), c(0.0265, -0.05, 0.1), c(0.0275, -0.03, 0.103)], 0.0052, 0.0012))), 'bone', '#e8dcc0', { ...HEAD, cell: 0.0028, keep: 0.6 });
  if (l.crown === 'mongkol') {
    // A plaited headband with a stiff tail and tassels, worn into the ring.
    const plait: Sdf = (x, y, z) => { const d = torus(c(0, 0.052, -0.012), 0.093, 0.108, 0.0125)(x, y, z); return d > 0.02 ? d : d + 0.0034 * Math.sin(Math.atan2(x, z - C[2]) * 34 + (y - C[1]) * 320); };
    part('band', fit(union(plait, cone(c(0, 0.055, -0.115), c(0, 0.075, -0.24), 0.0125, 0.006), mirror(cone(c(0.092, 0.045, 0.0), c(0.1, -0.05, 0.005), 0.0052, 0.0085)))), 'cloth', l.cloth, HEAD); gold.push(torus(c(0, 0.0705, -0.156), 0.013, 0.013, 0.004));
  } else if (l.crown === 'kabuto') {
    // Ridged bowl, flared neck guard and a crescent crest.
    const bowl = cut(lathe(o, [[0.101, -0.02], [0.107, 0.012], [0.102, 0.045], [0.08, 0.082], [0.045, 0.104], [0.012, 0.112], [0.003, 0.122]], 18, 0.0036), at(c(0, -0.03, 0.09), [0, 0, 0], box([0.07, 0.066, 0.09], 0.03)));
    const flap = (i: number): Sdf => cut(within(cut(ellipsoid(c(0, 0.0 - i * 0.026, -0.02), [0.115 + i * 0.015, 0.07, 0.13 + i * 0.014]), ellipsoid(c(0, -0.004 - i * 0.026, -0.02), [0.109 + i * 0.015, 0.07, 0.124 + i * 0.014])), below(C[1] + 0.012 - i * 0.026), above(C[1] - 0.02 - i * 0.026)), at(c(0, -0.04, 0.1), [0, 0, 0], box([0.09, 0.2, 0.1], 0.02)));
    gold.push(bowl, flap(0), flap(1), flap(2), torus(o, 0.104, 0.112, 0.006), mirror(curve([c(0.008, 0.075, 0.108), c(0.05, 0.105, 0.112), c(0.085, 0.165, 0.1), c(0.082, 0.235, 0.088)], 0.0095, 0.002))); gems.push(sphere(c(0, 0.075, 0.112), 0.0105));
  } else if (l.crown === 'diadem') {
    // Fine chain across the parting, a pendant on the brow, flowers of gold behind the ears.
    const petal = (k: number): Sdf => { const a = (k * Math.PI * 2) / 7; return ellipsoid(c(0.088, 0.03 + Math.cos(a) * 0.017, -0.03 + Math.sin(a) * 0.017), [0.006, 0.0095, 0.0095]); };
    gold.push(torus(c(0, 0.06, -0.012), 0.0925, 0.107, 0.0046), torus(c(0, 0.073, -0.016), 0.087, 0.102, 0.0028), ...[-0.05, -0.025, 0, 0.025, 0.05].map((x) => cone(c(x, 0.066, Math.sqrt(Math.max(0, 1 - (x / 0.0925) ** 2)) * 0.107 - 0.012), c(x * 0.96, 0.092 - Math.abs(x) * 0.35, Math.sqrt(Math.max(0, 1 - (x / 0.0925) ** 2)) * 0.1 - 0.012), 0.0045, 0.0016)), mirror(union(...[0, 1, 2, 3, 4, 5, 6].map(petal), sphere(c(0.092, 0.03, -0.03), 0.007))), earring);
    gems.push(ellipsoid(c(0, 0.047, 0.0985), [0.0065, 0.0095, 0.005]));
  }
  if (l.mask) {
    // A closed face plate with a stern relief and burning sight.
    const plate = blend(0.01, ellipsoid(c(0, 0, 0.004), [0.09, 0.122, 0.106]), cone(c(0, 0.03, 0.1), c(0, -0.03, 0.116), 0.008, 0.012));
    const slit = mirror(at(c(0.034, 0.013, 0.095), [0, 18, 16], box([0.024, 0.0062, 0.05], 0.004))), mouth = union(...[-0.026, -0.013, 0, 0.013, 0.026].map((x) => at(c(x, -0.062, 0.09), [0, 0, 0], box([0.0028, 0.022, 0.05], 0.002))));
    part('mask', fit(cut(plate, slit, mouth)), 'gold', l.metal, HEAD); part('sight', fit(within(ellipsoid(c(0, 0, 0), [0.08, 0.1, 0.092]), (_x, _y, z) => C[2] + 0.02 - z)), 'glow', '#000000', { ...HEAD, cell: 0.007, emissive: rgb(l.glowEyes ?? '#ffb347') });
  }
  if (gold.length) part('crown', fit(union(...gold)), PLATE, l.metal, { ...HEAD, cell: 0.0037, keep: 0.24 });
  if (gems.length) part('gems', fit(union(...gems)), 'glow', '#120202', { cell: 0.0034, keep: 0.3, bones: ['Head'], roughness: 0.1, emissive: rgb(l.runes ?? l.glowEyes ?? '#c2150f') });
  const jewels: Sdf[] = [];


  // Chest.
  const top0 = Y(0.262), top1 = Y(0.485), shell = (lift: number): Sdf => grow(trunk, lift);
  const neckline: Sdf = woman ? ellipsoid([0, Y(0.54), 0.06], [0.1, 0.135, 0.15]) : ellipsoid([0, Y(0.56), 0.04], [0.086, 0.1, 0.13]);
  const chest = cut(within(shell(0.015), above(top0, -0.4), below(top1, -0.35)), neckline);
  const bands = [0, 1, 2, 3].map((i) => within(shell(0.0135 - i * 0.001), above(Y(0.208 - i * 0.05), -0.3), below(Y(0.25 - i * 0.05), -0.3)));
  const ridge = [0, 1, 2, 3].map((i) => piping(trunk, 0.013 - i * 0.001, (x, y) => y - Y(0.208 - i * 0.05) + Math.abs(x) * 0.3, 0.0034, () => -1));
  let front = 0.2; while (front > 0 && B(0, Y(0.35), front) > 0) front -= 0.002;
  const disc = at([0, Y(0.35), front + 0.013], [84, 0, 0], lathe([0, 0, 0], [[0.05, -0.02], [0.053, 0.004], [0.043, 0.01], [0.041, 0.006], [0.028, 0.008], [0.026, 0.015], [0.004, 0.02]], 14, 0.004));
  const trim = union(piping(trunk, 0.0155, neckline, 0.0046, (_x, y) => Math.max(Y(0.3) - y, y - Y(0.487))), piping(trunk, 0.0155, (x, y) => y - top0 + Math.abs(x) * 0.4, 0.0042, () => -1));
  const scroll: Sdf = (x, y, z) => { const ax = Math.abs(x) - 0.085, py = y - Y(0.375), r = Math.hypot(ax, py), a = Math.atan2(py, ax); return Math.max(Math.hypot(trunk(x, y, z) - 0.0155, Math.sin(a + r * 95) * r * 0.42) - 0.0032, r - 0.042, -z); };
  const baldric: Sdf = (x, y, z) => smax(shell(0.0085)(x, y, z), Math.abs((y - Y(0.3)) * 0.78 - x * 0.62) - 0.022, 0.005), studs: Sdf = (x, y, z) => { const s = (y - Y(0.3)) * 0.62 + x * 0.78, k = Math.round(s / 0.034) * 0.034; return Math.hypot(trunk(x, y, z) - 0.009, (y - Y(0.3)) * 0.78 - x * 0.62, s - k) - 0.0048; };
  const jewel = (y: number, lift: number, r: number) => { let z = 0.24; while (z > 0 && B(0, y, z) > 0) z -= 0.002; jewels.push(sphere([0, y, z + lift], r)); };
  if (l.armor === 'plate' || l.armor === 'light') {
    const plates: Sdf[] = [chest, trim, disc]; if (!woman) plates.push(scroll); if (l.armor === 'plate') plates.push(...bands, ...ridge);
    part('chest', rough(union(...plates)), PLATE, l.metal, { cell: 0.005, keep: 0.2, ...worn(TORSO) }); under.push(chest); if (l.armor === 'plate') under.push(...bands); jewel(Y(0.35), 0.034, 0.0135);
  }
  if (l.armor === 'light' || l.armor === 'bare') { part('straps', union(baldric, within(shell(0.009), above(Y(0.205), -0.3), below(Y(0.236), -0.3))), 'leather', '#4a2a18', worn(TORSO)); part('studs', within(studs, above(Y(0.1)), below(Y(0.5))), 'gold', l.metal, { cell: 0.0042, keep: 0.2, ...worn(TORSO) }); }
  if (l.armor === 'lamellar') {
    // Rows of small laced plates.
    const lace: Sdf = (x, y, z) => { const an = Math.atan2(x, z) * 15, row = (y - Y(0.02)) / 0.036, f = row - Math.floor(row), q = an + (Math.floor(row) % 2) * 0.5, e = Math.abs(q - Math.floor(q) - 0.5); return smax(smax(shell(0.0165 - 0.0065 * f - 0.007 * smoothstep(0.38, 0.5, e))(x, y, z), Y(0.07) - y, 0.004), y - Y(0.44) - (Math.abs(x) < 0.1 ? 0 : -0.03), 0.004); };
    const scales = cut(lace, neckline); part('chest', scales, PLATE, l.metal, { cell: 0.0046, keep: 0.24, ...worn(TORSO) }); under.push(within(shell(0.0085), above(Y(0.08)), below(Y(0.42))));
    part('cords', union(piping(trunk, 0.0165, neckline, 0.006, (_x, y) => Math.max(Y(0.3) - y, y - Y(0.49))), ...[0.115, 0.223, 0.331].map((f) => piping(trunk, 0.0155, (_x, y) => y - Y(f), 0.0034, () => -1)), mirror(within(shell(0.013), (x, y) => Math.max(Math.abs(Math.abs(x) - 0.105 + (y - Y(0.45)) * 0.35) - 0.017, Y(0.4) - y)))), 'cloth', l.cloth, { cell: 0.0046, keep: 0.18, ...worn(TORSO) });
  }
  if (l.armor === 'bodice') {
    const top2 = cut(within(shell(0.0085), above(Y(0.222), 0.0), below(Y(0.43), -0.42)), ellipsoid([0, Y(0.5), 0.12], [0.075, 0.125, 0.1]));
    part('bodice', (x, y, z) => { const d = top2(x, y, z); return d > 0.02 ? d : d - 0.0012 * Math.sin(y * 260 + x * 60); }, 'cloth', l.cloth, { cell: 0.005, keep: 0.2, ...worn(TORSO) }); under.push(top2);
    const edge = ellipsoid([0, Y(0.5), 0.12], [0.075, 0.125, 0.1]);
    part('chest', union(piping(trunk, 0.0095, (_x, y) => y - Y(0.224), 0.0058, () => -1), piping(trunk, 0.0095, (_x, y) => y - Y(0.206), 0.003, () => -1), piping(trunk, 0.0095, edge, 0.0036, (x, y) => Math.max(Y(0.3) - y, y - Y(0.43) + Math.abs(x) * 0.42)), piping(trunk, 0.0095, (x, y) => y - Y(0.43) + Math.abs(x) * 0.42, 0.0036, (x) => 0.06 - Math.abs(x)), cone([0, Y(0.3), front + 0.012], [0, Y(0.26), front + 0.012], 0.0085, 0.004)), 'gold', l.metal, { cell: 0.0043, keep: 0.24, ...worn(TORSO) }); jewel(Y(0.3), 0.02, 0.008);
  }
  if (l.armor === 'robe') {
    // One end over the left shoulder, crossing to the right hip, in heavy diagonal folds.
    const wrap: Sdf = (x, y, z) => { const s = (y - Y(0.3)) * 0.8 - x * 0.6, fold = 0.0042 * Math.sin(s * 150 + noise(x * 12, y * 9, z * 12) * 5) + 0.003 * noise(x * 30, y * 20, z * 30); return smax(smax(grow(B, 0.0145 + fold)(x, y, z), s - 0.052 - 0.16 * smoothstep(0.02, 0.16, x), 0.012), Math.max(-x - 0.21 + (Y(0.3) - y) * 0.2, armSide(x, y) - (x > 0 ? 0.115 : 0), y - Y(0.56), Y(-0.02) - y), 0.01); };
    part('robe', wrap, 'cloth', l.cloth, { cell: 0.0054, keep: 0.2, ...worn(['Hips', 'Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'LeftArm']) }); under.push(wrap);
    part('hemline', (x, y, z) => { const s = (y - Y(0.3)) * 0.8 - x * 0.6 - 0.05 - 0.16 * smoothstep(0.02, 0.16, x); return Math.max(Math.hypot(B(x, y, z) - 0.017, s) - 0.0058, armSide(x, y) - (x > 0 ? 0.03 : 0), y - Y(0.55), Y(0.0) - y); }, 'cloth', l.cloth2, { cell: 0.0046, keep: 0.2, ...worn(['Hips', 'Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'LeftArm']) });
  }

  // Necklaces lie on the chest rather than cutting through it.
  const over = l.armor === 'plate' || l.armor === 'light' ? 0.021 : l.armor === 'robe' || l.armor === 'lamellar' ? 0.022 : 0.006;
  const drape = (drop: number, r: number, beads: number): Sdf => (x, y, z) => { const rx = 0.074 + drop * 0.5, ry = 0.03 + drop, d = Math.hypot(x / rx, (y - Y(0.525)) / ry), a = Math.atan2(x, Y(0.525) - y); const front = z < -0.03 || y > Y(0.53) ? 1 : (d - 1) * Math.min(rx, ry), nape = z > 0.03 || Math.abs(x) > rx + 0.012 ? 1 : (y - Y(0.525) - 0.35 * Math.max(0, -z - 0.03)) * 0.9; return y > Y(0.6) ? 1 : Math.hypot(B(x, y, z) - over, Math.min(Math.abs(front), Math.abs(nape))) - r * (0.75 + 0.25 * Math.cos(a * beads)); };
  if (l.beads) part('beads', (x, y, z) => { const line = Math.hypot(x / 0.115, (y - Y(0.53)) / 0.2), a = Math.atan2(x, Y(0.53) - y) * 15, d = Math.hypot(B(x, y, z) - over - 0.004, (line - 1) * 0.13, (a - Math.round(a)) * 0.0135); return z < -0.03 || y > Y(0.535) ? 1 : d - 0.0112; }, 'bone', l.beads, { cell: 0.0044, keep: 0.24, ...worn(['Spine2', 'Neck', 'Spine1']) });
  else if (l.armor !== 'lamellar' && l.necklace !== false) part('necklace', union(drape(0.035, 0.0076, 44), drape(0.085, 0.006, 60), ...(woman ? [] : [drape(0.13, 0.0068, 40)])), 'gold', l.metal, { cell: 0.0043, keep: 0.22, ...worn(['Spine2', 'Neck', 'Spine1']) });

  // Shoulders in three overlapping, upturned lames.
  if (l.armor === 'plate' || l.armor === 'light') {
    const s0 = (woman ? 0.72 : 0.84) * (0.4 + 0.6 * bulk), lame = (t: number, s: number, tilt: number): Sdf => mirror(at(add(mix(A, F, t), [0.012, 0.018, 0]), [0, 0, tilt], within(cut(ellipsoid([0, 0, 0], [0.104 * s, 0.062 * s, 0.108 * s]), ellipsoid([0, -0.014, 0], [0.096 * s, 0.056 * s, 0.1 * s])), above(-0.018))));
    const bead = (t: number, s: number, tilt: number): Sdf => mirror(at(add(mix(A, F, t), [0.012, 0.018, 0]), [0, 0, tilt], torus([0, -0.016, 0], 0.1 * s, 0.104 * s, 0.0042)));
    const flare = mirror(curve([add(A, [0.055, 0.045, 0.0]), add(A, [0.1, 0.064, 0]), add(A, [0.128, 0.1, 0])], 0.017, 0.003));
    part('shoulders', rough(union(lame(0.02, 1.12 * s0, -14), lame(0.2, 1.02 * s0, -32), lame(0.36, 0.9 * s0, -44), bead(0.02, 1.12 * s0, -14), bead(0.2, 1.02 * s0, -32), bead(0.36, 0.9 * s0, -44), ...(l.armor === 'plate' ? [flare] : []))), PLATE, l.metal, { cell: 0.005, keep: 0.2, bones: ['LeftArm', 'RightArm', 'LeftShoulder', 'RightShoulder'] });
  }
  if (l.armor === 'lamellar') {
    // Hanging shoulder boards.
    const board: Sdf = mirror(at(add(mix(A, F, 0.24), [0.062, 0.03, 0]), [0, 0, 26], (x, y, z) => { const row = (y + 0.1) / 0.034, f = row - Math.floor(row); return box([0.0065 + 0.003 * (1 - f), 0.095, 0.082], 0.005)(x + z * z * 4.5, y, z); }));
    part('shoulders', board, PLATE, l.metal, { cell: 0.005, keep: 0.2, bones: ['LeftArm', 'RightArm', 'LeftShoulder', 'RightShoulder'] });
  }
  // Arm guards, armlets, anklets and greaves.
  const style0 = l.legs ?? 'dhoti', ARMS: Bone[] = ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'], ring = (s: Sdf, a: V3, b: V3, t: number, w: number, lift: number) => within(grow(s, lift), along(a, b, t - w, t + w));
  const armlet = union(ring(limb, A, F, 0.6, 0.045, 0.006), ring(limb, A, F, 0.56, 0.012, 0.0095), ring(limb, A, F, 0.64, 0.012, 0.0095)), anklet = union(ring(trunk, K, N, 0.87, 0.025, 0.008), ring(trunk, K, N, 0.92, 0.018, 0.012));
  if (l.wraps) {
    // Rope and cloth bound over the forearms and fists.
    const bound: Sdf = (x, y, z) => { const t = (Math.abs(x) - F[0]) * 0.615 - (y - F[1]) * 0.788, d = grow(limb, 0.0052)(x, y, z); return d > 0.02 ? d : d - 0.0022 * Math.abs(Math.sin(t * 190 + Math.atan2(z, Math.abs(x) - F[0]) * 0.9)); };
    part('wraps', within(bound, along(F, H, 0.28, 1.3)), 'cloth', l.wraps, { cell: 0.0044, keep: 0.24, ...worn(['LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand']) });
    part('guards', union(armlet, ...(l.legs === 'shorts' ? [] : [anklet])), 'gold', l.metal, { cell: 0.0046, keep: 0.2, ...worn(ARMS) });
    if (l.legs === 'shorts') part('ankles', within((x, y, z) => grow(trunk, 0.0052)(x, y, z) - 0.002 * Math.abs(Math.sin(y * 230 + Math.atan2(x, z))), along(K, N, 0.72, 1.04)), 'cloth', l.wraps, { cell: 0.0048, keep: 0.2, ...worn(['LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot']) });
  } else {
    const limbs: Sdf[] = [within(grow(limb, 0.0095), along(F, H, 0.3, 0.92)), ring(limb, F, H, 0.31, 0.022, 0.0145), ring(limb, F, H, 0.9, 0.022, 0.0145), ring(limb, F, H, 0.6, 0.012, 0.013), armlet, anklet];
    // Greaves start just inside the hem: metal over a covered knee would push through the cloth when it bends.
    const top = l.legs === 'shorts' ? 0.16 : l.legs === 'wide' ? 0.72 : 0.27, bare = l.legs === 'shorts' ? [mirror(ellipsoid(add(K, [0, 0.012, 0.04]), [0.052, 0.066, 0.036]))] : [];
    if (l.armor === 'plate' || l.armor === 'lamellar') limbs.push(within(grow(trunk, 0.0105), along(K, N, top, 0.84)), ring(trunk, K, N, 0.83, 0.015, 0.0145), ...bare, mirror(cone(add(mix(K, N, Math.min(top + 0.04, 0.74)), [0, 0, 0.056]), add(mix(K, N, 0.78), [0, 0, 0.05]), 0.006, 0.004)));
    part('guards', rough(union(...limbs)), PLATE, l.metal, { cell: 0.0049, keep: 0.2, ...worn(ARMS) });
  }
  if (l.claws) part('claws', mirror(union(...[-0.028, -0.009, 0.01, 0.029].map((z) => { const b = add(mix(H, j.LeftFist, 0.98), [0.004, -0.022, z]); return curve([b, add(b, [-0.012, -0.022, 0.004]), add(b, [-0.034, -0.03, 0.006])], 0.0075, 0.001); }))), 'bone', '#1d1714', { cell: 0.004, keep: 0.3, bones: ['LeftHand', 'RightHand'] });

  // Lines of power: cut along the edges of the armour and round the limbs, lit from inside.
  if (l.runes) {
    const cover = l.armor === 'plate' || l.armor === 'light' ? 0.0165 : l.armor === 'robe' ? 0.021 : l.armor === 'lamellar' ? 0.0185 : 0.0105, lines: Sdf[] = [];
    const spiral: Sdf = (x, y, z) => { const ax = Math.abs(x) - 0.083, py = y - Y(0.37), r = Math.hypot(ax, py), a = Math.atan2(py, ax); return Math.max(Math.hypot(trunk(x, y, z) - cover, Math.sin(a + r * 88) * r * 0.42) - 0.0034, r - 0.046, -z); };
    const spine: Sdf = (x, y, z) => Math.max(Math.hypot(trunk(x, y, z) - cover, Math.abs(x) - 0.012 - 0.012 * Math.abs(Math.sin((y - Y(0)) * 42))) - 0.0032, z, Y(0.12) - y, y - Y(0.46));
    const chevron: Sdf = (x, y, z) => { const s = (y - Y(0.12) - Math.abs(x) * 0.55) / 0.052, d = Math.abs(s - Math.round(s)) * 0.052; return Math.max(Math.hypot(trunk(x, y, z) - cover + 0.003, d) - 0.0029, -z, Math.abs(x) - 0.075, Y(0.11) - y, y - Y(0.29)); };
    if (l.armor !== 'robe') lines.push(spiral, chevron); lines.push(spine);
    const winding = (a: V3, b: V3, t0: number, t1: number, f: Sdf, lift: number, turns: number): Sdf => { const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); return (x, y, z) => { const px = Math.abs(x) - a[0], py = y - a[1], pz = z - a[2], t = (px * d[0] + py * d[1] + pz * d[2]) / (L * L), an = Math.atan2(pz, px * (d[1] / L) - py * (d[0] / L)) / (Math.PI * 2), s = t * turns + an, k = Math.abs(s - Math.round(s)) / turns * L; return Math.max(Math.hypot(f(x, y, z) - lift, k) - 0.0031, (t0 - t) * L, (t - t1) * L); }; };
    lines.push(winding(F, H, 0.34, 0.88, limb, l.wraps ? 0.0085 : 0.0115, 2.6), winding(A, F, 0.42, 0.92, limb, 0.0035, 2));
    if (style0 !== 'wide') lines.push(winding(K, N, 0.4, 0.84, trunk, l.armor === 'plate' ? 0.0125 : 0.004, 2.4));
    part('runes', union(...lines), 'glow', '#050505', { cell: 0.0036, keep: 0.42, ...worn(['Hips', 'Spine', 'Spine1', 'Spine2', ...ARMS]), roughness: 0.4, emissive: rgb(l.runes) });
  }
  // Legs.
  const style = l.legs ?? 'dhoti', LEGS: Bone[] = ['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'];
  const fold: Sdf = (x, y, z) => 0.0055 * Math.sin(Math.atan2(z, Math.abs(x) - 0.1) * 11 + y * 9) + 0.007 * noise(x * 16, y * 7, z * 16) + 0.003 * Math.sin(y * 48 + noise(x * 9, y * 5, z * 9) * 7);
  const hipsWide = build.waist, wide = style === 'wide' ? 1.22 : 1, hemAt = style === 'shorts' ? mix(U, K, 0.78)[1] : style === 'wide' ? mix(K, N, 0.8)[1] : mix(K, N, 0.31)[1];
  const lower: Sdf = (x, y, z) => Math.max(trunk(x, y, z), y - Y(0.09));
  const full = blend(0.05, grow(lower, 0.013), ellipsoid([0, h - 0.03, -0.004], [0.158 * hipsWide, 0.115, 0.13 * bulk]), mirror(cone(add(U, [0.004, -0.02, 0]), add(K, [0, 0.02, 0]), 0.1 * bulk * wide, 0.08 * bulk * wide)), ...(style === 'shorts' ? [] : [mirror(cone(add(K, [0, 0.02, 0]), mix(K, N, style === 'wide' ? 0.78 : 0.36), 0.08 * bulk * wide, style === 'wide' ? 0.09 : 0.056))]));
  // Each leg has its own cloth; without the gap wide trousers would web together when the legs part.
  const cloth: Sdf = (x, y, z) => smax(smax(full(x, y, z) - fold(x, y, z), Math.max(hemAt - y, y - Y(0.058)), 0.01), 0.011 * smoothstep(U[1] - 0.09, U[1] - 0.16, y) - Math.abs(x) - 0.002, 0.012);
  under.push((x, y, z) => Math.max(full(x, y, z) - 0.02, hemAt + 0.03 - y, y - Y(0.035)));
  part('dhoti', cloth, 'cloth', l.cloth2, { cell: 0.0064, keep: 0.13, bones: LEGS, tint: (_x, y) => (y < hemAt + 0.035 ? HEM : [1, 1, 1]) });
  // The sash hangs in pleats at the front and sides.
  const panel = (sx: number, z: number, deg: number, w: number, len: number): Sdf => {
    const f = box([w, len / 2, 0.0068], 0.006);
    return at([sx, Y(0.045) - len / 2, z], [z > 0 ? -7 : 8, deg, 0], (x, y, zz) => { const t = 1 - (y + len / 2) / len; return f(x / (1 + t * 0.3), y + (l.ragged ? 0.05 * noise(x * 60, 1, 2) : 0.016 * Math.abs(Math.sin(x * 40))), zz - 0.009 * Math.sin(x * 85) * (0.3 + 0.7 * t)); });
  };
  const fz = 0.15 * bulk, short = style === 'shorts' ? 0.6 : 1;
  if (l.armor === 'lamellar') {
    // A skirt of hanging plates over the thighs.
    const tasset = (deg: number): Sdf => { const a = (deg * Math.PI) / 180; return at([Math.sin(a) * 0.172 * hipsWide, Y(0.03) - 0.13, Math.cos(a) * 0.15 * bulk], [Math.cos(a) * -9, deg, Math.sin(a) * 12], (x, y, z) => { const row = (y + 0.14) / 0.04, f0 = row - Math.floor(row); return box([0.056, 0.132, 0.005 + 0.0035 * (1 - f0)], 0.004)(x / (1 - (y - 0.1) * 0.5), y, z); }); };
    part('tassets', union(...[28, 76, 128, 180, 232, 284, 332].map(tasset)), PLATE, l.metal, { cell: 0.0052, keep: 0.2, bones: ['Hips', 'LeftUpLeg', 'RightUpLeg'] });
  }
  part('sash', union(panel(0, fz, 0, 0.058, 0.56 * short), panel(0, -fz, 0, 0.1, 0.5 * short), ...(style === 'dhoti' && l.armor !== 'lamellar' ? [mirror(panel(0.182 * hipsWide, 0.0, 84, 0.075, 0.4))] : [])), 'cloth', l.cloth, { cell: 0.0056, keep: 0.18, bones: ['Hips', 'LeftUpLeg', 'RightUpLeg'], tint: (_x, y, z) => (y < Y(0.045) - (Math.abs(z) > 0.1 ? (z > 0 ? 0.52 : 0.46) * short : 0.365) ? SASH : [1, 1, 1]) });
  const waistAt = (y: number, lift: number, r: number): Sdf => (x, yy, z) => Math.hypot(Math.min(full(x, yy, z) - 0.004, trunk(x, yy, z) - 0.012) - lift, yy - y) - r;
  const buckle = at([0, Y(0.045), fz + 0.006], [84, 0, 0], lathe([0, 0, 0], [[0.05, -0.014], [0.052, 0.008], [0.038, 0.014], [0.034, 0.01], [0.012, 0.024], [0.002, 0.026]], 10, 0.004));
  if (l.armor === 'robe' || style === 'shorts') { const knot: Sdf = union(ellipsoid([0.02, Y(0.05), fz + 0.01], [0.034, 0.024, 0.02]), waistAt(Y(0.05), 0.002, 0.022)); part('belt', (x, y, z) => knot(x, y, z) + 0.0016 * Math.sin(y * 330 + x * 40), 'cloth', l.cloth, { cell: 0.0052, keep: 0.2, bones: ['Hips'] }); }
  else part('belt', union(waistAt(Y(0.045), 0.002, 0.0165), waistAt(Y(0.079), -0.002, 0.0072), waistAt(Y(0.013), 0.004, 0.0058), buckle), 'gold', l.metal, { cell: 0.0048, keep: 0.2, bones: ['Hips'] });
  skinPart.under = union(...under);
  // Sandals and their straps.
  if (style !== 'shorts') part('sandals', union(within(grow(trunk, 0.006), below(0.017)), within(grow(trunk, 0.0055), along(N, j.LeftToeBase, 0.5, 0.72)), within(grow(trunk, 0.0055), along(K, N, 0.97, 1.02))), 'leather', '#3a2114', { cell: 0.0052, keep: 0.18, ...worn(['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftLeg', 'RightLeg']) });
  if (jewels.length) part('jewels', union(...jewels), 'glow', '#120202', { cell: 0.0034, keep: 0.3, ...worn(['Spine2', 'Spine1']), roughness: 0.1, emissive: rgb(l.runes ?? l.glowEyes ?? '#c2150f') });
  return { id: l.id, proportions: PROPORTIONS, build, skin: B, parts, style: { walkSpeed: 0, runSpeed: 0, walkPeriod: 1, runPeriod: 1, stance: [0, 0, 0], guard: [[0, 0, 0], [0, 0, 0]], bounce: 0, breathe: 0, idlePeriod: 1, lean: 0, armSwing: 0, heavy: 1 } };
}

const ABS = { 'stomach/stomach-tone-incr': 1, 'torso/torso-muscle-pectoral-incr': 0.7, 'torso/torso-vshape-incr': 0.6, 'torso/torso-muscle-dorsi-incr': 0.5 };

export const LOOKS: Look[] = [
  { id: 'agni', figure: { sex: 'female', muscle: 0.85, weight: -0.25, bulk: 1.02, face: { caucasian: 0.6, african: 0.25, asian: 0.15 }, shapes: { 'stomach/stomach-tone-incr': 1, 'cheek/cheek-bones-incr': 0.6, 'eyebrows/eyebrows-angle-down': 0.7, 'chin/chin-width-incr': 0.2, 'nose/nose-hump-incr': 0.2 } }, tone: '#a5673f', cloth: '#7c1410', cloth2: '#232024', metal: '#64140f', metalRough: 0.34, plate: 'metal', crown: 'band', hair: 'topknot', hairColor: '#2a0c07', armor: 'light', wraps: '#2b2627', runes: '#ff6a1c', necklace: false, hem: [4.6, 0.7, 0.3], sashHem: [2.4, 1.6, 0.7], iris: [0.42, 0.13, 0.02], paint: { kohl: 1, warpaint: [0.36, 0.03, 0.01], lips: [0.34, 0.05, 0.04], scars: 0.4 }, texture: 2048 },
  { id: 'varuna', figure: { sex: 'male', muscle: 0.72, weight: -0.25, bulk: 1, age: 0.42, face: { caucasian: 0.65, asian: 0.35 }, shapes: { ...ABS, 'cheek/cheek-bones-incr': 0.5, 'nose/nose-scale-vert-incr': 0.4, 'chin/chin-triangle': 0.3 } }, tone: '#9c6b49', cloth: '#0e3f86', cloth2: '#0c2348', metal: '#c3cedb', metalRough: 0.24, plate: 'metal', crown: 'diadem', hair: 'long', hairColor: '#d5e0ea', hairLength: 0.36, beard: 'moustache', armor: 'robe', legs: 'wide', runes: '#19c8ff', necklace: false, hem: [2.4, 2.4, 1.7], sashHem: [2.6, 2.6, 1.8], iris: [0.03, 0.2, 0.36], paint: { tilak: 'line', kohl: 0.4, brows: [0.42, 0.47, 0.54] }, texture: 2048 },
  { id: 'prithvi', figure: { sex: 'male', muscle: 1, weight: 0.5, bulk: 1.24, face: { african: 0.6, asian: 0.3, caucasian: 0.1 }, shapes: { ...ABS, 'stomach/stomach-tone-incr': 0.5, 'neck/neck-scale-horiz-incr': 1, 'chin/chin-width-incr': 1, 'nose/nose-scale-horiz-incr': 0.6, 'cheek/cheek-bones-incr': 0.5 } }, tone: '#6b4128', cloth: '#2c4a33', cloth2: '#4a3f31', metal: '#6f7168', plate: 'stone', crown: 'none', beard: 'full', hairColor: '#17110d', armor: 'plate', runes: '#3dff86', necklace: false, beads: '#4d5a4c', hem: [0.7, 1.3, 0.8], sashHem: [1.9, 2.1, 1.3], iris: [0.05, 0.16, 0.06], paint: { shavedScalp: [0.05, 0.035, 0.028], tattoo: 'bands', scars: 0.6 }, texture: 2048 },
  { id: 'vayu', figure: { sex: 'female', muscle: 0.5, weight: -0.5, bulk: 0.96, face: { asian: 0.6, african: 0.25, caucasian: 0.15 }, shapes: { 'stomach/stomach-tone-incr': 0.9, 'eyes/eye-scale-incr': 0.25, 'chin/chin-triangle': 0.4, 'cheek/cheek-bones-incr': 0.4 } }, tone: '#8d5a3a', cloth: '#e9efe9', cloth2: '#1f8f86', metal: '#d8cfa6', metalRough: 0.3, crown: 'diadem', hair: 'braid', hairColor: '#e8eef0', hairLength: 0.36, armor: 'bodice', legs: 'wide', runes: '#6ff5dc', necklace: false, hem: [4, 1.6, 1.6], sashHem: [0.25, 0.75, 0.7], iris: [0.05, 0.27, 0.24], paint: { kohl: 0.8, tilak: 'dot', lips: [0.3, 0.07, 0.06], brows: [0.42, 0.44, 0.44] }, texture: 2048 },
  { id: 'vidyut', figure: { sex: 'male', muscle: 0.8, weight: -0.45, bulk: 0.99, face: { asian: 0.55, caucasian: 0.45 }, shapes: { ...ABS, 'cheek/cheek-bones-incr': 0.8, 'chin/chin-triangle': 0.5, 'eyebrows/eyebrows-angle-down': 0.6 } }, tone: '#b98a68', cloth: '#4a1f86', cloth2: '#15131c', metal: '#1d1a26', metalRough: 0.28, plate: 'metal', crown: 'none', hair: 'topknot', hairColor: '#0d0a14', armor: 'lamellar', runes: '#b26bff', hem: [2.6, 1.2, 4.6], sashHem: [1.9, 1.7, 1.9], iris: [0.3, 0.08, 0.55], paint: { kohl: 0.6, stubble: 0.25, warpaint: [0.13, 0.03, 0.3] }, texture: 2048 },
];
