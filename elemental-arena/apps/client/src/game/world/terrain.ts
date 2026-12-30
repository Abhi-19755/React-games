import { seeded } from '@ea/shared';

/** Square grid of heights centred on the origin, `cells` quads on a side. */
export interface Heightmap { size: number; cells: number; data: Float32Array; at(x: number, z: number): number; /** 0 flat, 1 vertical. */ slope(x: number, z: number): number }
export interface TerrainShape {
  seed: number;
  /** Radius of the level battleground, and how far it takes to blend into wild land. */
  plateau: number; blend: number;
  /** Height of rolling ground and of the peaks around the edge. */
  hills: number; peaks: number; /** Where the peaks begin, in metres from the centre. */ peakStart: number;
  /** Above 1 sharpens ridges into spires. */
  ridge: number;
  /** The battleground stands this far above (or below) the land around it. */
  raise: number;
  river?: { points: [number, number][]; width: number; depth: number };
  crater?: { x: number; z: number; radius: number; height: number };
  /** Lowers everything, so the top of the stage is at height zero, where the simulation keeps its floor. */
  drop: number;
  /** Cuts the hills into flat steps of this height. */
  terrace?: number;
}
export const WORLD_SIZE = 1024, WORLD_CELLS = 512;
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Seeded 2D gradient noise in -1..1. */
export function noise2(seed: number) {
  const r = seeded(seed), perm = new Uint8Array(512), order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = order[i & 255];
  const grad = (h: number, x: number, y: number) => { switch (h & 7) { case 0: return x + y; case 1: return x - y; case 2: return -x + y; case 3: return -x - y; case 4: return x * 1.414; case 5: return -x * 1.414; case 6: return y * 1.414; default: return -y * 1.414; } };
  return (x: number, y: number) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, xi = X & 255, yi = Y & 255, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = perm[xi] + yi, b = perm[xi + 1] + yi, n00 = grad(perm[a], fx, fy), n10 = grad(perm[b], fx - 1, fy), n01 = grad(perm[a + 1], fx, fy - 1), n11 = grad(perm[b + 1], fx - 1, fy - 1);
    const p = n00 + (n10 - n00) * u, q = n01 + (n11 - n01) * u; return (p + (q - p) * v) * 0.72;
  };
}
export function distanceToPath(x: number, z: number, pts: readonly [number, number][]) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return best;
}
/** Water surface height of a realm's river: a little below the battleground. */
export const riverLevel = (s: TerrainShape) => rawRiver(s) - s.drop;
const rawRiver = (s: TerrainShape) => s.raise * 0.15 - 3.2;

export function heightFunction(s: TerrainShape) {
  const n = noise2(s.seed), m = noise2(s.seed + 91);
  const fbm = (x: number, z: number, oct: number) => { let a = 0.5, f = 1, v = 0; for (let i = 0; i < oct; i++) { v += a * n(x * f, z * f); a *= 0.5; f *= 2.03; } return v; };
  /** Ridged noise: sharp crests with eroded gullies, because each octave is damped where the last one was low. */
  const ridged = (x: number, z: number) => { let a = 0.55, f = 1, v = 0, w = 1; for (let i = 0; i < 6; i++) { let r = 1 - Math.abs(m(x * f, z * f)); r = r * r * w; v += r * a; w = Math.min(1, Math.max(0, r * 1.9)); a *= 0.5; f *= 2.1; } return v; };
  return (x: number, z: number) => {
    const r = Math.hypot(x, z), warp = 26 * n(x * 0.006 + 40, z * 0.006), edge = smooth(s.plateau, s.plateau + s.blend, r + warp * 0.4);
    let wild = fbm(x * 0.009, z * 0.009, 5) * s.hills * 2;
    const p = smooth(s.peakStart, 470, r + warp); if (p > 0) wild += Math.pow(ridged((x + warp) * 0.0052, (z - warp) * 0.0052), s.ridge) * s.peaks * p * (0.75 + 0.5 * n(x * 0.003, z * 0.003 + 9));
    if (s.terrace) { const t = wild / s.terrace, f = Math.floor(t); wild = (f + smooth(0.55, 1, t - f)) * s.terrace; }
    let h = s.raise * (1 - edge) + wild * edge + 0.05 * n(x * 0.12, z * 0.12) * (1 - edge);
    if (s.crater) { const d = Math.hypot(x - s.crater.x, z - s.crater.z) / s.crater.radius; if (d < 2.2) h += s.crater.height * (Math.exp(-((d - 0.55) ** 2) * 5) * 1.25 - 0.55 * Math.exp(-d * d * 9)); }
    if (s.river) { const d = distanceToPath(x, z, s.river.points) + 5 * n(x * 0.03, z * 0.03), k = 1 - smooth(s.river.width * 0.45, s.river.width * 1.9, d); if (k > 0) h += (Math.min(h, rawRiver(s) - s.river.depth) - h) * k; }
    return h - s.drop;
  };
}
export function generateTerrain(s: TerrainShape, size = WORLD_SIZE, cells = WORLD_CELLS): Heightmap {
  const f = heightFunction(s), n = cells + 1, data = new Float32Array(n * n), step = size / cells, half = size / 2;
  for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) data[ix + iz * n] = f(ix * step - half, iz * step - half);
  return heightmap(size, cells, data);
}
export function heightmap(size: number, cells: number, data: Float32Array): Heightmap {
  const n = cells + 1, step = size / cells, half = size / 2;
  // Uses the same diagonal as the drawn mesh, so feet meet the ground the player can see.
  const at = (x: number, z: number) => { const gx = Math.min(cells - 1e-4, Math.max(0, (x + half) / step)), gz = Math.min(cells - 1e-4, Math.max(0, (z + half) / step)), ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz, i = ix + iz * n, a = data[i], b = data[i + 1], c = data[i + n], d = data[i + n + 1]; return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
  const slope = (x: number, z: number) => { const gx = at(x + step, z) - at(x - step, z), gz = at(x, z + step) - at(x, z - step); return 1 - 1 / Math.sqrt(1 + (gx * gx + gz * gz) / (4 * step * step)); };
  return { size, cells, data, at, slope };
}
export const flatTerrain = (size = 200, cells = 20): Heightmap => heightmap(size, cells, new Float32Array((cells + 1) ** 2));
