import { Group, Mesh, type ShaderMaterial, SphereGeometry } from 'three';
import type { Combatant } from '../characters/Combatant';
import type { StatusId } from '../combat/StatusEffectSystem';
import { shieldMaterial } from '../shaders/energy';

const COLOR = { fire: [2.2, 0.75, 0.15], stone: [1.2, 0.9, 0.5], celestial: [0.9, 1.7, 1.9], ice: [0.7, 1.5, 2.4] } as const;
const STATUS: Partial<Record<StatusId, readonly [number, number, number]>> = { deflect: [0.4, 1.7, 1], immune: [2.1, 1.8, 0.9], reflectNext: [2.6, 1.2, 0.3], counterStance: [0.8, 1.4, 2.6], spearGuard: [0.5, 1.2, 2.1] };
interface Shell { mesh: Mesh<SphereGeometry, ShaderMaterial>; shown: number; hit: number }
/** One shell per fighter that is protected by something. Shells are reused as protection comes and goes. */
export class ShieldEffect {
  readonly group = new Group(); private readonly shells = new Map<number, Shell>(); private readonly spare: Shell[] = []; private readonly geometry = new SphereGeometry(1, 40, 26);
  struck(id: number) { const s = this.shells.get(id); if (s) s.hit = 1; }
  update(dt: number, actors: readonly Combatant[]) {
    for (const a of actors) {
      const b = a.barrier, id = (Object.keys(STATUS) as StatusId[]).find((k) => a.status.has(k)), color = b ? COLOR[b.kind] : id ? STATUS[id]! : null; let s = this.shells.get(a.id);
      if (!color) { if (s) { s.shown -= dt * 5; s.mesh.material.uniforms.uIn.value = Math.max(0, s.shown); if (s.shown <= 0) { s.mesh.visible = false; this.shells.delete(a.id); this.spare.push(s); } } continue; }
      if (!s) { s = this.spare.pop() ?? this.make(); s.shown = 0; s.hit = 0.6; this.shells.set(a.id, s); }
      s.shown = Math.min(1.5, s.shown + dt * 5); s.hit = Math.max(0, s.hit - dt * 3.5); const u = s.mesh.material.uniforms; u.uColor.value = color; u.uFill.value = b ? 0.25 + 0.75 * (b.amount / b.max) : 1; u.uHit.value = s.hit; u.uIn.value = s.shown; u.uCells.value = b?.kind === 'stone' ? 1.6 : 1; s.mesh.visible = true; const p = a.position; s.mesh.position.set(p.x, p.y + a.height * 0.5, p.z); s.mesh.scale.set(a.height * 0.6, a.height * 0.62, a.height * 0.6).multiplyScalar(1 + s.hit * 0.05);
    }
    for (const [id, s] of this.shells) if (!actors.some((a) => a.id === id)) { s.mesh.visible = false; this.shells.delete(id); this.spare.push(s); }
  }
  private make(): Shell { const mesh = new Mesh(this.geometry, shieldMaterial()); mesh.renderOrder = 7; this.group.add(mesh); return { mesh, shown: 0, hit: 0 }; }
  dispose() { this.group.children.forEach((c) => ((c as Mesh).material as ShaderMaterial).dispose()); this.geometry.dispose(); this.group.clear(); }
}
