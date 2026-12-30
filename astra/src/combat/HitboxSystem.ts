import raw from '../data/weaponPaths.json';
import type { MoveSpec, Vec3 } from '../data/types';

interface Path { from: number; rows: number[][] }
const PATHS = raw as Record<string, Path>;
export interface Capsule { a: Vec3; b: Vec3; radius: number }
export const pathOf = (clip: string): Path | undefined => PATHS[clip];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Closest points between two segments. Writes the point on the second one to `out` and returns the distance. */
export function segmentDistance(p1: Vec3, q1: Vec3, p2: Vec3, q2: Vec3, out?: Vec3): number {
  const ux = q1.x - p1.x, uy = q1.y - p1.y, uz = q1.z - p1.z, vx = q2.x - p2.x, vy = q2.y - p2.y, vz = q2.z - p2.z, wx = p1.x - p2.x, wy = p1.y - p2.y, wz = p1.z - p2.z;
  const a = ux * ux + uy * uy + uz * uz, e = vx * vx + vy * vy + vz * vz, f = vx * wx + vy * wy + vz * wz;
  let s = 0, t = 0;
  if (a <= 1e-9) t = e <= 1e-9 ? 0 : clamp01(f / e);
  else {
    const c = ux * wx + uy * wy + uz * wz;
    if (e <= 1e-9) s = clamp01(-c / a);
    else {
      const b = ux * vx + uy * vy + uz * vz, d = a * e - b * b;
      s = d > 1e-9 ? clamp01((b * f - c * e) / d) : 0; t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp01(-c / a); } else if (t > 1) { t = 1; s = clamp01((b - c) / a); }
    }
  }
  const cx = p2.x + vx * t, cy = p2.y + vy * t, cz = p2.z + vz * t;
  if (out) { out.x = cx; out.y = cy; out.z = cz; }
  return Math.hypot(p1.x + ux * s - cx, p1.y + uy * s - cy, p1.z + uz * s - cz);
}
export interface Placement { position: Vec3; yaw: number; scale: number }
const place = (row: number[], o: number, p: Placement, out: Vec3) => {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = row[o] * p.scale, z = row[o + 2] * p.scale;
  out.x = p.position.x + x * c + z * s; out.y = p.position.y + row[o + 1] * p.scale; out.z = p.position.z - x * s + z * c; return out;
};
const lerp = (a: Vec3, b: Vec3, t: number, out: Vec3) => { out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t; return out; };
const v = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const A0 = v(), A1 = v(), B0 = v(), B1 = v(), P = v(), Q = v(), POINT = v();
/** A fast swing covers over a metre per tick, so each tick is checked in this many slices. */
const SLICES = 5;

/** Where the striking edge is on a given tick, or null when the move has no swept weapon or is not on that tick. */
export function weaponSegment(move: MoveSpec, tick: number, at: Placement, base: Vec3, tip: Vec3): boolean {
  const path = PATHS[move.clip], i = tick - (path?.from ?? 0);
  if (!path || i < 0 || i >= path.rows.length) return false;
  place(path.rows[i], 0, at, base); place(path.rows[i], 3, at, tip); return true;
}
/**
 * Sweeps the weapon from its position last tick to its position now and tests it against a body.
 * The positions come from the same clip the renderer plays, so a hit happens when the blade arrives and not before.
 */
export function sweepWeapon(move: MoveSpec, tick: number, was: Placement, now: Placement, body: Capsule): { point: Vec3; outer: boolean } | null {
  if (tick < move.startup || tick >= move.startup + move.active) return null;
  if (!weaponSegment(move, tick - 1, was, A0, B0) || !weaponSegment(move, tick, now, A1, B1)) return null;
  for (let i = 1; i <= SLICES; i++) {
    lerp(A0, A1, i / SLICES, P); lerp(B0, B1, i / SLICES, Q);
    if (segmentDistance(P, Q, body.a, body.b, POINT) <= move.radius * now.scale + body.radius) {
      const mx = (P.x + Q.x) / 2 - POINT.x, mz = (P.z + Q.z) / 2 - POINT.z, tx = Q.x - POINT.x, tz = Q.z - POINT.z;
      return { point: { ...POINT }, outer: Math.hypot(tx, tz) < Math.hypot(mx, mz) };
    }
  }
  return null;
}
