import type RAPIER from '@dimforge/rapier3d-compat';
import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, Mesh, type MeshStandardMaterial, Quaternion } from 'three';
import { lump, rockMaterial } from './summons';

interface Piece { mesh: Mesh; body: RAPIER.RigidBody; left: number }
const MAX = 70;
/** Broken pieces, moved by Rapier. They are only for show: the server never hears about them, and they are gone in seconds. */
export class Debris {
  readonly group = new Group(); private api: typeof RAPIER | null = null; private world: RAPIER.World | null = null; private readonly pieces: Piece[] = []; private readonly stone = rockMaterial('#8a7d6c'); private readonly wood: MeshStandardMaterial = rockMaterial('#6b4526'); private readonly ice: MeshStandardMaterial = rockMaterial('#9cc6dc'); private debt = 0; limit = MAX;
  private readonly shapes: { chunk: BufferGeometry[]; drum: BufferGeometry; plank: BufferGeometry } = { chunk: [lump(1, 2, 0.35), lump(1, 6, 0.4), lump(2, 11, 0.38)], drum: (() => { const g = new CylinderGeometry(1, 1, 1, 9, 2, false, 0, 3.6), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.13 * Math.sin(p.getX(i) * 6 + p.getZ(i) * 5)); g.computeVertexNormals(); return g; })(), plank: new BoxGeometry(1, 1, 1) };
  async start() { const api = (await import('@dimforge/rapier3d-compat')).default; await api.init(); this.api = api; this.world = new api.World({ x: 0, y: -18, z: 0 }); this.world.createCollider(api.ColliderDesc.cuboid(40, 0.5, 40).setTranslation(0, -0.5, 0).setFriction(0.9).setRestitution(0.18)); }
  private add(geo: BufferGeometry, mat: MeshStandardMaterial, x: number, y: number, z: number, sx: number, sy: number, sz: number, vx: number, vy: number, vz: number, life: number) {
    const { api, world } = this; if (!api || !world) return; while (this.pieces.length >= this.limit) this.drop(0); const mesh = new Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.scale.set(sx, sy, sz); this.group.add(mesh); const q = new Quaternion().random(), s = (n: number) => (Math.random() - 0.5) * n;
    const body = world.createRigidBody(api.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q).setLinvel(vx, vy, vz).setAngvel({ x: s(14), y: s(14), z: s(14) }).setAngularDamping(0.6)); world.createCollider(api.ColliderDesc.cuboid(sx * 0.62, sy * 0.5, sz * 0.62).setDensity(2).setFriction(0.8).setRestitution(0.2), body); this.pieces.push({ mesh, body, left: life });
  }
  private drop(i: number) { const [p] = this.pieces.splice(i, 1); this.group.remove(p.mesh); this.world?.removeRigidBody(p.body); }
  /** A standing thing comes apart, pushed the way it was struck. */
  shatter(kind: 'pillar' | 'crate' | 'rock' | 'wall' | 'ice', x: number, z: number, r: number, h: number, dx: number, dz: number) {
    const rnd = (a: number, b: number) => a + Math.random() * (b - a); if (kind === 'crate') { for (let i = 0; i < 11; i++) { const l = rnd(0.3, 0.75); this.add(this.shapes.plank, this.wood, x + rnd(-r, r), rnd(0.2, h), z + rnd(-r, r), l, 0.05, rnd(0.09, 0.18), dx * rnd(1, 4) + rnd(-2, 2), rnd(2, 5), dz * rnd(1, 4) + rnd(-2, 2), rnd(3.5, 5)); } return; }
    if (kind === 'pillar') for (let i = 0; i < 5; i++) for (const s of [0, 1]) this.add(this.shapes.drum, this.stone, x + (s - 0.5) * r * 0.5, (i + 0.5) * (h / 5), z + rnd(-0.1, 0.1), r * 0.78, h / 5.4, r * 0.78, dx * (1 + i * 0.9) + rnd(-0.8, 0.8), rnd(0, 1.5), dz * (1 + i * 0.9) + rnd(-0.8, 0.8), rnd(4.5, 6.5));
    const n = kind === 'pillar' ? 9 : kind === 'ice' ? 9 : 13; for (let i = 0; i < n; i++) { const s = rnd(0.1, 0.3) * (kind === 'rock' ? 1.2 : 1); this.add(this.shapes.chunk[i % 3], kind === 'ice' ? this.ice : this.stone, x + rnd(-r, r), rnd(0.2, h * 0.9), z + rnd(-r, r), s, s, s, dx * rnd(1, 5) + rnd(-2.4, 2.4), rnd(2, 6), dz * rnd(1, 5) + rnd(-2.4, 2.4), rnd(3, 5.5)); }
  }
  /** Small stones thrown up from the floor. */
  spray(x: number, z: number, n: number, speed: number, r = 0.4) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = speed * (0.4 + Math.random() * 0.7), s = 0.05 + Math.random() * 0.11; this.add(this.shapes.chunk[i % 3], this.stone, x + Math.sin(a) * r, 0.25, z + Math.cos(a) * r, s, s, s, Math.sin(a) * v, speed * (0.7 + Math.random() * 0.7), Math.cos(a) * v, 1.6 + Math.random() * 1.6); } }
  update(dt: number) {
    if (!this.world || !this.pieces.length) return; this.debt = Math.min(this.debt + dt, 0.05); while (this.debt >= 1 / 60) { this.world.step(); this.debt -= 1 / 60; }
    for (let i = this.pieces.length - 1; i >= 0; i--) { const p = this.pieces[i], t = p.body.translation(), q = p.body.rotation(); p.left -= dt; p.mesh.position.set(t.x, t.y - Math.max(0, 0.6 - p.left) * 0.7, t.z); p.mesh.quaternion.set(q.x, q.y, q.z, q.w); if (p.left <= 0 || t.y < -8) this.drop(i); }
  }
  get count() { return this.pieces.length; }
  clear() { while (this.pieces.length) this.drop(0); }
  dispose() { this.clear(); this.world?.free(); this.stone.dispose(); this.wood.dispose(); this.ice.dispose(); this.shapes.chunk.forEach((g) => g.dispose()); this.shapes.drum.dispose(); this.shapes.plank.dispose(); }
}
