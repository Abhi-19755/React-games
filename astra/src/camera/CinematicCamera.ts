import { clamp } from '../shared/math';
import type { Vec3 } from '../data/types';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { View } from './ThirdPersonCamera';

const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
export type Shot = { kind: 'realm' | 'boss' | 'ultimate' | 'execution' | 'victory'; age: number; length: number; subject: { position: Vec3; yaw: number; height: number }; centre: Vec3 };

/** Scripted shots: flying into a realm, a boss's entrance, ultimates, finishing blows and victory. */
export class CinematicCamera {
  shot: Shot | null = null; private readonly view: View = { position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, fov: 50 };
  constructor(private readonly physics: PhysicsWorld) {}
  play(kind: Shot['kind'], length: number, subject: Shot['subject'], centre: Vec3) { this.shot = { kind, age: 0, length, subject, centre }; }
  stop() { this.shot = null; }
  /** Returns the view for this frame, blended into the player's camera at either end, or null when nothing is playing. */
  update(dt: number, player: View): View | null {
    const s = this.shot; if (!s) return null; s.age += dt; if (s.age >= s.length) { this.shot = null; return null; } const t = s.age / s.length, p = s.subject.position, h = s.subject.height, y = s.subject.yaw, at = (a: number, d: number, up: number): Vec3 => ({ x: p.x + Math.sin(y + a) * d, y: p.y + up, z: p.z + Math.cos(y + a) * d }); let pos: Vec3, target: Vec3, fov = 50;
    if (s.kind === 'realm') { const e = ease(t), a = 2.4 - e * 2.1, d = 118 - e * 104; pos = { x: s.centre.x + Math.sin(a) * d, y: s.centre.y + 58 - e * 53, z: s.centre.z + Math.cos(a) * d }; target = mix({ x: 0, y: s.centre.y + 16, z: s.centre.z - 30 }, { x: p.x, y: p.y + 1.4, z: p.z }, ease(clamp(t * 1.25 - 0.25, 0, 1))); fov = 60 - e * 6; }
    else if (s.kind === 'boss') { if (t < 0.42) { const k = t / 0.42; pos = at(0.5 - k * 0.35, h * (2.2 - k * 0.5), 0.35 + k * 0.4); target = at(0, 0, h * (0.3 + 0.5 * k)); fov = 46; } else { const k = ease((t - 0.42) / 0.58); pos = at(-0.75 + k * 0.5, h * (1.35 + k * 1.9), h * (0.92 + k * 0.1)); target = at(0, 0, h * 0.8); fov = 42 + k * 8; } }
    else if (s.kind === 'ultimate') { const k = ease(t); pos = at(-2.5 + k * 1.3, 3.1 + k * 3.6, 1 + k * 3.2); target = at(0, 0.6 + k * 3, h * (0.8 + k * 0.5)); fov = 48 + k * 16; }
    else if (s.kind === 'execution') { pos = at(-1.35 + t * 0.4, 3 - t * 0.3, 1.25); target = at(0, 0.9, h * 0.6); fov = 42 - t * 4; }
    else { const k = ease(t); pos = at(0.5 - k * 1.1, 3 + k * 1.6, 1.1 + k * 0.5); target = at(0, 0, h * 0.78); fov = 44; }
    // Never let a scripted shot sink into a wall or the hillside.
    const dx = pos.x - target.x, dy = pos.y - target.y, dz = pos.z - target.z, d = Math.hypot(dx, dy, dz) || 1, room = s.kind === 'realm' ? d : this.physics.spherecast(target, { x: dx / d, y: dy / d, z: dz / d }, 0.22, d); if (room < d) pos = { x: target.x + (dx / d) * room, y: target.y + (dy / d) * room, z: target.z + (dz / d) * room }; if (s.kind === 'realm') pos.y = Math.max(pos.y, this.physics.floor(pos.x, pos.z, pos.y + 80) + 2.5);
    const edge = s.kind === 'realm' ? 1.1 : 0.28, out = ease(clamp((s.length - s.age) / edge, 0, 1)), into = s.kind === 'realm' || s.kind === 'boss' ? 1 : ease(clamp(s.age / 0.22, 0, 1)), k = Math.min(into, out); Object.assign(this.view.position, mix(player.position, pos, k)); Object.assign(this.view.target, mix(player.target, target, k)); this.view.fov = player.fov + (fov - player.fov) * k; return this.view;
  }
}
/** Trauma-based shake: small knocks add up, big ones fade smoothly, and it never moves the camera's aim far. */
export class Shake {
  private trauma = 0; strength = 1;
  add(n: number) { this.trauma = Math.min(1, this.trauma + n); }
  offset(dt: number, time: number) { this.trauma = Math.max(0, this.trauma - dt * 1.7); const k = this.trauma ** 2 * this.strength, n = (s: number) => Math.sin(time * 41 + s * 13) * 0.6 + Math.sin(time * 67 + s * 29) * 0.4; return { x: n(1) * 0.16 * k, y: n(2) * 0.16 * k, roll: n(3) * 0.028 * k }; }
}
