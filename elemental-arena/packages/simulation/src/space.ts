import { ARENAS, RULES } from '@ea/config';
import { pushFromBar } from './geometry';
import type { Fighter, World } from './types';

/** Next number of the world's own random sequence, so a copy of the world makes the same choices. */
export function random(w: World): number { w.seed = (w.seed + 0x6d2b79f5) | 0; let t = Math.imul(w.seed ^ (w.seed >>> 15), 1 | w.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
export const foes = (w: World, team: number) => w.fighters.filter((f) => f.team !== team && f.state !== 'DEAD');
export const byId = (w: World, id: number) => w.fighters.find((f) => f.id === id);
export const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const facing = (f: { yaw: number }) => ({ x: Math.sin(f.yaw), z: Math.cos(f.yaw) });

/** Keeps a body inside the arena and out of everything solid. Returns true when it touched something. */
export function settle(w: World, p: { x: number; y: number; z: number }, r: number, team = -1): boolean {
  let touched = false;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const o of w.props) { if (o.hp <= 0 || p.y > o.h) continue; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), need = o.r + r; if (d < need) { const k = d > 1e-5 ? need / d : 0; p.x = o.x + (k ? dx * k : need); p.z = o.z + (k ? dz * k : 0); moved = true; } }
    for (const b of w.walls) { if (p.y > b.height || (b.team === team && b.age < 8)) continue; const out = pushFromBar(p.x, p.z, r, b); if (out) { p.x = out.x; p.z = out.z; moved = true; } }
    const edge = ARENAS[w.arena].radius - r, d = Math.hypot(p.x, p.z); if (d > edge) { p.x *= edge / d; p.z *= edge / d; moved = true; }
    if (!moved) break; touched = true;
  }
  return touched;
}
/** True when nothing solid stands between two points at chest height. */
export function clearLine(w: World, ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4);
  for (let i = 1; i < n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; for (const o of w.props) if (o.hp > 0 && o.h > 1.2 && Math.hypot(x - o.x, z - o.z) < o.r) return false; for (const b of w.walls) if (pushFromBar(x, z, 0.05, b)) return false; }
  return true;
}
/** Bodies do not pass through each other. */
export function separate(w: World) {
  const live = w.fighters.filter((f) => f.state !== 'DEAD' && f.state !== 'KNOCKDOWN');
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j]; if (Math.abs(a.y - b.y) > RULES.bodyHeight * 0.8) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), need = RULES.bodyRadius * 2; if (d >= need) continue;
    const k = (need - d) / 2, nx = d > 1e-5 ? dx / d : 1, nz = d > 1e-5 ? dz / d : 0; a.x -= nx * k; a.z -= nz * k; b.x += nx * k; b.z += nz * k; settle(w, a, RULES.bodyRadius, a.team); settle(w, b, RULES.bodyRadius, b.team);
  }
}
/** Opponent an attack should turn to: the locked one, or the nearest roughly ahead. */
export function chooseTarget(w: World, f: Fighter, reach: number, yaw = f.yaw, arc = 1.35): Fighter | null {
  const locked = w.fighters.find((o) => o.id === f.input.lock && o.team !== f.team && o.state !== 'DEAD'); if (locked) return locked;
  let best: Fighter | null = null, score = Infinity;
  for (const o of foes(w, f.team)) { const d = flat(f, o); if (d > reach) continue; let a = Math.atan2(o.x - f.x, o.z - f.z) - yaw; a = Math.abs(a - Math.PI * 2 * Math.round(a / (Math.PI * 2))); if (a > arc && d > 1.6) continue; const s = d + a * 2.2; if (s < score) { score = s; best = o; } }
  return best;
}
