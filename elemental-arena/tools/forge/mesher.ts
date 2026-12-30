import type { Sdf, V3 } from './sdf';

export interface RawMesh { positions: Float32Array; indices: Uint32Array }

/** Naive surface nets, skipping blocks that are provably far from the surface. */
export function surfaceNets(f: Sdf, min: V3, max: V3, cell: number): RawMesh {
  const B = 8, n = min.map((m, i) => Math.ceil((max[i] - m) / cell / B) * B + 1);
  const [nx, ny, nz] = n, grid = new Float32Array(nx * ny * nz).fill(1), id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Only blocks near the surface are visited again; most of the volume is empty.
  const active: [number, number, number][] = [], cells = (visit: (i: number, j: number, k: number) => void, from: number) => { for (const [a, b, c] of active) for (let k = Math.max(from, c); k < Math.min(c + B, nz - 1); k++) for (let j = Math.max(from, b); j < Math.min(b + B, ny - 1); j++) for (let i = Math.max(from, a); i < Math.min(a + B, nx - 1); i++) visit(i, j, k); };
  const reach = (B / 2) * cell * Math.sqrt(3) * 1.5 + cell * 2;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(min[0] + (i + B / 2) * cell, min[1] + (j + B / 2) * cell, min[2] + (k + B / 2) * cell);
    const far = Math.abs(c) > reach; if (!far) active.push([i, j, k]);
    for (let w = k; w < Math.min(k + B, nz); w++) for (let v = j; v < Math.min(j + B, ny); v++) for (let u = i; u < Math.min(i + B, nx); u++) {
      grid[id(u, v, w)] = far ? c : f(min[0] + u * cell, min[1] + v * cell, min[2] + w * cell);
    }
  }
  const vert = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], idx: number[] = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2]);
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  const d = new Float32Array(8);
  cells((i, j, k) => {
    let mask = 0;
    for (let c = 0; c < 8; c++) { d[c] = grid[id(i + corners[c][0], j + corners[c][1], k + corners[c][2])]; if (d[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) return;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edges) {
      if ((d[a] < 0) === (d[b] < 0)) continue;
      const t = d[a] / (d[a] - d[b]), p = corners[a], q = corners[b];
      x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t; m++;
    }
    vert[id(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + x / m) * cell, min[1] + (j + y / m) * cell, min[2] + (k + z / m) * cell);
  }, 0);
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || e < 0) return;
    if (flip) idx.push(a, c, b, a, e, c); else idx.push(a, b, c, a, c, e);
  };
  cells((i, j, k) => {
    const s = grid[id(i, j, k)] < 0;
    if (s !== grid[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)], !s);
    if (s !== grid[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], vert[id(i, j, k - 1)], !s);
    if (s !== grid[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)], !s);
  }, 1);
  const positions = new Float32Array(pos), g: V3 = [0, 0, 0];
  // Slide each vertex onto the true surface, which restores edges the grid softened.
  for (let v = 0; v < positions.length; v += 3) for (let it = 0; it < 2; it++) {
    const x = positions[v], y = positions[v + 1], z = positions[v + 2], h = f(x, y, z);
    gradient(f, x, y, z, g);
    const s = Math.max(-cell * 0.7, Math.min(cell * 0.7, h));
    positions[v] -= g[0] * s; positions[v + 1] -= g[1] * s; positions[v + 2] -= g[2] * s;
  }
  return { positions, indices: new Uint32Array(idx) };
}

export function gradient(f: Sdf, x: number, y: number, z: number, out: V3, e = 0.0015) {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  out[0] = a - b - c + d; out[1] = -a - b + c + d; out[2] = -a + b - c + d;
  const l = Math.hypot(out[0], out[1], out[2]) || 1;
  out[0] /= l; out[1] /= l; out[2] /= l;
}
