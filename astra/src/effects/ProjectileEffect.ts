import { BoxGeometry, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, type Material, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Projectile, ProjectileKind } from '../physics/ProjectileSystem';
import { orbMaterial } from '../shaders/energy';
import { ELEMENT_COLOR, type ParticleSystem } from './ParticleSystem';
import { TICK } from '../core/GameLoop';

const merge = (g: BufferGeometry[]) => { const m = mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x))); if (!m) throw new Error('Projectile could not be merged'); return m; };
// Built along +Z, the direction of flight.
const arrow = () => merge([new CylinderGeometry(0.011, 0.011, 0.82, 6), new ConeGeometry(0.03, 0.13, 4).translate(0, 0.47, 0), new BoxGeometry(0.1, 0.17, 0.004).translate(0, -0.34, 0), new BoxGeometry(0.004, 0.17, 0.1).translate(0, -0.34, 0)]).rotateX(Math.PI / 2);
const spear = () => merge([new CylinderGeometry(0.022, 0.018, 2.2, 7), new ConeGeometry(0.075, 0.5, 4).scale(1, 1, 0.4).translate(0, 1.32, 0), new TorusGeometry(0.035, 0.014, 5, 10).rotateX(Math.PI / 2).translate(0, 1.06, 0)]).rotateX(Math.PI / 2);
const crescent = () => { const g = new TorusGeometry(1.05, 0.13, 6, 26, Math.PI * 1.05).rotateZ(-Math.PI * 0.025), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = Math.sin(Math.max(0, Math.min(Math.PI, a))); const r = Math.hypot(p.getX(i), p.getY(i)); const n = 1.05 + (r - 1.05) * (0.15 + 1.9 * k); p.setXYZ(i, Math.cos(a) * n, Math.sin(a) * n - 0.55, p.getZ(i) * (0.2 + k) * 0.5); } g.computeVertexNormals(); return g.rotateX(Math.PI / 2 - 0.35).rotateZ(0.35); };
type Look = 'arrow' | 'spear' | 'crescent' | 'orb';
const LOOK: Record<ProjectileKind, [Look, number]> = { arrow: ['arrow', 1], skyArrow: ['arrow', 1.3], venom: ['arrow', 1], spear: ['spear', 1], skySpear: ['spear', 1.7], crescent: ['crescent', 1], solar: ['orb', 0.42], brahmastra: ['orb', 0.95], fireball: ['orb', 0.9], boulder: ['orb', 0.8], spirit: ['orb', 0.36] };
const MAX = 96, Z = new Vector3(0, 0, 1);

export class ProjectileEffect {
  readonly group = new Group(); private readonly meshes: Record<Look, InstancedMesh>; private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly v = new Vector3(); private readonly p = new Vector3(); private readonly s = new Vector3(); private readonly c = new Color();
  constructor(private readonly particles: ParticleSystem) {
    const make = (g: BufferGeometry, mat: Material, order: number) => { const i = new InstancedMesh(g, mat, MAX); i.instanceMatrix.setUsage(DynamicDrawUsage); i.frustumCulled = false; i.count = 0; i.renderOrder = order; for (let k = 0; k < MAX; k++) i.setColorAt(k, this.c.set('#fff')); this.group.add(i); return i; };
    this.meshes = { arrow: make(arrow(), new MeshStandardMaterial({ metalness: 0.4, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.25 }), 5), spear: make(spear(), new MeshStandardMaterial({ metalness: 0.8, roughness: 0.25, emissive: '#5aa8ff', emissiveIntensity: 1.6 }), 5), crescent: make(crescent(), new MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9 }), 9), orb: make(new IcosahedronGeometry(1, 3), orbMaterial(), 9) };
  }
  update(list: readonly Projectile[], alpha: number, dt: number) {
    const n: Record<Look, number> = { arrow: 0, spear: 0, crescent: 0, orb: 0 };
    for (const p of list) {
      const [look, size] = LOOK[p.kind], i = this.meshes[look], v = this.v.set(p.velocity.x, p.velocity.y, p.velocity.z), speed = v.length() || 1; this.p.set(p.position.x + v.x * TICK * (alpha - 1), p.position.y + v.y * TICK * (alpha - 1), p.position.z + v.z * TICK * (alpha - 1)); v.divideScalar(speed); this.q.setFromUnitVectors(Z, v); if (look === 'crescent') this.q.setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(v.x, v.z));
      const [hot, cold] = ELEMENT_COLOR[p.element], k = size * (p.charge ? 1 + p.charge * 0.25 : 1), idx = n[look]++; this.m.compose(this.p, this.q, this.s.setScalar(k)); i.setMatrixAt(idx, this.m); i.setColorAt(idx, look === 'arrow' ? this.c.setRGB(0.5 + hot[0] * 0.25, 0.5 + hot[1] * 0.25, 0.5 + hot[2] * 0.25) : this.c.setRGB(hot[0] * 0.8, hot[1] * 0.8, hot[2] * 0.8));
      // Trails are laid down by time, so they look the same at any frame rate.
      const at = { x: this.p.x, y: this.p.y, z: this.p.z }, back = { x: -v.x, y: -v.y, z: -v.z }, rate = dt * 60;
      if (look === 'arrow' || look === 'spear') this.particles.emit({ shape: 'spark', count: 0.9 * rate, at, dir: { x: v.x, y: v.y, z: v.z }, stray: 0.01, speed: [speed * 0.18, speed * 0.26], life: [0.16, 0.24], size: [0.12, 0.2], color: [hot[0] * 0.5, hot[1] * 0.5, hot[2] * 0.5], color2: [cold[0] * 0.3, cold[1] * 0.3, cold[2] * 0.3] });
      if (p.kind === 'venom') this.particles.emit({ shape: 'smoke', count: 0.6 * rate, at, speed: [0, 0.3], life: [0.5, 0.9], size: [0.08, 0.16], color: [0.3, 0.6, 0.08], grow: 2 });
      if (look === 'orb' || look === 'crescent') { this.particles.emit({ shape: 'glow', count: (p.kind === 'brahmastra' ? 5 : 2.2) * rate, at, spread: k * (look === 'crescent' ? 0.9 : 0.35), dir: back, stray: 0.5, speed: [0.5, 3], life: [0.25, 0.6], size: [0.1 * (1 + k), 0.24 * (1 + k)], color: hot, color2: cold }); if (p.kind === 'fireball') this.particles.emit({ shape: 'smoke', count: 1.4 * rate, at, spread: 0.3, speed: [0, 1], life: [0.6, 1.2], size: [0.4, 0.8], color: [0.09, 0.07, 0.06], grow: 1.6 }); }
    }
    for (const k of Object.keys(n) as Look[]) { const i = this.meshes[k]; i.count = n[k]; i.visible = n[k] > 0; i.instanceMatrix.needsUpdate = true; if (i.instanceColor) i.instanceColor.needsUpdate = true; }
  }
  dispose() { for (const i of Object.values(this.meshes)) { i.geometry.dispose(); (i.material as Material).dispose(); i.dispose(); } this.group.clear(); }
}
