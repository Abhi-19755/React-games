import { Group, Mesh, PlaneGeometry, type ShaderMaterial } from 'three';
import { ObjectPool } from '../core/ObjectPool';
import type { Vec3 } from '../data/types';
import type { Area, AreaLook } from '../physics/CollisionManager';
import { groundMaterial } from '../shaders/energy';

const COLOR: Record<AreaLook, [number, number, number]> = { none: [0, 0, 0], warn: [0.4, 1.5, 0.9], fire: [2.4, 0.8, 0.15], crack: [1.6, 0.9, 0.35], quake: [1.3, 0.85, 0.45], thunder: [1.4, 1.7, 2.8], ice: [0.8, 1.6, 2.4], poison: [0.7, 1.7, 0.2], wind: [0.5, 1.8, 1.1], celestial: [1.7, 1.9, 2.3], lava: [2.8, 0.75, 0.1], spirit: [0.8, 2, 0.8] };
interface Mark { mesh: Mesh<PlaneGeometry, ShaderMaterial>; area: number; left: number; linger: number; kind: number }
/** Draws every area of the simulation on the floor: what is about to happen, what is happening, and what it leaves behind. */
export class GroundEffect {
  readonly group = new Group(); private readonly pool: ObjectPool<Mark>; private readonly byArea = new Map<number, Mark>(); private readonly geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2); private readonly strip = new PlaneGeometry(2, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2).rotateY(Math.PI);
  constructor(size = 72) { this.pool = new ObjectPool<Mark>(() => { const mesh = new Mesh(this.geometry, groundMaterial()); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 1; this.group.add(mesh); return { mesh, area: -1, left: 0, linger: 0, kind: 0 }; }, size, (m) => { m.mesh.visible = false; if (this.byArea.get(m.area) === m) this.byArea.delete(m.area); m.area = -1; }); }
  /** A spinning yantra under someone calling on a power. */
  yantra(at: Vec3, radius: number, color: [number, number, number], seconds: number) { const m = this.pool.acquire(); m.kind = 4; m.area = -1; m.left = m.linger = seconds; this.set(m, at, radius, radius, 0); const u = m.mesh.material.uniforms; u.uKind.value = 4; u.uColor.value = color; u.uCharge.value = 0; u.uFade.value = 1; }
  private set(m: Mark, at: Vec3, sx: number, sz: number, yaw: number) { m.mesh.geometry = m.kind === 1 ? this.strip : this.geometry; m.mesh.position.set(at.x, at.y + 0.05 + Math.random() * 0.012, at.z); m.mesh.rotation.y = yaw; m.mesh.scale.set(sx, 1, sz); m.mesh.visible = true; }
  sync(areas: readonly Area[], playerTeam: number) {
    for (const a of areas) {
      if (a.look === 'none') continue; let m = this.byArea.get(a.id); const s = a.shape;
      if (!m) { m = this.pool.acquire(); m.area = a.id; m.kind = s.kind === 'line' ? 1 : s.kind === 'ring' ? 2 : a.duration > 90 && a.look !== 'warn' ? 3 : 0; m.linger = m.kind === 3 ? 0.5 : m.kind === 1 ? 1.5 : m.kind === 2 ? 0.2 : 0.8; this.byArea.set(a.id, m); const u = m.mesh.material.uniforms; u.uKind.value = m.kind; u.uColor.value = COLOR[a.look]; u.uFriendly.value = a.team === playerTeam ? 1 : 0; u.uSeed.value = (a.id * 0.137) % 1; u.uAspect.value = s.kind === 'line' ? s.length / s.width : 1; u.uFade.value = 1; if (s.kind === 'line') this.set(m, a.position, s.width / 2, s.length, a.yaw); else this.set(m, a.position, s.radius, s.radius, 0); }
      m.left = m.linger; if (a.follow) m.mesh.position.set(a.position.x, a.position.y + 0.06, a.position.z); const u = m.mesh.material.uniforms, live = a.age >= a.delay && a.look !== 'warn', age = a.age - a.delay; u.uCharge.value = a.delay ? Math.min(1, a.age / a.delay) : 1; u.uLive.value = live ? 1 : 0; u.uInner.value = s.kind === 'ring' ? Math.max(0, (s.speed * age) / 60 / s.radius) : s.kind === 'line' ? (s.speed ? Math.min(1, (s.speed * Math.max(0, age)) / 60 / s.length) : 1) : 0; if (m.kind === 3) u.uFade.value = Math.min(1, (a.duration - age) / 40);
    }
  }
  update(dt: number) { this.pool.sweep((m) => { m.left -= dt; const u = m.mesh.material.uniforms; if (m.kind === 4) { u.uCharge.value = Math.min(1, u.uCharge.value + dt * 2.6); u.uFade.value = Math.min(1, Math.max(0, m.left / 0.5)); } else if (m.left < m.linger - 0.03) { if (m.kind) u.uLive.value = 1; u.uFade.value = Math.max(0, m.left / m.linger) * (m.kind === 3 ? Math.min(1, u.uFade.value) : 1); } return m.left > 0; }); }
  dispose() { this.group.children.forEach((c) => ((c as Mesh).material as ShaderMaterial).dispose()); this.geometry.dispose(); this.strip.dispose(); this.group.clear(); }
}
