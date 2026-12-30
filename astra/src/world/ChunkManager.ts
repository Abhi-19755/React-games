import { Box3, BufferAttribute, BufferGeometry, type Camera, Frustum, Group, type Material, Matrix4, Mesh, Sphere, Vector3 } from 'three';
import type { Heightmap } from './TerrainGenerator';

const CELLS = 32;
/** Quads per side at each level of detail, and the distance at which it gives way to the next. */
const LEVELS = [{ step: 1, until: 130 }, { step: 2, until: 640 }, { step: 4, until: Infinity }];
interface Chunk { x: number; z: number; level: number; mesh: Mesh; box: Box3; sphere: Sphere; made: Map<number, BufferGeometry>; used: number }

/**
 * Cuts the terrain into square chunks. Near ones are drawn finely, far ones coarsely, and hidden ones not at all.
 * Geometry is built the first time a chunk needs a level and dropped again after it has been unused for a while.
 */
export class ChunkManager {
  readonly group = new Group();
  private readonly chunks: Chunk[] = []; private readonly indexes = LEVELS.map((l) => gridIndex(CELLS / l.step)); private readonly frustum = new Frustum(); private readonly matrix = new Matrix4(); private readonly eye = new Vector3(); private clock = 0; private cursor = 0;
  /** What was drawn last, for the performance overlay. */
  stats = { visible: 0, triangles: 0 };

  constructor(private readonly land: Heightmap, material: Material, private readonly detail: number) {
    const n = land.cells / CELLS, size = land.size / n; this.group.matrixAutoUpdate = false;
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      let lo = Infinity, hi = -Infinity; for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) { const h = land.data[ix * CELLS + i + (iz * CELLS + j) * (land.cells + 1)]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const x = -land.size / 2 + ix * size, z = -land.size / 2 + iz * size, box = new Box3(new Vector3(x, lo - 8, z), new Vector3(x + size, hi, z + size)), mesh = new Mesh(new BufferGeometry(), material); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.matrixAutoUpdate = false; this.group.add(mesh);
      this.chunks.push({ x: ix, z: iz, level: -1, mesh, box, sphere: box.getBoundingSphere(new Sphere()), made: new Map(), used: 0 });
    }
  }
  /** Picks levels and visibility. New geometry is spread over frames, so turning around never causes a hitch. */
  update(camera: Camera) {
    this.clock++; this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); this.eye.setFromMatrixPosition(camera.matrixWorld); let budget = this.clock < 3 ? 999 : 3, visible = 0, triangles = 0;
    for (const c of this.chunks) {
      const seen = this.frustum.intersectsBox(c.box); c.mesh.visible = seen; if (!seen) continue;
      const d = c.box.distanceToPoint(this.eye) / this.detail; let level = LEVELS.findIndex((l) => d < l.until);
      if (!c.made.has(level)) { if (budget-- > 0) c.made.set(level, this.build(c, level)); else level = c.level >= 0 ? c.level : level; if (!c.made.has(level)) { c.made.set(level, this.build(c, level)); } }
      if (level !== c.level) { c.mesh.geometry = c.made.get(level)!; c.level = level; } c.used = this.clock; visible++; triangles += (c.mesh.geometry.index?.count ?? 0) / 3;
    }
    // Frees one stale chunk per frame at most.
    const c = this.chunks[(this.cursor = (this.cursor + 1) % this.chunks.length)]; for (const [l, g] of c.made) if ((l !== c.level || this.clock - c.used > 1800) && l < 2 && this.clock - c.used > 600) { if (l === c.level) c.level = -1; g.dispose(); c.made.delete(l); }
    this.stats.visible = visible; this.stats.triangles = triangles;
  }
  private build(c: Chunk, level: number): BufferGeometry {
    const { land } = this, step = LEVELS[level].step, n = CELLS / step, w = land.cells + 1, cell = land.size / land.cells, side = n + 1, count = side * side + side * 4, pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), h = (i: number, j: number) => land.data[Math.min(land.cells, Math.max(0, i)) + Math.min(land.cells, Math.max(0, j)) * w];
    const put = (k: number, i: number, j: number, drop: number) => { const gi = c.x * CELLS + i * step, gj = c.z * CELLS + j * step, nx = (h(gi - 1, gj) - h(gi + 1, gj)) / (2 * cell), nz = (h(gi, gj - 1) - h(gi, gj + 1)) / (2 * cell), l = Math.hypot(nx, 1, nz); pos.set([gi * cell - land.size / 2, h(gi, gj) - drop, gj * cell - land.size / 2], k * 3); nor.set([nx / l, 1 / l, nz / l], k * 3); };
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) put(i + j * side, i, j, 0);
    // A skirt hangs below each edge and hides the cracks between levels.
    const o = side * side, drop = 1.5 + step * 1.6; for (let i = 0; i < side; i++) { put(o + i, i, 0, drop); put(o + side + i, i, n, drop); put(o + side * 2 + i, 0, i, drop); put(o + side * 3 + i, n, i, drop); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setIndex(this.indexes[level]); return g;
  }
  dispose() { for (const c of this.chunks) { c.made.forEach((g) => g.dispose()); c.made.clear(); } this.group.clear(); }
}
function gridIndex(n: number): BufferAttribute {
  const s = n + 1, idx: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i + j * s; idx.push(a, a + s, a + 1, a + 1, a + s, a + s + 1); }
  const o = s * s; for (let i = 0; i < n; i++) { const t = i, b = i + n * s, l = i * s, r = i * s + n; idx.push(t, t + 1, o + i, t + 1, o + i + 1, o + i, b, o + s + i, b + 1, b + 1, o + s + i, o + s + i + 1, l, o + s * 2 + i, l + s, l + s, o + s * 2 + i, o + s * 2 + i + 1, r, r + s, o + s * 3 + i, r + s, o + s * 3 + i + 1, o + s * 3 + i); }
  return new BufferAttribute(new Uint16Array(idx), 1);
}
