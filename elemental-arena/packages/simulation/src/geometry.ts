/** Shortest distance between two line segments, each given as base xyz then tip xyz. */
export function segmentDistance(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number): number {
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = dx - cx, vy = dy - cy, vz = dz - cz, wx = ax - cx, wy = ay - cy, wz = az - cz;
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz, d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz, den = a * c - b * b;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * e - c * d) / den)) : 0;
  let t = c > 1e-9 ? (b * s + e) / c : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? Math.min(1, Math.max(0, -d / a)) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? Math.min(1, Math.max(0, (b - d) / a)) : 0; }
  return Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t);
}
/** Position of a point in a bar's own space: along it, and across it. */
export const barSpace = (x: number, z: number, b: { x: number; z: number; yaw: number }): [along: number, across: number] => { const dx = x - b.x, dz = z - b.z, s = Math.sin(b.yaw), c = Math.cos(b.yaw); return [dx * c - dz * s, dx * s + dz * c]; };
/** Moves a circle out of a bar. Returns null when they do not touch. */
export function pushFromBar(x: number, z: number, r: number, b: { x: number; z: number; yaw: number; half: number; thick: number }): { x: number; z: number; nx: number; nz: number } | null {
  const [u, v] = barSpace(x, z, b), cu = Math.min(b.half, Math.max(-b.half, u)), cv = Math.min(b.thick, Math.max(-b.thick, v)); let nu = u - cu, nv = v - cv, d = Math.hypot(nu, nv);
  if (d >= r) return null;
  if (d < 1e-6) { const du = b.half - Math.abs(u), dv = b.thick - Math.abs(v); if (dv <= du) { nu = 0; nv = v >= 0 ? 1 : -1; d = -dv; } else { nu = u >= 0 ? 1 : -1; nv = 0; d = -du; } } else { nu /= d; nv /= d; }
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw), nx = nu * c + nv * s, nz = -nu * s + nv * c, k = r - d; return { x: x + nx * k, z: z + nz * k, nx, nz };
}
