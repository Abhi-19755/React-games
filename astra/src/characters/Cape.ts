import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, type MeshStandardMaterial, type Object3D, Vector3 } from 'three';
import { plain, surface, type SurfaceState } from './surface';
import { fogOver } from '../utils/material';

const COLS = 7, ROWS = 9;
/** A small cloth simulation pinned at the shoulders. Collides with the wearer's back so it drapes instead of cutting through. */
export class Cape {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>; private readonly p: Float32Array; private readonly q: Float32Array; private readonly left = new Vector3(); private readonly right = new Vector3(); private readonly hip = new Vector3(); private readonly back = new Vector3(); private started = false; private readonly length: number; private debt = 0;
  constructor(private readonly chest: Object3D, private readonly hips: Object3D, color: string, trim: string, scale: number, state: SurfaceState) {
    const n = COLS * ROWS, g = new BufferGeometry(), idx: number[] = [], col = new Float32Array(n * 3), a = new Color(color), b = new Color(trim); this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.length = 1.12 * scale;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const k = r === ROWS - 1 || c === 0 || c === COLS - 1 ? b : a; k.toArray(col, (r * COLS + c) * 3); if (r < ROWS - 1 && c < COLS - 1) { const i = r * COLS + c; idx.push(i, i + COLS, i + 1, i + 1, i + COLS, i + COLS + 1); } }
    g.setAttribute('position', new BufferAttribute(this.p, 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new BufferAttribute(col, 3)); g.setIndex(idx); const m = surface(plain('#ffffff', 0, 0.85), 'capecloth', state); m.vertexColors = true; m.side = DoubleSide; fogOver(m); this.mesh = new Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.scale = scale;
  }
  private readonly scale: number;
  update(dt: number, wind: number, time: number) {
    const { p, q, scale: s } = this, e = this.chest.matrixWorld.elements, fwd = new Vector3(e[8], e[9], e[10]).normalize(); this.left.set(0.19, 0.115, -0.125).applyMatrix4(this.chest.matrixWorld); this.right.set(-0.19, 0.115, -0.125).applyMatrix4(this.chest.matrixWorld); this.hip.setFromMatrixPosition(this.hips.matrixWorld); this.back.copy(fwd).negate();
    const pin = (first: boolean) => { for (let c = 0; c < COLS; c++) { const u = c / (COLS - 1), i = c * 3, sag = Math.sin(u * Math.PI) * 0.03 * s; p[i] = this.left.x + (this.right.x - this.left.x) * u + this.back.x * sag; p[i + 1] = this.left.y + (this.right.y - this.left.y) * u - sag * 0.4; p[i + 2] = this.left.z + (this.right.z - this.left.z) * u + this.back.z * sag; if (first) for (let r = 1; r < ROWS; r++) { const k = (r * COLS + c) * 3, d = (r / (ROWS - 1)) * this.length; p[k] = p[i] + this.back.x * d * 0.16; p[k + 1] = p[i + 1] - d; p[k + 2] = p[i + 2] + this.back.z * d * 0.16; } } };
    // A teleport would stretch the cloth across the arena, so start it afresh instead.
    const far = this.started && Math.hypot(p[0] - this.left.x, p[1] - this.left.y, p[2] - this.left.z) > 2.2 * s; if (!this.started || far) { pin(true); q.set(p); this.started = true; }
    this.debt = Math.min(this.debt + dt, 0.05); const h = 1 / 60;
    while (this.debt >= h) {
      this.debt -= h; for (let i = COLS * 3; i < p.length; i += 3) { const r = Math.floor(i / 3 / COLS) / ROWS, gust = Math.sin(time * 2.3 + i * 0.13) * Math.sin(time * 1.1 + r * 3); for (let k = 0; k < 3; k++) { const v = (p[i + k] - q[i + k]) * 0.965; q[i + k] = p[i + k]; p[i + k] += v; } p[i + 1] -= 9.4 * h * h; p[i] += (gust * 1.5 * wind + this.back.x * 1.1) * r * h * h; p[i + 2] += (gust * 1.1 * wind + this.back.z * 1.1) * r * h * h; }
      pin(false); const dy = this.length / (ROWS - 1), dx = (0.38 * s) / (COLS - 1);
      for (let it = 0; it < 5; it++) {
        for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = (r * COLS + c) * 3; this.link(i - COLS * 3, i, dy, r === 1); if (c > 0) this.link(i - 3, i, dx * (1 + r * 0.075), false); }
        // Keep the cloth behind the body and above the ground.
        for (let i = COLS * 3; i < p.length; i += 3) { const x = p[i] - this.hip.x, y = p[i + 1] - this.hip.y, z = p[i + 2] - this.hip.z, d = x * this.back.x + z * this.back.z, need = (y > 0 ? 0.17 : 0.17 + Math.min(0.1, -y * 0.16)) * s; if (d < need && Math.abs(y) < 0.9 * s) { p[i] += this.back.x * (need - d); p[i + 2] += this.back.z * (need - d); } }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
  private link(i: number, j: number, rest: number, pinned: boolean) { const p = this.p, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.hypot(x, y, z) || 1e-6, k = (d - rest) / d, a = pinned ? 0 : 0.5, b = pinned ? 1 : 0.5; p[i] += x * k * a; p[i + 1] += y * k * a; p[i + 2] += z * k * a; p[j] -= x * k * b; p[j + 1] -= y * k * b; p[j + 2] -= z * k * b; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
