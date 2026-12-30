import { CylinderGeometry, Group, Mesh, type ShaderMaterial } from 'three';
import { ObjectPool } from '../core/ObjectPool';
import type { Vec3 } from '../data/types';
import { shockwaveMaterial } from '../shaders/energy';

interface Wave { mesh: Mesh<CylinderGeometry, ShaderMaterial>; age: number; life: number; radius: number; height: number }
export class ShockwaveEffect {
  readonly group = new Group(); private readonly pool: ObjectPool<Wave>; private readonly geometry = new CylinderGeometry(1.12, 1, 1, 48, 1, true).translate(0, 0.5, 0);
  constructor(size = 14) { this.pool = new ObjectPool<Wave>(() => { const mesh = new Mesh(this.geometry, shockwaveMaterial()); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 9; this.group.add(mesh); return { mesh, age: 0, life: 1, radius: 1, height: 1 }; }, size, (w) => { w.mesh.visible = false; }); }
  burst(at: Vec3, radius: number, color: [number, number, number], life = 0.45, height = 1) { const w = this.pool.acquire(); w.mesh.position.set(at.x, at.y + 0.03, at.z); w.mesh.material.uniforms.uColor.value = color; Object.assign(w, { age: 0, life, radius, height }); }
  update(dt: number) { this.pool.sweep((w) => { w.age += dt; const t = Math.min(1, w.age / w.life), k = 1 - (1 - t) ** 3; w.mesh.visible = true; w.mesh.scale.set(w.radius * k + 0.05, w.height * (0.35 + 0.65 * k), w.radius * k + 0.05); w.mesh.material.uniforms.uAge.value = t; return t < 1; }); }
  dispose() { this.group.children.forEach((c) => ((c as Mesh).material as ShaderMaterial).dispose()); this.geometry.dispose(); this.group.clear(); }
}
