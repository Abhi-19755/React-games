import { Group, Mesh, PlaneGeometry, type ShaderMaterial } from 'three';
import { ObjectPool } from '../core/ObjectPool';
import type { Vec3 } from '../data/types';
import { boltMaterial } from '../shaders/lightning';

interface Bolt { mesh: Mesh<PlaneGeometry, ShaderMaterial>; age: number; life: number; delay: number }
export class LightningEffect {
  readonly group = new Group(); private readonly pool: ObjectPool<Bolt>; private readonly geometry = new PlaneGeometry(2, 1, 1, 40).translate(0, 0.5, 0);
  constructor(size = 22) { this.pool = new ObjectPool<Bolt>(() => { const mesh = new Mesh(this.geometry, boltMaterial()); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 13; this.group.add(mesh); return { mesh, age: 0, life: 1, delay: 0 }; }, size, (b) => { b.mesh.visible = false; }); }
  strike(from: Vec3, to: Vec3, color: [number, number, number], width = 0.22, life = 0.3, jag = 1, delay = 0) { const b = this.pool.acquire(), u = b.mesh.material.uniforms; u.uA.value = [from.x, from.y, from.z]; u.uB.value = [to.x, to.y, to.z]; u.uColor.value = color; u.uWidth.value = width; u.uJag.value = jag; b.age = 0; b.life = life; b.delay = delay; }
  /** A main bolt from the clouds with two thinner branches. */
  sky(to: Vec3, color: [number, number, number], width = 0.5) { const top = { x: to.x + (Math.random() - 0.5) * 9, y: to.y + 34, z: to.z + (Math.random() - 0.5) * 9 }; this.strike(top, to, color, width, 0.34); for (let i = 0; i < 2; i++) { const k = 0.35 + Math.random() * 0.4, m = { x: top.x + (to.x - top.x) * k, y: top.y + (to.y - top.y) * k, z: top.z + (to.z - top.z) * k }; this.strike(m, { x: m.x + (Math.random() - 0.5) * 9, y: m.y - 5 - Math.random() * 5, z: m.z + (Math.random() - 0.5) * 9 }, color, width * 0.35, 0.22); } }
  update(dt: number) { this.pool.sweep((b) => { if (b.delay > 0) { b.delay -= dt; return true; } b.age += dt; const u = b.mesh.material.uniforms; u.uAge.value = Math.min(1, b.age / b.life); u.uSeed.value += dt; b.mesh.visible = true; return b.age < b.life; }); }
  dispose() { this.group.children.forEach((c) => ((c as Mesh).material as ShaderMaterial).dispose()); this.geometry.dispose(); this.group.clear(); }
}
