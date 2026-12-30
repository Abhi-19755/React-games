import { type WarriorId, WARRIORS } from '@ea/config';
import { damp, lerp, lerpAngle, wrapAngle } from '@ea/shared';
import { type Fighter, has, type MatchState } from '@ea/simulation';
import { Group, IcosahedronGeometry, Mesh, type MeshStandardMaterial, MeshStandardMaterial as Std, Object3D, type Skeleton, SkinnedMesh, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { fogOver } from '../shaders/material';
import { AnimationController } from './animation';
import { assets } from './assets';
import { Ribbon } from './Ribbon';
import { characterMaterial, newSurface } from './surface';

type RGB = [number, number, number];
const RIM: Record<string, RGB> = { burn: [1.5, 0.45, 0.06], wet: [0.1, 0.45, 0.7], shock: [0.9, 0.4, 1.7], root: [0.3, 0.9, 1.4], stoneArmor: [0.35, 0.8, 0.35], haste: [0.4, 1.0, 0.9], held: [0.2, 0.8, 1.3] };
const LIMB: Record<string, [string, string]> = { RH: ['RightForeArm', 'RightHand'], LH: ['LeftForeArm', 'LeftHand'], RE: ['RightArm', 'RightForeArm'], RK: ['RightUpLeg', 'RightLeg'], RF: ['RightLeg', 'RightToeBase'], LF: ['LeftLeg', 'LeftToeBase'] };

/** Cloning gives every body part its own copy of one skeleton. Sharing it means the bones are uploaded once. */
function shareSkeletons(model: Object3D): Skeleton[] { const kept: Skeleton[] = []; model.traverse((o) => { if (!(o instanceof SkinnedMesh)) return; const mine = o.skeleton, same = kept.find((k) => k.bones.length === mine.bones.length && k.bones.every((b, i) => b === mine.bones[i])); if (same) o.skeleton = same; else kept.push(mine); }); return kept; }

/** Everything drawn for one fighter. Reads the simulation, never writes to it. */
export class FighterView {
  readonly root = new Group(); readonly loose = new Group(); readonly animation: AnimationController; readonly surface = newSurface(); readonly head = new Vector3(); readonly hands: [Vector3, Vector3] = [new Vector3(), new Vector3()]; readonly feet: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  /** Base and tip of the limb that is striking, in the world. */
  readonly edge = { base: new Vector3(), tip: new Vector3() };
  private readonly model: Object3D; private readonly materials: MeshStandardMaterial[] = []; private readonly skeletons: Skeleton[]; private readonly near: Object3D[] = []; private readonly far: Object3D[] = []; private readonly bones = new Map<string, Object3D>(); private readonly ribbons: Ribbon[] = []; private readonly stones: Mesh[] = []; private runes: MeshStandardMaterial | null = null; private isFar = false; private flash = 0; private look = 0; private power = 1; private readonly was = { x: 0, y: 0, z: 0, yaw: 0 }; private readonly now = { x: 0, y: 0, z: 0, yaw: 0 }; private readonly back = new Vector3(); readonly warrior: WarriorId; opacity = 1;

  constructor(warrior: WarriorId, readonly id: number, tint = false) {
    this.warrior = warrior; this.model = clone(assets.model(warrior).scene); this.skeletons = shareSkeletons(this.model); this.root.add(this.model); const made = new Map<unknown, MeshStandardMaterial>();
    this.model.traverse((o) => { if (!(o instanceof Mesh)) return; const distant = o.name.startsWith('BodyFar') || !!o.parent?.name.startsWith('BodyFar'); (distant ? this.far : this.near).push(o); o.visible = !distant; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; let m = made.get(o.material); if (!m) { m = characterMaterial(o.material, this.surface); fogOver(m); if (tint && m.name === 'dhoti') m.color.multiplyScalar(0.45); made.set(o.material, m); this.materials.push(m); if (m.name === 'runes') this.runes = m; } o.material = m; });
    this.animation = new AnimationController(this.model, warrior); const glow = WARRIORS[warrior].colors.main;
    if (warrior === 'varuna') for (const [b, o, s] of [['LeftForeArm', [0.09, 0, 0], 0], ['RightForeArm', [-0.09, 0, 0], 2], ['Spine2', [0.1, 0.05, -0.17], 4], ['Spine2', [-0.1, 0.05, -0.17], 5.5]] as const) this.ribbons.push(new Ribbon(this.bone(b), new Vector3(...o), b === 'Spine2' ? 1.7 : 1.15, b === 'Spine2' ? 0.085 : 0.055, glow, true, s));
    if (warrior === 'vayu') for (const [b, o, s, c, l] of [['Spine2', [0.09, 0.08, -0.15], 0, '#f2f7f2', 1.5], ['Spine2', [-0.09, 0.08, -0.15], 2.4, '#39b3a5', 1.6], ['LeftArm', [0.1, 0.02, -0.04], 4, '#39b3a5', 0.95], ['RightArm', [-0.1, 0.02, -0.04], 5, '#f2f7f2', 0.95], ['Hips', [0, 0.05, -0.17], 1.2, '#f2f7f2', 1.05]] as const) this.ribbons.push(new Ribbon(this.bone(b), new Vector3(...o), l, b === 'Hips' ? 0.1 : 0.06, c, false, s));
    if (warrior === 'agni' || warrior === 'vidyut') this.ribbons.push(new Ribbon(this.bone('Hips'), new Vector3(0.1, 0.05, -0.17), 1.0, 0.07, warrior === 'agni' ? '#8e1a12' : '#4a1f86', false, 1), new Ribbon(this.bone('Hips'), new Vector3(-0.08, 0.05, -0.17), 0.85, 0.06, warrior === 'agni' ? '#2b2627' : '#17141f', false, 3));
    for (const r of this.ribbons) { this.loose.add(r.mesh); r.mesh.castShadow = false; }
    if (warrior === 'prithvi') { const m = new Std({ color: '#73756b', roughness: 0.9, emissive: glow, emissiveIntensity: 0.05, flatShading: true }); fogOver(m); this.materials.push(m); for (let i = 0; i < 7; i++) { const s = new Mesh(new IcosahedronGeometry(0.05 + (i % 3) * 0.028, 0), m); s.castShadow = true; this.stones.push(s); this.loose.add(s); } }
  }
  private bone(n: string): Object3D { let b = this.bones.get(n); if (!b) { b = this.model.getObjectByName(`mixamorig${n}`) ?? this.model.getObjectByName(`mixamorig:${n}`); if (!b) throw new Error(`Missing bone ${n}`); this.bones.set(n, b); } return b; }
  place(f: Pick<Fighter, 'x' | 'y' | 'z' | 'yaw'>) { Object.assign(this.now, { x: f.x, y: f.y, z: f.z, yaw: f.yaw }); Object.assign(this.was, this.now); }
  /** Call after every simulation tick, so the picture can be drawn between ticks. */
  tick(f: Pick<Fighter, 'x' | 'y' | 'z' | 'yaw'>) { Object.assign(this.was, this.now); this.now.x = f.x; this.now.y = f.y; this.now.z = f.z; this.now.yaw = f.yaw; if (Math.hypot(this.now.x - this.was.x, this.now.z - this.was.z) > 1.2) Object.assign(this.was, this.now); }
  hit() { this.flash = 1; }

  update(f: Fighter, dt: number, alpha: number, time: number, match: Pick<MatchState, 'phase' | 't' | 'roundWinner' | 'winner'>, target: Vector3 | null, camera: Vector3, wind: number) {
    const { was, now } = this; this.root.position.set(lerp(was.x, now.x, alpha), lerp(was.y, now.y, alpha), lerp(was.z, now.z, alpha)); this.root.rotation.y = lerpAngle(was.yaw, now.yaw, alpha);
    // Hit-stop shakes the one who was struck instead of stopping the picture dead.
    if (f.freeze > 1 && f.state === 'STAGGER') { this.root.position.x += Math.sin(time * 150) * 0.03; this.root.position.z += Math.cos(time * 131) * 0.03; }
    const won = match.phase === 'matchEnd' ? match.winner === f.team : match.roundWinner === f.team; this.animation.update(f, dt, alpha, match.phase, match.t + alpha, won); this.turnHead(f, dt, target); this.root.updateMatrixWorld(true);
    const at = (v: Vector3, n: string) => v.setFromMatrixPosition(this.bone(n).matrixWorld); at(this.head, 'Head'); at(this.hands[0], 'RightHand'); at(this.hands[1], 'LeftHand'); at(this.feet[0], 'RightFoot'); at(this.feet[1], 'LeftFoot');
    this.back.set(-Math.sin(this.root.rotation.y), 0, -Math.cos(this.root.rotation.y)); for (const r of this.ribbons) r.update(dt, time, this.back, wind); this.stones.forEach((s, i) => { const a = time * (0.5 + i * 0.06) + i * 0.9, h = 0.7 + 0.16 * i + 0.1 * Math.sin(time * 1.3 + i), r = 0.62 + 0.12 * Math.sin(i * 2.1) + (this.power - 1) * 0.05; s.position.set(this.root.position.x + Math.sin(a) * r, this.root.position.y + h, this.root.position.z + Math.cos(a) * r); s.rotation.set(time * 0.7 + i, time * 0.5, i); s.visible = this.opacity > 0.4; });
    const d = camera.distanceTo(this.root.position), distant = d > (this.isFar ? 15 : 17); if (distant !== this.isFar) { this.isFar = distant; for (const o of this.near) o.visible = !distant; for (const o of this.far) o.visible = distant; }
    this.shine(f, dt, time);
  }
  /** Eyes on the opponent: the neck and head share the turn, within what a neck can do. */
  private turnHead(f: Fighter, dt: number, target: Vector3 | null) {
    const calm = target && !f.move && f.cast < 0 && !['STAGGER', 'KNOCKDOWN', 'RECOVERY', 'DEAD', 'DODGE'].includes(f.state); let want = 0; if (calm) { const a = wrapAngle(Math.atan2(target.x - this.root.position.x, target.z - this.root.position.z) - this.root.rotation.y); want = Math.abs(a) < 1.9 ? Math.max(-0.95, Math.min(0.95, a)) : 0; }
    this.look += (want - this.look) * damp(9, dt); if (Math.abs(this.look) < 0.01) return; this.bone('Neck').rotateY(this.look * 0.4); this.bone('Head').rotateY(this.look * 0.5);
  }
  private shine(f: Fighter, dt: number, time: number) {
    this.flash = Math.max(0, this.flash - dt * 8); const g = this.surface.glow.value; let r = 0, gg = 0, b = 0; for (const s of f.statuses) { const c = RIM[s.id]; if (c) { const k = Math.min(1, s.left / 20) * 0.75; r += c[0] * k; gg += c[1] * k; b += c[2] * k; } }
    if (f.state === 'ULTIMATE') { const c = WARRIORS[this.warrior].colors.main, n = parseInt(c.slice(1), 16), k = 1.3; r += ((n >> 16) / 255) * k; gg += (((n >> 8) & 255) / 255) * k; b += ((n & 255) / 255) * k; } if (f.charging) { const k = (f.charge / 45) * (0.7 + 0.3 * Math.sin(time * 40)); r += k * 1.4; gg += k * 1.1; b += k * 0.6; }
    const k = damp(18, dt), w = this.flash; g.x += (r + w * 1.7 - g.x) * k; g.y += (gg + w * 1.5 - g.y) * k; g.z += (b + w * 1.3 - g.z) * k; g.w = w * 0.35; this.surface.frost.value += ((has(f, 'root') ? 1 : 0) - this.surface.frost.value) * damp(8, dt);
    const spirit = this.warrior === 'agni' ? f.spirit / 5 : this.warrior === 'vidyut' ? f.spirit / 100 : 0.3, busy = f.cast >= 0 || (f.move && f.t < f.length * 0.6); this.power += ((busy ? 3.4 : 1) + spirit * 2.2 + (f.ult >= 100 ? 1.3 + Math.sin(time * 5) * 0.5 : 0) - this.power) * damp(10, dt); if (this.runes) this.runes.emissiveIntensity = this.power * (f.state === 'DEAD' ? 0.1 : 1); for (const q of this.ribbons) q.power = 0.5 + this.power * 0.3;
    if (this.opacity < 1) this.surface.dissolve.value = 1 - this.opacity; else this.surface.dissolve.value = 0;
  }
  /** Finds the striking limb for trails and sparks. */
  trace(limb: string) { const [a, b] = LIMB[limb]; this.edge.base.setFromMatrixPosition(this.bone(a).matrixWorld); this.edge.tip.setFromMatrixPosition(this.bone(b).matrixWorld); const t = this.edge.tip, o = this.edge.base, l = t.distanceTo(o) || 1; t.addScaledVector(t.clone().sub(o), 0.1 / l); o.lerp(t, 0.35); }
  chest(out: Vector3) { return out.setFromMatrixPosition(this.bone('Spine2').matrixWorld); }
  dispose() { this.animation.dispose(); this.ribbons.forEach((r) => r.dispose()); this.materials.forEach((m) => m.dispose()); this.skeletons.forEach((s) => s.dispose()); this.stones.forEach((s) => s.geometry.dispose()); this.root.removeFromParent(); this.loose.removeFromParent(); }
}
