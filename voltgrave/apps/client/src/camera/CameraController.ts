import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, lerp, lerpAngle, wrapAngle, type FighterState } from '@voltgrave/shared';

export type CameraMode = 'menu' | 'follow';
interface Look { x: number; y: number; zoom: number }
export interface CameraFrame {
  mode: CameraMode; dt: number; time: number; target: FighterState; height: number; runSpeed: number;
  look: Look; turn: number; sensitivity: number; steady: boolean; aspect: number;
  /** Distance to the nearest wall along a ray, so the camera never sits inside scenery. */
  raycast(origin: Vector3, dir: Vector3, max: number): number;
  /** The opponent, when there is one to frame. */
  foe?: FighterState; foeHeight?: number;
  /** 0..1: pulls in close on the target for an ultimate, or on the fallen for a knockout. */
  drama?: number; subject?: FighterState; subjectHeight?: number;
}

/** One camera for the whole game: it orbits the fighter on the menu and flies down to follow them in play. */
export class CameraController {
  /** Direction the camera looks, in radians about +Y. Movement input is relative to this. */
  yaw = Math.PI;
  private pitch = 0.2;
  private distance = 4.6;
  private zoom = 4.6;
  private readonly focus = new Vector3(0, 1.2, 3);
  private readonly eye = new Vector3(0, 2, 9);
  private readonly aim = new Vector3(0, 1.2, 3);
  private blend = 1;
  private readonly fromEye = new Vector3(); private readonly fromAim = new Vector3(); private fromFov = 40;
  private mode: CameraMode = 'menu';
  private fov = 34;
  private sinceLook = 9;
  private shake = 0;
  /** Side the fight is filmed from, and any extra turn the player has dragged in. */
  private side = 1; private swing = 0; private close = 0; private blocked = 0;
  private readonly dir = new Vector3(); private readonly wantEye = new Vector3(); private readonly wantAim = new Vector3();

  constructor(private readonly camera: PerspectiveCamera) {}

  /** A short vertical kick, for heavy landings. */
  kick(strength: number) { this.shake = Math.max(this.shake, strength); }

  /** Snaps behind the fighter, after a respawn for example. */
  recentre(s: FighterState) { this.side = 1; this.swing = this.blocked = 0; this.yaw = s.yaw; this.pitch = 0.2; this.focus.set(s.position.x, s.position.y + 1.2, s.position.z); }

  update(f: CameraFrame) {
    if (f.mode !== this.mode) {
      this.mode = f.mode; this.blend = 0;
      this.fromEye.copy(this.eye); this.fromAim.copy(this.aim); this.fromFov = this.fov;
      if (f.mode === 'follow') this.recentre(f.target);
    }
    const goal = f.mode === 'menu' ? this.menuShot(f) : f.foe ? this.fightShot(f, f.foe) : this.followShot(f);
    // Fly between shots instead of cutting. People who prefer less motion get a quick blend.
    this.blend = Math.min(1, this.blend + f.dt / (f.steady ? 0.3 : 1.5));
    const k = this.blend * this.blend * (3 - 2 * this.blend);
    this.eye.lerpVectors(this.fromEye, this.wantEye, k); this.aim.lerpVectors(this.fromAim, this.wantAim, k);
    this.fov = lerp(this.fromFov, goal, k);

    this.shake *= Math.exp(-11 * f.dt);
    this.camera.position.copy(this.eye);
    if (!f.steady) this.camera.position.y -= this.shake * Math.cos(f.time * 46) * 0.09;
    this.camera.lookAt(this.aim);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }

  private menuShot(f: CameraFrame): number {
    const p = f.target.position, t = f.steady ? 0 : f.time, a = f.target.yaw - 0.42 + Math.sin(t * 0.11) * 0.24, portrait = f.aspect < 1;
    const r = (portrait ? 8.6 : 4.7) * (f.height / 1.84), h = f.height;
    this.wantEye.set(p.x + Math.sin(a) * r, p.y + 0.62 + Math.sin(t * 0.17) * 0.1, p.z + Math.cos(a) * r);
    // Sit the fighter right of centre on wide screens, leaving the left side for the menu.
    // On tall screens the menu fills the bottom, so aim low to lift the fighter above it.
    const side = portrait ? 0 : 0.95;
    this.wantAim.set(p.x - Math.cos(a) * side, p.y + h * (portrait ? -0.3 : 0.6), p.z + Math.sin(a) * side);
    return 34;
  }

  /** Keeps both fighters in frame from a three-quarter angle behind the player. */
  private fightShot(f: CameraFrame, foe: FighterState): number {
    const s = f.target, p = s.position, q = foe.position, gap = Math.hypot(q.x - p.x, q.z - p.z), k = 0.0046 * f.sensitivity;
    if (f.look.x || f.look.y) this.sinceLook = 0; else this.sinceLook += f.dt;
    this.swing = clamp(this.swing - f.look.x * k + f.turn * 2.4 * f.sensitivity * f.dt, -1.5, 1.5);
    if (this.sinceLook > 1.4 && !f.turn) this.swing = lerp(this.swing, 0, damp(1.6, f.dt));
    this.pitch = clamp(this.pitch + f.look.y * k * 0.8, 0.02, 1.0);
    if (this.sinceLook > 1.4) this.pitch = lerp(this.pitch, 0.17, damp(1.2, f.dt));
    this.zoom = clamp(this.zoom * 1.12 ** f.look.zoom, 3.2, 7.5);

    const line = gap > 0.35 ? Math.atan2(q.x - p.x, q.z - p.z) : this.yaw - this.side * 0.6;
    this.yaw = lerpAngle(this.yaw, line + this.side * 0.6 + this.swing, damp(gap < 1 ? 2.2 : 4.2, f.dt));
    const mid = 0.46, h = ((f.height + (f.foeHeight ?? f.height)) / 2) * 0.6;
    this.dir.set(lerp(p.x, q.x, mid), lerp(p.y, q.y, 0.35) + h, lerp(p.z, q.z, mid));
    this.close = lerp(this.close, f.steady ? 0 : f.drama ?? 0, damp(9, f.dt));
    const star = (f.subject ?? s).position;
    this.dir.lerp(this.wantAim.set(star.x, star.y + (f.subjectHeight ?? f.height) * 0.62, star.z), this.close * 0.85);
    const a = damp(9, f.dt);
    this.focus.x = lerp(this.focus.x, this.dir.x, a); this.focus.y = lerp(this.focus.y, this.dir.y, damp(6, f.dt)); this.focus.z = lerp(this.focus.z, this.dir.z, a);

    const c = Math.cos(this.pitch), wide = f.aspect < 1 ? 1.5 : 1;
    const wantDist = lerp((this.zoom * 0.62 + 0.3 + gap * 0.6) * wide, 3.8, this.close);
    this.dir.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c);
    const free = Math.max(1.6, f.raycast(this.focus, this.dir, wantDist + 0.3) - 0.3), want = Math.min(wantDist, free);
    // Film from the other side when a wall has been in the way for good.
    if (free < wantDist * 0.5 && this.sinceLook > 1) { if ((this.blocked += f.dt) > 0.8) { this.side *= -1; this.blocked = 0; } } else this.blocked = 0;
    this.distance = want < this.distance ? lerp(this.distance, want, damp(14, f.dt)) : lerp(this.distance, want, damp(3.5, f.dt));
    this.wantEye.copy(this.focus).addScaledVector(this.dir, this.distance); this.wantEye.y = Math.max(this.wantEye.y, 0.35);
    this.wantAim.copy(this.focus);
    return 46 - this.close * 8;
  }

  private followShot(f: CameraFrame): number {
    const s = f.target, speed = Math.hypot(s.velocity.x, s.velocity.z), k = 0.0046 * f.sensitivity;
    if (f.look.x || f.look.y) this.sinceLook = 0; else this.sinceLook += f.dt;
    this.yaw = wrapAngle(this.yaw - f.look.x * k + f.turn * 2.4 * f.sensitivity * f.dt);
    this.pitch = clamp(this.pitch + f.look.y * k * 0.8, -0.12, 1.1);
    this.zoom = clamp(this.zoom * 1.12 ** f.look.zoom, 2.6, 8);

    // Drift behind a running fighter once the player stops steering the camera. Never when running at the lens.
    const off = wrapAngle(s.yaw - this.yaw);
    if (this.sinceLook > 1.1 && !f.turn && speed > 1 && Math.abs(off) < 2.2) this.yaw = lerpAngle(this.yaw, s.yaw, damp(0.85 * (speed / f.runSpeed), f.dt));

    const lead = f.steady ? 0 : 0.1;
    this.dir.set(s.position.x + s.velocity.x * lead, s.position.y + f.height * 0.72, s.position.z + s.velocity.z * lead);
    const kx = damp(11, f.dt), ky = damp(s.grounded ? 9 : 5, f.dt);
    this.focus.x = lerp(this.focus.x, this.dir.x, kx); this.focus.z = lerp(this.focus.z, this.dir.z, kx); this.focus.y = lerp(this.focus.y, this.dir.y, ky);

    const c = Math.cos(this.pitch);
    this.dir.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c);
    const free = Math.max(0.9, f.raycast(this.focus, this.dir, this.zoom + 0.3) - 0.3), want = Math.min(this.zoom, free);
    // Pull in at once when blocked, ease back out when clear.
    this.distance = want < this.distance ? want : lerp(this.distance, want, damp(4, f.dt));
    this.wantEye.copy(this.focus).addScaledVector(this.dir, this.distance);
    this.wantEye.y = Math.max(this.wantEye.y, 0.25);
    this.wantAim.copy(this.focus);
    return 48 + (f.steady ? 0 : 7 * clamp((speed - 2.5) / (f.runSpeed - 2.5), 0, 1));
  }
}
