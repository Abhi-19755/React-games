// The world as pure functions of (size, seed). The server, the page and the
// workers all call this, so everyone gets the same mountains without sending them.
import { fbm2, ridged2, vnoise2 } from '../vendor/cpuNoise.js';

const S = [0.80, 0.50, 0.22], sl = Math.hypot(...S);
export const SUN = S.map((v) => v / sl); // morning sun, east-south-east
export const RES = 2049; // height samples per side
export const SIZES = { min: 12, max: 16 }; // kilometres
export const BASE_ALTITUDE = 3600;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const SITE = { // flat radius, blend radius
  camp: [20, 90], beacon: [11, 60], hut: [12, 60], tent: [9, 40], cache: [4, 18], lair: [16, 80], exit: [18, 80],
};

export function makeMap(km, seed) {
  const size = Math.max(SIZES.min, Math.min(SIZES.max, Math.round(km))) * 1000, half = size / 2, r = rng(seed * 7919 + 13);
  const ox = r() * 900, oz = r() * 900;
  const lakes = [], sites = [];

  const mountain = (x, z) => smooth(0.47, 0.70, fbm2(x * 0.00030 + ox, z * 0.00030 + oz, 4, 0.5, 2.03));
  function raw(x, z) {
    const wx = x + (vnoise2(x * 0.0011 + oz, z * 0.0011) - 0.5) * 420, wz = z + (vnoise2(x * 0.0011, z * 0.0011 + ox) - 0.5) * 420;
    const edge = smooth(half - 900, half + 300, Math.max(Math.abs(x), Math.abs(z)));
    const m = Math.max(mountain(wx, wz), edge);
    let h = 60 + fbm2(x * 0.0007 + oz, z * 0.0007 + ox, 4, 0.5, 2) * 230 + m * 210;
    const ridge = ridged2(wx * 0.00078 + ox, wz * 0.00078 + oz, 8, 0.47, 2.04, 1.55, 0.5);
    h += Math.pow(Math.max(0, ridge - 0.16), 1.2) * (40 + 800 * m);
    return h + (fbm2(x * 0.0085, z * 0.0085, 3, 0.5, 2) - 0.5) * 15;
  }
  const rawSlope = (x, z, e = 14) => Math.hypot(raw(x + e, z) - raw(x - e, z), raw(x, z + e) - raw(x, z - e)) / (2 * e);

  // ---- places
  const far = (x, z, d) => sites.every((s) => Math.hypot(s.x - x, s.z - z) > d) && lakes.every((l) => Math.hypot(l.x - x, l.z - z) > l.r + 190);
  function place(type, cx, cz, r0, r1, gap, extra) {
    let best = null, bs = Infinity;
    for (let k = 0; k < 60; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(lerp(r0 * r0, r1 * r1, r())), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (Math.max(Math.abs(x), Math.abs(z)) > half - 1100 || !far(x, z, gap)) continue;
      const s = rawSlope(x, z) + mountain(x, z) * 0.5; if (s < bs) { bs = s; best = [x, z]; } if (s < 0.10) break;
    }
    if (!best) return null;
    const s = { id: sites.length, type, x: Math.round(best[0]), z: Math.round(best[1]), y: 0, rot: r() * 6.283, ...extra };
    s.y = (raw(s.x, s.z) + raw(s.x + 9, s.z) + raw(s.x, s.z + 9) + raw(s.x - 9, s.z - 9)) / 4; sites.push(s); return s;
  }
  for (let k = 0; k < 400 && lakes.length < Math.round(size / 1100); k++) {
    const x = (r() - 0.5) * (size - 3000), z = (r() - 0.5) * (size - 3000), rad = 70 + r() * 150;
    if (rawSlope(x, z, 60) > 0.10 || lakes.some((l) => Math.hypot(l.x - x, l.z - z) < 900)) continue;
    let y = Infinity; for (let a = 0; a < 6.28; a += 0.4) y = Math.min(y, raw(x + Math.cos(a) * rad, z + Math.sin(a) * rad)); lakes.push({ x, z, r: rad, y: y - 1 });
  }
  const camp = place('camp', (r() - 0.5) * size * 0.4, (r() - 0.5) * size * 0.4, 0, 900, 0), { x: cx, z: cz } = camp;
  const kinds = ['wiring', 'signal', 'ice', 'wiring', 'signal'];
  for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283 + r() * 0.7, d = 750 + r() * 1300; place('beacon', cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0, 260, 500, { kind: kinds[k] }) || place('beacon', cx, cz, 700, 2600, 350, { kind: kinds[k] }); }
  place('lair', cx, cz, 1000, 1500, 260); place('exit', cx, cz, 700, 1700, 260);
  for (let k = 0; k < 7; k++) place('hut', cx, cz, 280, 2600, 240); for (let k = 0; k < 7; k++) place('tent', cx, cz, 220, 2400, 200); for (let k = 0; k < 16; k++) place('cache', cx, cz, 160, 2500, 110);
  for (let k = 0; k < size / 700; k++) { place('hut', 0, 0, 0, half * 1.2, 400); place('cache', 0, 0, 0, half * 1.2, 200); } // the rest of the map

  // sites and lakes in a coarse grid, so the height function only looks at what is near
  const G = 512, grid = new Map(), put = (o, reach) => { for (let i = Math.floor((o.x - reach) / G); i <= Math.floor((o.x + reach) / G); i++) for (let j = Math.floor((o.z - reach) / G); j <= Math.floor((o.z + reach) / G); j++) { const k = i * 4096 + j; grid.has(k) || grid.set(k, []); grid.get(k).push(o); } };
  sites.forEach((s) => put(s, SITE[s.type][1])); lakes.forEach((l) => put(l, l.r + 150));
  const near = (x, z) => grid.get(Math.floor(x / G) * 4096 + Math.floor(z / G)) || [];

  /** writes height, and how much small relief is allowed there (0 on ice and at sites) */
  function sample(x, z, out) {
    let h = raw(x, z), soft = 1;
    for (const o of near(x, z)) {
      const d = Math.hypot(o.x - x, o.z - z);
      if (o.r) { const e = d + (vnoise2(x * 0.02, z * 0.02) - 0.5) * o.r * 0.5, t = smooth(o.r, o.r + 110, e); h = lerp(o.y + smooth(o.r, o.r + 30, e) * 2, h, t); soft *= smooth(o.r - 14, o.r + 30, e); }
      else { const [a, b] = SITE[o.type]; h = lerp(o.y, h, smooth(a, b, d)); soft *= smooth(a, a + 14, d); }
    }
    out[0] = h; out[1] = soft; return out;
  }
  const tmp = [0, 0];
  const height = (x, z) => sample(x, z, tmp)[0];
  const ice = (x, z) => { let v = 0; for (const o of near(x, z)) if (o.r) v = Math.max(v, 1 - smooth(o.r - 10, o.r + 2, Math.hypot(o.x - x, o.z - z) + (vnoise2(x * 0.02, z * 0.02) - 0.5) * o.r * 0.5)); return v; };
  const forest = (x, z) => smooth(0.45, 0.60, fbm2(x * 0.0021 + oz, z * 0.0021 + ox, 3, 0.5, 2) + (vnoise2(x * 0.02, z * 0.02) - 0.5) * 0.12) * (1 - smooth(0.12, 0.45, mountain(x, z)));
  const clear = (x, z) => near(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < (o.r ? o.r * 1.3 + 8 : SITE[o.type][0] + 5));
  return { km: size / 1000, size, half, seed, lakes, sites, camp, height, sample, ice, forest, mountain, clear, slope: (x, z, e = 2) => Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e) };
}
