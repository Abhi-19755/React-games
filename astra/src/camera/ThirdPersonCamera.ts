import { clamp, damp, lerp, wrapAngle } from '../shared/math';
import type { Vec3 } from '../data/types';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { LockOnCamera } from './LockOnCamera';

export interface CameraInput { lookX: number; lookY: number; wheel: number; sensitivity: number; invertY: boolean }
export interface CameraSubject { position: Vec3; height: number; speed: number; sprinting: boolean; aiming: boolean; scale: number }
export interface View { position: Vec3; target: Vec3; fov: number }

/** Orbit camera behind the player. Eases with movement, widens for sprinting, tightens over the shoulder to aim, and never passes through the world. */
export class ThirdPersonCamera {
  yaw = 0; pitch = -0.16; private zoom = 4.3; private distance = 4.3; private free = 4.3; private fov = 58; private side = 0.42; private idle = 0; private readonly pivot: Vec3 = { x: 0, y: 0, z: 0 }; private started = false;
  readonly view: View = { position: { x: 0, y: 3, z: 6 }, target: { x: 0, y: 1, z: 0 }, fov: 58 };
  constructor(private readonly physics: PhysicsWorld, private readonly lock: LockOnCamera) {}
  snap(yaw: number) { this.yaw = yaw; this.pitch = -0.16; this.started = false; }

  update(dt: number, s: CameraSubject, i: CameraInput, target: { position: Vec3; height: number } | null): View {
    const k = 0.0023 * i.sensitivity * (s.aiming ? 0.6 : 1), moved = Math.abs(i.lookX) + Math.abs(i.lookY) > 0.5; this.yaw = wrapAngle(this.yaw - i.lookX * k); this.pitch = clamp(this.pitch - i.lookY * k * (i.invertY ? -1 : 1), -1.15, 0.72); this.zoom = clamp(this.zoom + i.wheel * 0.45, 2.8, 8.5); this.idle = moved ? 0 : this.idle + dt;
    const framing = target ? this.lock.update(dt, this, s, target, moved) : null;
    const chest = s.position.y + s.height * (s.aiming ? 0.88 : 0.78), follow = damp(s.sprinting ? 9 : 13, dt); if (!this.started || Math.hypot(s.position.x - this.pivot.x, s.position.z - this.pivot.z) > 12) { Object.assign(this.pivot, { x: s.position.x, y: chest, z: s.position.z }); this.started = true; } this.pivot.x = lerp(this.pivot.x, s.position.x, follow); this.pivot.z = lerp(this.pivot.z, s.position.z, follow); this.pivot.y = lerp(this.pivot.y, chest, damp(8, dt));
    const want = s.aiming ? 2.1 : (framing?.distance ?? this.zoom) + (s.sprinting ? 0.6 : 0); this.free = lerp(this.free, want, damp(6, dt)); this.side = lerp(this.side, s.aiming ? 0.62 : target ? 0.55 : 0.34, damp(7, dt)); this.fov = lerp(this.fov, s.aiming ? 44 : s.sprinting ? 70 : 58, damp(5, dt));
    const cp = Math.cos(this.pitch), f = { x: Math.sin(this.yaw) * cp, y: Math.sin(this.pitch), z: Math.cos(this.yaw) * cp }, r = { x: -Math.cos(this.yaw), z: Math.sin(this.yaw) };
    // Step out to the shoulder first, as far as there is room, then back.
    const shoulder = Math.max(0, this.physics.spherecast(this.pivot, { x: r.x, y: 0, z: r.z }, 0.22, this.side) - 0.02), o = { x: this.pivot.x + r.x * shoulder, y: this.pivot.y, z: this.pivot.z + r.z * shoulder }, room = this.physics.spherecast(o, { x: -f.x, y: -f.y, z: -f.z }, 0.24, this.free);
    // Coming in is instant so walls never block the view; going back out is gentle.
    this.distance = room < this.distance ? Math.max(0.5, room) : lerp(this.distance, room, damp(4.5, dt)); const v = this.view; v.position.x = o.x - f.x * this.distance; v.position.y = o.y - f.y * this.distance; v.position.z = o.z - f.z * this.distance; v.target.x = o.x + f.x * 6; v.target.y = o.y + f.y * 6; v.target.z = o.z + f.z * 6; v.fov = this.fov; return v;
  }
  /** How close the camera has been pushed, so the player's body can fade before it fills the screen. */
  get closeness() { return clamp((1.5 - this.distance) / 0.8, 0, 1); }
}
