import { BufferAttribute, BufferGeometry, CatmullRomCurve3, ExtrudeGeometry, Group, IcosahedronGeometry, LatheGeometry, Line, LineBasicMaterial, Mesh, type MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { plain, surface, type SurfaceState } from '../characters/surface';
import { WEAPONS } from '../data/weapons';
import type { WeaponId } from '../data/types';

/**
 * Weapons are built along +Y with the grip at the origin, then turned so the shaft follows the hand's own axis (+Z).
 * To replace one with an authored model, register a GLB in `data/assets.ts`; it must follow the same convention.
 */
export interface WeaponModel { root: Group; glow: MeshStandardMaterial; /** Moves the bowstring's middle to a point in the weapon's own space. */ draw?: (nock: Vector3 | null) => void }

const at = (g: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) => {
  const c = g.clone(); if (typeof s === 'number') c.scale(s, s, s); else c.scale(...s);
  return c.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
};
const join = (parts: BufferGeometry[]) => {
  const g = mergeGeometries(parts.map((p) => { const n = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; }));
  if (!g) throw new Error('Weapon parts could not be merged'); return g;
};
const lathe = (pts: [number, number][], seg = 24) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);
/** Vertical ribs pressed into a turned form. */
const fluted = (g: BufferGeometry, n: number, depth: number) => {
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 - depth * (0.5 + 0.5 * Math.cos(Math.atan2(z, x) * n)); p.setXYZ(i, x * k, p.getY(i), z * k); }
  g.computeVertexNormals(); return g;
};
/** A flat, bevelled shape: blades, wings and leaves. */
const plate = (outline: [number, number][], thick: number, bevel: number) => {
  const s = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
  const g = new ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: bevel * 0.45, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 12 }); g.translate(0, 0, -thick / 2); return g;
};
const mirrored = (pts: [number, number][]): [number, number][] => [...pts, ...pts.slice().reverse().filter(([x]) => Math.abs(x) > 1e-6).map(([x, y]) => [-x, y] as [number, number])];
const wrap = (r: number, from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => at(new TorusGeometry(r, 0.0032, 5, 14), 0, from + ((to - from) * i) / (n - 1), 0, Math.PI / 2 + 0.16));

function sword() {
  const blade = plate(mirrored([[0.033, 0.13], [0.04, 0.17], [0.034, 0.3], [0.036, 0.62], [0.042, 0.84], [0.034, 0.98], [0, 1.1]]), 0.004, 0.012);
  const wing = (s: number) => [0, 1, 2, 3].map((i) => at(plate([[0, 0], [0.05, 0.012], [0.12 - i * 0.014, 0.05 - i * 0.004], [0.09 - i * 0.012, 0.018], [0, -0.012]], 0.012 - i * 0.002, 0.004), s * (0.022 + i * 0.004), 0.1 - i * 0.017, 0, 0, s < 0 ? Math.PI : 0, s * (0.22 - i * 0.2)));
  const gold = [plate(mirrored([[0.012, 0.13], [0.0125, 0.6], [0, 0.74]]), 0.009, 0.0035), ...wing(1), ...wing(-1), fluted(lathe([[0, 0.07], [0.03, 0.074], [0.036, 0.095], [0.028, 0.12], [0.034, 0.14], [0, 0.16]]), 8, 0.12), fluted(lathe([[0, -0.21], [0.012, -0.2], [0.02, -0.185], [0.034, -0.16], [0.034, -0.14], [0.02, -0.118], [0.022, -0.106], [0, -0.1]]), 10, 0.16)];
  return { gold, steel: [blade], dark: [lathe([[0.0165, -0.11], [0.0205, -0.02], [0.018, 0.075]], 16), ...wrap(0.0195, -0.1, 0.07, 16)], glow: [at(new SphereGeometry(0.0135, 12, 8), 0, 0.108, 0.034, 0, 0, 0, [1, 1.35, 0.6]), at(new SphereGeometry(0.0135, 12, 8), 0, 0.108, -0.034, 0, 0, 0, [1, 1.35, 0.6]), at(new SphereGeometry(0.01, 10, 8), 0, -0.15, 0.032), ...[0.25, 0.35, 0.45, 0.55].map((y) => at(plate(mirrored([[0.0045, 0], [0, 0.03], [0, -0.03]]), 0.017, 0.001), 0, y, 0))] };
}
function gadha() {
  const y = 0.86, head = fluted(lathe([[0, -0.19], [0.05, -0.185], [0.1, -0.165], [0.16, -0.115], [0.19, -0.05], [0.196, 0.0], [0.188, 0.055], [0.156, 0.115], [0.11, 0.152], [0.06, 0.17], [0, 0.175]], 64), 12, 0.075);
  const bandsAt = [-0.115, 0, 0.115], gold = [at(head, 0, y, 0), ...bandsAt.map((b) => at(new TorusGeometry(Math.sqrt(Math.max(0, 1 - (b / 0.19) ** 2)) * 0.196, 0.0085, 6, 48), 0, y + b, 0, Math.PI / 2)),
    at(lathe([[0.075, 0], [0.085, 0.012], [0.06, 0.03], [0.064, 0.042], [0.036, 0.07], [0.04, 0.08], [0.012, 0.115], [0.018, 0.13], [0, 0.17]]), 0, y + 0.158, 0),
    // Lotus collar beneath the head.
    ...Array.from({ length: 12 }, (_, i) => plate(mirrored([[0.012, 0], [0.024, 0.03], [0.016, 0.06], [0, 0.082]]), 0.004, 0.004).rotateX(0.75).translate(0, 0, 0.034).rotateY((i / 12) * Math.PI * 2).translate(0, y - 0.24, 0)),
    lathe([[0.034, 0.52], [0.042, 0.54], [0.034, 0.56], [0.03, 0.6], [0.046, 0.63], [0.05, 0.65], [0.034, 0.67]]), lathe([[0.024, 0.12], [0.033, 0.13], [0.036, 0.15], [0.027, 0.165], [0.026, 0.52]]),
    fluted(lathe([[0, -0.42], [0.008, -0.4], [0.02, -0.385], [0.044, -0.35], [0.046, -0.32], [0.026, -0.29], [0.034, -0.275], [0.024, -0.26]]), 10, 0.14), ...[0.22, 0.32, 0.42].map((h) => at(new TorusGeometry(0.029, 0.006, 6, 20), 0, h, 0, Math.PI / 2))];
  const studs = Array.from({ length: 6 }, (_, i) => at(new SphereGeometry(0.017, 10, 8), Math.sin((i / 6) * Math.PI * 2) * 0.186, y, Math.cos((i / 6) * Math.PI * 2) * 0.186));
  return { gold, steel: [], dark: [lathe([[0.023, -0.27], [0.026, -0.1], [0.023, 0.13]], 16), ...wrap(0.0255, -0.25, 0.11, 26)], glow: [...studs, at(new SphereGeometry(0.014, 10, 8), 0, -0.335, 0.043)] };
}
const BOW_TIP = new Vector3(0, 0.79, -0.13);
function bow() {
  const limb = (s: number) => { const c = new CatmullRomCurve3([[0, 0.06, 0.012], [0, 0.2, 0.05], [0, 0.38, 0.055], [0, 0.55, 0.0], [0, 0.69, -0.085], [0, 0.79, -0.13], [0, 0.85, -0.115], [0, 0.865, -0.07], [0, 0.835, -0.055]].map(([x, y, z]) => new Vector3(x, y * s, z))); const g = new TubeGeometry(c, 60, 0.02, 10), p = g.attributes.position, q = new Vector3();
    // Limbs taper towards the tips and are broader than they are deep.
    for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 11) / 60; c.getPointAt(Math.min(1, u), q); const k = 1.15 - u * 0.72; p.setXYZ(i, q.x + (p.getX(i) - q.x) * k * 1.25, q.y + (p.getY(i) - q.y) * k, q.z + (p.getZ(i) - q.z) * k); }
    g.computeVertexNormals(); return g; };
  const fin = (s: number, y: number, z: number, r: number) => at(plate([[0, 0], [0.05, 0.02], [0.075, 0.075], [0.03, 0.05], [-0.02, 0.055]], 0.012, 0.004), 0, y * s, z, 0, -Math.PI / 2, 0, [r, r * s, 1]);
  const gold = [limb(1), limb(-1), ...[1, -1].flatMap((s) => [fin(s, 0.14, 0.05, 1), fin(s, 0.32, 0.068, 0.9), fin(s, 0.46, 0.05, 0.7), at(new TorusGeometry(0.024, 0.007, 6, 16), 0, 0.085 * s, 0.02, Math.PI / 2), at(new TorusGeometry(0.02, 0.006, 6, 16), 0, 0.55 * s, 0, Math.PI / 2 - 0.5 * s)])];
  return { gold, steel: [], dark: [lathe([[0.018, -0.09], [0.0225, 0], [0.018, 0.09]], 14).translate(0, 0, 0.004), ...wrap(0.0215, -0.075, 0.075, 12)], glow: [0.14, -0.14, 0.42, -0.42].map((y) => at(new SphereGeometry(0.0125, 10, 8), 0, y, Math.abs(y) < 0.2 ? 0.052 : 0.062, 0, 0, 0, [1.9, 1.3, 1])) };
}
function spear() {
  const blade = plate(mirrored([[0.02, 1.26], [0.062, 1.33], [0.066, 1.38], [0.04, 1.47], [0.026, 1.56], [0, 1.68]]), 0.006, 0.013);
  const barb = (s: number) => at(plate([[0, 0], [0.06, 0.03], [0.085, 0.09], [0.05, 0.062], [0, 0.05]], 0.012, 0.004), s * 0.016, 1.2, 0, 0, s < 0 ? Math.PI : 0, 0);
  const gold = [plate(mirrored([[0.013, 1.27], [0.022, 1.36], [0, 1.52]]), 0.014, 0.004), barb(1), barb(-1), fluted(lathe([[0.017, 1.06], [0.028, 1.09], [0.021, 1.12], [0.036, 1.16], [0.042, 1.2], [0.024, 1.25], [0.016, 1.29]]), 8, 0.12), fluted(lathe([[0, -0.98], [0.006, -0.96], [0.016, -0.92], [0.034, -0.87], [0.034, -0.84], [0.018, -0.8], [0.024, -0.785], [0.017, -0.77]]), 8, 0.14),
    ...[-0.55, -0.3, 0.2, 0.62, 0.95].flatMap((y) => [at(new TorusGeometry(0.021, 0.0065, 6, 18), 0, y, 0, Math.PI / 2), at(new TorusGeometry(0.0195, 0.004, 6, 18), 0, y + 0.022, 0, Math.PI / 2), at(new TorusGeometry(0.0195, 0.004, 6, 18), 0, y - 0.022, 0, Math.PI / 2)])];
  return { gold, steel: [blade], dark: [lathe([[0.0165, -0.78], [0.0185, 0], [0.0165, 1.08]], 14), ...wrap(0.0185, -0.16, 0.12, 20)], glow: [at(new SphereGeometry(0.016, 12, 8), 0, 1.2, 0.036, 0, 0, 0, [1, 1.35, 0.7]), at(new SphereGeometry(0.016, 12, 8), 0, 1.2, -0.036, 0, 0, 0, [1, 1.35, 0.7]), at(new IcosahedronGeometry(0.012, 1), 0, -0.855, 0.033)] };
}
const BUILD = { sword, gadha, bow, spear };
/** Geometry is built once per weapon and shared by everyone who carries it. */
const cache = new Map<WeaponId, Record<'gold' | 'steel' | 'dark' | 'glow', BufferGeometry | null>>();

export function weaponModel(id: WeaponId, state?: SurfaceState): WeaponModel {
  let geo = cache.get(id);
  if (!geo) { const p = BUILD[id](); geo = { gold: join(p.gold), steel: p.steel.length ? join(p.steel) : null, dark: join(p.dark), glow: join(p.glow) }; cache.set(id, geo); }
  const root = new Group(), inner = new Group(), color = WEAPONS[id].color; inner.rotation.x = Math.PI / 2; root.add(inner);
  const glow = plain('#0a0a0a', 0, 0.15, color, 1.5);
  const add = (g: BufferGeometry | null, m: MeshStandardMaterial) => { if (!g) return; const mesh = new Mesh(g, m); mesh.castShadow = true; inner.add(mesh); };
  add(geo.gold, surface(plain('#dba54a', 1, 0.28), 'gold', state)); add(geo.steel, surface(plain('#d5dbe2', 1, 0.2), 'steel', state)); add(geo.dark, surface(plain('#2c1711', 0, 0.7), 'leather', state)); add(geo.glow, glow);
  if (id !== 'bow') return { root, glow };
  const pts = new BufferAttribute(new Float32Array(9), 3), string = new Line(new BufferGeometry().setAttribute('position', pts), new LineBasicMaterial({ color: '#d8ffe9' })); string.frustumCulled = false; inner.add(string);
  const rest = new Vector3(0, 0, BOW_TIP.z), local = new Vector3();
  const draw = (nock: Vector3 | null) => {
    if (nock) { local.copy(nock); inner.updateMatrixWorld(); } else local.copy(rest);
    pts.setXYZ(0, 0, BOW_TIP.y, BOW_TIP.z); pts.setXYZ(1, local.x, local.y, local.z); pts.setXYZ(2, 0, -BOW_TIP.y, BOW_TIP.z); pts.needsUpdate = true;
  };
  draw(null); return { root, glow, draw };
}
