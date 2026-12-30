import { clamp, damp, wrapAngle } from '../shared/math';
import type { Vec3 } from '../data/types';
import type { CameraSubject, ThirdPersonCamera } from './ThirdPersonCamera';

/** Keeps the player and the locked enemy in frame. The mouse can still nudge it, and it drifts back when let go. */
export class LockOnCamera {
  private nudge = 0;
  update(dt: number, cam: ThirdPersonCamera, s: CameraSubject, t: { position: Vec3; height: number }, moved: boolean): { distance: number } {
    const dx = t.position.x - s.position.x, dz = t.position.z - s.position.z, d = Math.hypot(dx, dz); this.nudge = moved ? 0.35 : Math.max(0, this.nudge - dt); const pull = this.nudge > 0 ? 1.2 : 6.5;
    if (d > 0.4) { const off = wrapAngle(Math.atan2(dx, dz) - cam.yaw); cam.yaw = wrapAngle(cam.yaw + off * damp(pull, dt)); }
    // Tall enemies and high ledges need the camera to look up; crowds close by need it to look down.
    const rise = t.position.y + t.height * 0.55 - (s.position.y + s.height * 0.75), want = clamp(Math.atan2(rise, Math.max(3.5, d + 4)) - 0.17, -0.55, 0.3); cam.pitch += (want - cam.pitch) * damp(pull * 0.6, dt); return { distance: clamp(3.9 + Math.max(0, 5.5 - d) * 0.14 + Math.max(0, t.height - 1.9) * 1.1 + d * 0.05, 3.9, 8.6) };
  }
}
