import { ARENAS, type ArenaId } from '@ea/config';
import { clamp, damp, lerpAngle, wrapAngle } from '@ea/shared';
import { type Prop, type Wall, type World } from '@ea/simulation';
import { type PerspectiveCamera, Vector3 } from 'three';

export interface View { yaw: number; pitch: number }
/** Follows the player, keeps the opponent in the frame, and never enters stone. The player always has the last word on where it looks. */
export class FightCamera {
  yaw = Math.PI; pitch = 0.2; zoom = 1; private readonly pivot = new Vector3(); private readonly at = new Vector3(); private readonly look = new Vector3(); private started = false; private trauma = 0; private readonly push = new Vector3(); private punch = 0; private dist = 4.2; private fov = 58; private free = 0; private orbit = 0; private side = 0; private shift = 0;
  /** Which way “forward” is on the keys: at the opponent, even while the camera stands to one side. */
  get heading() { return wrapAngle(this.yaw - this.side); }
  constructor(readonly camera: PerspectiveCamera, private readonly arena: ArenaId) {}
  shake(v: number, x = 0, z = 0) { this.trauma = Math.min(1, this.trauma + v * 0.6); this.push.x += x * v * 0.14; this.push.z += z * v * 0.14; }
  kick(v: number) { this.punch = Math.max(this.punch, v); }
  /** Mouse or stick movement. For a moment afterwards the camera stops helping. */
  turn(dx: number, dy: number, invert: boolean) { if (dx || dy) this.free = 0.75; this.yaw = wrapAngle(this.yaw + dx); this.pitch = clamp(this.pitch + dy * (invert ? -1 : 1), -0.32, 1.15); }
  update(dt: number, me: Vector3, foe: Vector3 | null, sprint: number, o: { distance: number; shake: number; calm: boolean; ultimate: boolean }, w: World, time: number) {
    this.free = Math.max(0, this.free - dt); const gap = foe ? Math.hypot(foe.x - me.x, foe.z - me.z) : 0;
    // Up close the camera steps to one side, so that my fighter never hides the other.
    const near = foe ? clamp((4.2 - gap) / 2.4, 0, 1) : 0, was = this.side; this.side += (near * near * (3 - 2 * near) * 0.58 - this.side) * damp(3, dt); this.yaw = wrapAngle(this.yaw + this.side - was);
    if (foe) { const to = Math.atan2(foe.x - me.x, foe.z - me.z) + this.side; const off = wrapAngle(to - this.yaw), help = this.free > 0 ? 0.6 : 3.6; if (gap > 0.7) this.yaw = lerpAngle(this.yaw, to - clamp(off, -1, 1) * 0.12, damp(help, dt)); if (this.free <= 0) this.pitch += (clamp(0.24 - gap * 0.006, 0.12, 0.3) + near * 0.05 - this.pitch) * damp(2, dt); }
    // The pivot leans towards the opponent so both stay in view, and sits over the right shoulder.
    const lean = foe ? clamp(gap * 0.16, 0, 1.3) : 0, dx = foe ? (foe.x - me.x) / (gap || 1) : 0, dz = foe ? (foe.z - me.z) / (gap || 1) : 0, right = foe ? 0.42 : 0.3, sx = -Math.cos(this.yaw) * right, sz = Math.sin(this.yaw) * right; this.at.set(me.x + dx * lean + sx, me.y * 0.72 + 1.42, me.z + dz * lean + sz); if (!this.started) this.pivot.copy(this.at); const k = damp(o.calm ? 16 : 11, dt); this.pivot.lerp(this.at, k);
    const want = (3.55 + clamp((gap - 3) * 0.22, 0, 1.9) + sprint * 0.35 + (o.ultimate && !o.calm ? 0.9 : 0)) * o.distance * this.zoom, cp = Math.cos(this.pitch), bx = -Math.sin(this.yaw) * cp, by = Math.sin(this.pitch), bz = -Math.cos(this.yaw) * cp, clear = this.clear(w, bx, by, bz, want); this.dist = clear < this.dist ? clear : this.dist + (clear - this.dist) * damp(5, dt); if (!this.started) { this.dist = clear; this.started = true; }
    const c = this.camera, x = this.pivot.x + bx * this.dist, y = Math.max(0.28, this.pivot.y + by * this.dist), z = this.pivot.z + bz * this.dist; this.trauma = Math.max(0, this.trauma - dt * 1.9); this.push.multiplyScalar(Math.exp(-dt * 13)); const s = this.trauma ** 2 * o.shake * (o.calm ? 0.3 : 1), n = (f: number, p: number) => Math.sin(time * f + p) * Math.sin(time * f * 0.63 + p * 2);
    c.position.set(x + this.push.x * o.shake + n(47, 1) * s * 0.13, y + n(53, 4) * s * 0.13, z + this.push.z * o.shake + n(41, 7) * s * 0.13); this.look.set(this.pivot.x - bx * 6, this.pivot.y - by * 6 + 0.02, this.pivot.z - bz * 6); c.up.set(n(37, 3) * s * 0.035, 1, 0); c.lookAt(this.look);
    this.punch = Math.max(0, this.punch - dt * 3.4); const f = 58 + (o.calm ? 0 : sprint * 7 - this.punch * 6 + (o.ultimate ? 5 : 0)) + (c.aspect < 1.5 ? 4 : 0); this.fov += (f - this.fov) * damp(9, dt); if (Math.abs(c.fov - this.fov) > 0.02) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
  /** How far back the camera can go before it meets a pillar or a wall. */
  private clear(w: World, bx: number, by: number, bz: number, want: number): number { const r = ARENAS[this.arena].radius + 1.6, n = 20; for (let i = 2; i <= n; i++) { const d = (want * i) / n, x = this.pivot.x + bx * d, y = this.pivot.y + by * d, z = this.pivot.z + bz * d; if (Math.hypot(x, z) > r || solid(w.props, w.walls, x, y, z)) return Math.max(1.1, d - 0.3); } return want; }
  /** Slides the whole picture to the right, to leave room for the words at the end of a match. */
  slide(on: boolean, dt: number, width: number, height: number) { const to = on ? 0.17 : 0; if (this.shift === to) return; this.shift += (to - this.shift) * damp(2.5, dt); if (Math.abs(this.shift - to) < 0.002) this.shift = to; if (this.shift) this.camera.setViewOffset(width, height, -width * this.shift, 0, width, height); else this.camera.clearViewOffset(); }
  /** Slow turn around a point, for spectators and for the end of a match. */
  circle(dt: number, focus: Vector3, radius: number, height: number, speed: number) { this.orbit += dt * speed; const a = this.yaw + this.orbit; this.pivot.lerp(focus, damp(4, dt)); this.camera.position.lerp(this.at.set(this.pivot.x - Math.sin(a) * radius, height, this.pivot.z - Math.cos(a) * radius), damp(3.4, dt)); this.camera.up.set(0, 1, 0); this.camera.lookAt(this.pivot.x, 1.15, this.pivot.z); this.fov += (44 - this.fov) * damp(3, dt); this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); this.started = false; this.dist = 4; }
}
const solid = (props: readonly Prop[], walls: readonly Wall[], x: number, y: number, z: number) => props.some((p) => p.hp > 0 && y < p.h + 0.4 && Math.hypot(x - p.x, z - p.z) < p.r + 0.28) || walls.some((b) => { if (y > b.height + 0.2) return false; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.half + 0.25 && Math.abs(dx * s + dz * c) < b.thick + 0.25; });
