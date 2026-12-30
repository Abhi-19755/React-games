import { Group, Mesh, type MeshStandardMaterial, Object3D, type Skeleton, SkinnedMesh, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assets } from '../core/AssetManager';
import type { CharacterId } from '../data/assets';
import { WEAPON_SPAN } from '../data/moves';
import type { WeaponId } from '../data/types';
import { attachWeapon } from '../weapons/attach';
import { weaponModel, type WeaponModel } from '../weapons/WeaponModels';
import { WEAPONS } from '../data/weapons';
import { fogOver } from '../utils/material';
import { AnimationController } from './AnimationController';
import { Cape } from './Cape';
import type { Combatant } from './Combatant';
import { characterMaterial, newSurface } from './surface';
import { damp, lerp, lerpAngle } from '../shared/math';

const CAPES: Partial<Record<CharacterId, [string, string]>> = { swordsman: ['#7d0f0b', '#c08a2c'], gadhaWarrior: ['#9a3a0a', '#c08a2c'], archer: ['#174a36', '#c9a24a'], spearman: ['#142c60', '#c09a4a'], suvarna: ['#6d0a16', '#e0ae3e'], vajrakaya: ['#20266a', '#aab4cc'], shilaraja: ['#0f3533', '#4f6b62'], guardian: ['#141c24', '#7a5f2e'] };
const VEIN: Partial<Record<CharacterId, [number, number, number]>> = { agnisura: [3.4, 0.85, 0.1], shilaraja: [0.35, 2, 1.75], guardian: [0.1, 0.7, 0.65] };
const RIM: Record<string, [number, number, number]> = { burn: [1.6, 0.5, 0.08], poison: [0.3, 1.2, 0.15], shock: [0.5, 0.8, 1.8], chill: [0.3, 0.75, 1.3], armor: [1.5, 0.6, 0.12], ironBody: [0.8, 0.65, 0.35], immovable: [1, 0.72, 0.3], immune: [1.6, 1.45, 0.9], windCloak: [0.3, 1.1, 0.7], enrage: [1.1, 0.12, 0.06], thunderCounter: [1.1, 0.95, 0.35], reflectNext: [1.8, 0.9, 0.3], counterStance: [0.6, 1.0, 1.8], spearGuard: [0.3, 0.8, 1.4], deflect: [0.35, 1.2, 0.75], haste: [0.5, 0.9, 0.6], regen: [1.2, 0.8, 0.3] };

/** Cloning gives every body part its own copy of the same skeleton. Sharing one means the bones are computed and uploaded once per fighter. */
function shareSkeletons(model: Object3D): Skeleton[] {
  const kept: Skeleton[] = [];
  model.traverse((o) => {
    if (!(o instanceof SkinnedMesh)) return;
    const mine = o.skeleton, same = kept.find((k) => k.bones.length === mine.bones.length && k.bones.every((b, i) => b === mine.bones[i] && k.boneInverses[i].equals(mine.boneInverses[i])));
    if (same) o.skeleton = same; else kept.push(mine);
  });
  return kept;
}

/** Everything drawn for one fighter: body, weapon, cape and the light that plays over them. Reads the simulation, never writes to it. */
export class CharacterView {
  readonly root = new Group(); readonly model: Object3D; readonly animation: AnimationController; readonly surface = newSurface(); weapon: WeaponModel; private weaponId: WeaponId; private socket: Group; readonly cape: Cape | null; private readonly materials: MeshStandardMaterial[] = []; private readonly skeletons: Skeleton[];
  /** World positions of the weapon's striking edge, for trails and sparks. */
  readonly edge = { base: new Vector3(), tip: new Vector3() }; readonly hand = new Vector3();
  private readonly was = { x: 0, y: 0, z: 0, yaw: 0 }; private readonly now = { x: 0, y: 0, z: 0, yaw: 0 }; private flash = 0; private readonly rightHand: Object3D; private pulled = 0; private seen = -1; private glow = 1.5;

  constructor(readonly actor: Combatant, private readonly tint?: string, ghost = false) {
    this.surface.vein.value = VEIN[actor.model] ?? [0, 0, 0]; this.model = clone(assets.character(actor.model).scene); this.skeletons = shareSkeletons(this.model); this.root.add(this.model); this.root.scale.setScalar(actor.scale);
    this.model.traverse((o) => { if (!(o instanceof Mesh)) return; const m = characterMaterial(o.material, this.surface); fogOver(m); if (ghost) { m.transparent = true; m.opacity = 0.82; } this.materials.push(m); o.material = m; o.castShadow = true; o.receiveShadow = true; if (o instanceof SkinnedMesh) o.frustumCulled = false; });
    this.animation = new AnimationController(this.model, actor.weapon); this.weaponId = actor.weapon; this.weapon = this.arm(actor.weapon); this.socket = attachWeapon(this.model, actor.weapon, this.weapon); const bone = (n: string) => { const b = this.model.getObjectByName(`mixamorig${n}`) ?? this.model.getObjectByName(`mixamorig:${n}`); if (!b) throw new Error(`Missing bone ${n}`); return b; }; this.rightHand = bone('RightHand');
    const c = CAPES[actor.model]; this.cape = c ? new Cape(bone('Spine2'), bone('Hips'), c[0], c[1], actor.scale, this.surface) : null; Object.assign(this.now, actor.position, { yaw: actor.yaw }); Object.assign(this.was, this.now);
  }
  private arm(id: WeaponId): WeaponModel { const w = weaponModel(id, this.surface); w.root.traverse((o) => { if (o instanceof Mesh) fogOver(o.material as MeshStandardMaterial); }); return w; }
  /** Call after every simulation tick, so the picture can be drawn between ticks. */
  tick() { Object.assign(this.was, this.now); const p = this.actor.position; Object.assign(this.now, { x: p.x, y: p.y, z: p.z, yaw: this.actor.yaw }); if (Math.hypot(this.now.x - this.was.x, this.now.z - this.was.z) > 1.5) Object.assign(this.was, this.now); }
  hit() { this.flash = 1; }

  update(dt: number, alpha: number, wind: number, time: number) {
    const a = this.actor, { was, now } = this; if (this.weaponId !== a.weapon) { this.socket.removeFromParent(); this.weapon.glow.dispose(); this.weapon = this.arm(a.weapon); this.socket = attachWeapon(this.model, a.weapon, this.weapon); this.weaponId = a.weapon; }
    this.root.position.set(lerp(was.x, now.x, alpha), lerp(was.y, now.y, alpha), lerp(was.z, now.z, alpha)); this.root.rotation.y = lerpAngle(was.yaw, now.yaw, alpha); this.animation.update(a, dt, alpha);
    // Impact freeze shivers the victim instead of stopping the picture dead.
    if (a.freeze > 2 && a.act && ['hit', 'launched', 'stagger', 'guardHit'].includes(a.act.kind)) { this.root.position.x += Math.sin(time * 140) * 0.022; this.root.position.z += Math.cos(time * 121) * 0.022; }
    this.root.updateMatrixWorld(true); const span = WEAPON_SPAN[a.weapon]; this.edge.base.set(0, 0, span.from).applyMatrix4(this.socket.matrixWorld); this.edge.tip.set(0, 0, span.to).applyMatrix4(this.socket.matrixWorld); this.hand.setFromMatrixPosition(this.rightHand.matrixWorld); this.string(a, dt); this.cape?.update(dt, wind, time); this.shine(a, dt);
  }
  /** The string follows the drawing hand until the arrow leaves, then snaps back. */
  private string(a: Combatant, dt: number) {
    if (!this.weapon.draw) return; const act = a.act, at = act?.move?.arrows?.at ?? (act?.clip === 'bow_ultimate' ? 72 : act?.clip === 'bow_cast' ? 14 : null), drawing = at !== null && !!act && act.t < at && act.t > at * 0.34;
    if (drawing) { const p = this.hand.clone(); this.weapon.root.children[0].worldToLocal(p); p.y *= 0.3; p.x = 0; this.weapon.draw(p); this.pulled = p.z; this.seen = act.id; } else if (this.pulled) { this.pulled *= Math.exp(-dt * 30); const rest = -0.13, ring = rest + (this.pulled - rest) * Math.cos(this.pulled * 90) * 0.4; if (Math.abs(this.pulled) < 0.01 || this.seen < 0) { this.pulled = 0; this.weapon.draw(null); } else this.weapon.draw(new Vector3(0, 0, ring)); }
  }
  private shine(a: Combatant, dt: number) {
    this.flash = Math.max(0, this.flash - dt * 7); const g = this.surface.glow.value; let r = 0, gg = 0, b = 0; if (this.tint && a.alive) { const n = parseInt(this.tint.slice(1), 16); r = ((n >> 16) / 255) * 0.35; gg = (((n >> 8) & 255) / 255) * 0.35; b = ((n & 255) / 255) * 0.35; }
    for (const s of a.status.list) { const c = RIM[s.id]; if (c) { const k = Math.min(1, (s.duration - s.age) / 20) * 0.8; r += c[0] * k; gg += c[1] * k; b += c[2] * k; } } const f = this.flash; g.x += (r + f * 1.6 - g.x) * damp(18, dt); g.y += (gg + f * 1.4 - g.y) * damp(18, dt); g.z += (b + f * 1.2 - g.z) * damp(18, dt); g.w = f * 0.3;
    this.surface.frost.value += ((a.status.has('freeze') ? 1 : a.status.has('chill') ? 0.35 : 0) - this.surface.frost.value) * damp(9, dt); this.surface.dissolve.value = a.alive ? Math.max(0, this.surface.dissolve.value - dt * 1.4) : a.role === 'player' ? 0 : Math.min(1, Math.max(0, ((a.act?.t ?? 0) >= (a.act?.length ?? 1) ? this.surface.dissolve.value + dt * 0.42 : 0)));
    const act = a.act, busy = act?.kind === 'cast' || act?.kind === 'pose' || (act?.move && act.t > act.move.startup * 0.5 && act.t < act.move.startup + act.move.active + 6), charge = (act?.charge ?? 0) / 45; this.glow += ((busy ? 5 : 1.5) + charge * 9 - this.glow) * damp(12, dt); this.weapon.glow.emissiveIntensity = this.glow;
  }
  get element() { return WEAPONS[this.weaponId]; }
  dispose() { this.animation.dispose(); this.cape?.dispose(); this.materials.forEach((m) => m.dispose()); this.skeletons.forEach((s) => s.dispose()); this.weapon.root.traverse((o) => { if (o instanceof Mesh) (o.material as MeshStandardMaterial).dispose(); }); this.root.removeFromParent(); }
}
