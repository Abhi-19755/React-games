import type { Vec3 } from '../data/types';

export interface Targetable { id: number; team: number; alive: boolean; position: Vec3 }
export const LOCK_RANGE = 45;
const angle = (from: Vec3, to: Vec3, yaw: number) => { const a = Math.atan2(to.x - from.x, to.z - from.z) - yaw; return a - Math.PI * 2 * Math.round(a / (Math.PI * 2)); };
export const flatDistance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Best enemy near the middle of the view: close beats far, centred beats sideways. */
export function pickTarget<T extends Targetable>(self: Targetable, others: readonly T[], viewYaw: number, range = LOCK_RANGE): T | null {
  let best: T | null = null, score = Infinity;
  for (const o of others) {
    if (o.team === self.team || !o.alive) continue;
    const d = flatDistance(self.position, o.position), a = Math.abs(angle(self.position, o.position, viewYaw));
    if (d > range || a > 1.9) continue;
    const s = d * (1 + a * 1.6); if (s < score) { score = s; best = o; }
  }
  return best;
}
/** The next enemy to the left (-1) or right (+1) of the current target, as seen from the camera. */
export function cycleTarget<T extends Targetable>(self: Targetable, others: readonly T[], current: T, viewYaw: number, side: -1 | 1): T {
  const now = angle(self.position, current.position, viewYaw); let best = current, gap = Infinity;
  for (const o of others) {
    if (o === current || o.team === self.team || !o.alive || flatDistance(self.position, o.position) > LOCK_RANGE) continue;
    // Positive angles are to the left, because yaw grows anticlockwise.
    let d = (now - angle(self.position, o.position, viewYaw)) * side; if (d < 0) d += Math.PI * 2;
    if (d < gap) { gap = d; best = o; }
  }
  return best;
}
/** Enemy an unlocked attack should turn towards: near, and roughly where the player is pushing. */
export function assistTarget<T extends Targetable>(self: Targetable, others: readonly T[], yaw: number, reach: number): T | null {
  let best: T | null = null, score = Infinity;
  for (const o of others) {
    if (o.team === self.team || !o.alive) continue;
    const d = flatDistance(self.position, o.position), a = Math.abs(angle(self.position, o.position, yaw)); if (d > reach || a > 1.25) continue;
    const s = d + a * 3; if (s < score) { score = s; best = o; }
  }
  return best;
}
