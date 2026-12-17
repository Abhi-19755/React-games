/** Signed distance fields in metres. The model faces +Z and +X is its left, matching Mixamo. */
export type V3 = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const mix = (a: V3, b: V3, t: number): V3 => add(a, mul(sub(b, a), t));
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const smoothstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

export const ellipsoid = (c: V3, r: V3): Sdf => (x, y, z) => {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  const k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
export const sphere = (c: V3, r: number): Sdf => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
/** Tapered capsule. */
export const cone = (a: V3, b: V3, ra: number, rb: number): Sdf => {
  const [bx, by, bz] = sub(b, a), l2 = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp((px * bx + py * by + pz * bz) / l2);
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  };
};
export const box = (h: V3, r = 0.01): Sdf => (x, y, z) => {
  const qx = Math.abs(x) - h[0] + r, qy = Math.abs(y) - h[1] + r, qz = Math.abs(z) - h[2] + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
/** Ring in the XZ plane. */
export const torus = (c: V3, rx: number, rz: number, r: number): Sdf => (x, y, z) => {
  const px = x - c[0], pz = z - c[2], k = Math.hypot(px / rx, pz / rz), m = Math.min(rx, rz);
  return Math.hypot((k - 1) * m, y - c[1]) - r;
};

/** Places a field at `pos`, rotated by Euler degrees (X, then Y, then Z). */
export const at = (pos: V3, deg: V3, f: Sdf): Sdf => {
  const [a, b, c] = deg.map((d) => (d * Math.PI) / 180);
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return (x, y, z) => {
    let px = x - pos[0], py = y - pos[1], pz = z - pos[2], t: number;
    t = cc * px + sc * py; py = -sc * px + cc * py; px = t;
    t = cb * px - sb * pz; pz = sb * px + cb * pz; px = t;
    t = ca * py + sa * pz; pz = -sa * py + ca * pz; py = t;
    return f(px, py, pz);
  };
};
export const mirror = (f: Sdf): Sdf => (x, y, z) => f(Math.abs(x), y, z);
export const union = (...f: Sdf[]): Sdf => (x, y, z) => { let d = Infinity; for (const g of f) d = Math.min(d, g(x, y, z)); return d; };
export const blend = (k: number, ...f: Sdf[]): Sdf => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
export const cut = (f: Sdf, ...g: Sdf[]): Sdf => (x, y, z) => { let d = f(x, y, z); for (const h of g) d = smax(d, -h(x, y, z), 0.005); return d; };
/** Intersection with a slightly rounded edge, which is what makes plates read as solid. */
export const within = (f: Sdf, ...g: Sdf[]): Sdf => (x, y, z) => { let d = f(x, y, z); for (const h of g) d = smax(d, h(x, y, z), 0.008); return d; };
export const grow = (f: Sdf, r: number): Sdf => (x, y, z) => f(x, y, z) - r;

/** Half spaces: negative on the kept side. */
export const above = (h: number, slopeX = 0, slopeZ = 0): Sdf => (x, y, z) => h + Math.abs(x) * slopeX + z * slopeZ - y;
export const below = (h: number, slopeX = 0, slopeZ = 0): Sdf => (x, y, z) => y - h - Math.abs(x) * slopeX - z * slopeZ;
export const front = (d: number): Sdf => (_x, _y, z) => d - z;
export const back = (d: number): Sdf => (_x, _y, z) => z - d;
/** Keeps the slice between t0 and t1 along the left-side bone a→b, on both sides of the body. */
export const along = (a: V3, b: V3, t0: number, t1: number): Sdf => {
  const d = sub(b, a), len = Math.hypot(...d), n = mul(d, 1 / len);
  return (x, y, z) => {
    const t = (Math.abs(x) - a[0]) * n[0] + (y - a[1]) * n[1] + (z - a[2]) * n[2];
    return Math.max(t0 * len - t, t - t1 * len);
  };
};

const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
export const noise = (x: number, y: number, z: number) => {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - X), v = f(y - Y), w = f(z - Z), l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (i: number, j: number, k: number) => hash(X + i, Y + j, Z + k);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
};
/** Distance to the nearest cell point: flat facets with sharp creases, like knapped stone. */
export const worley = (x: number, y: number, z: number) => {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
    const a = X + i, b = Y + j, c = Z + k;
    m = Math.min(m, Math.hypot(a + hash(a, b, c) - x, b + hash(b, c, a + 7) - y, c + hash(c, a, b + 13) - z));
  }
  return m;
};
export const chisel = (f: Sdf, amp: number, freq: number): Sdf => (x, y, z) => {
  const d = f(x, y, z);
  return Math.abs(d) > amp * 4 ? d : d + (worley(x * freq, y * freq, z * freq) - 0.5) * amp;
};
