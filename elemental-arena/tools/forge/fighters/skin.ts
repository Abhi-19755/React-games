import sharp from 'sharp';
import type { Human } from './human';
import { clamp, noise, smoothstep, type V3 } from '../sdf';

/** Painted detail for one skin. Heights and distances are metres on the finished body. */
export interface Paint {
  /** Average colour, linear. */
  tone: V3; female?: boolean; seed: number;
  brows?: V3; stubble?: number; shavedScalp?: V3; lips?: V3; kohl?: number; tilak?: 'line' | 'bars' | 'dot'; tattoo?: 'yantra' | 'bands'; warpaint?: V3; mottled?: V3; scars?: number;
}
const TAU = Math.PI * 2;
const bump = (d: number, r: number) => { const t = clamp(1 - d / r); return t * t * (3 - 2 * t); };
const mixin = (c: V3, to: V3, k: number) => { for (let i = 0; i < 3; i++) c[i] += (to[i] - c[i]) * k; };
const fbm = (x: number, y: number, z: number) => noise(x, y, z) * 0.55 + noise(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.15;
/** Distance to the nearest cell point, for pores. */
const pores = (x: number, y: number, z: number) => { let m = 1; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); for (let i = 0; i < 8; i++) { const a = X + (i & 1), b = Y + ((i >> 1) & 1), c = Z + (i >> 2), h = noise(a * 1.7 + 0.5, b * 1.7 + 0.5, c * 1.7 + 0.5); m = Math.min(m, Math.hypot(a + h * 0.6 - x, b + h * 0.6 - y, c + h * 0.6 - z)); } return m; };

/** Rasterises the body in texture space and paints every texel from its position on the body. */
export async function paintSkin(h: Human, p: Paint, size: number): Promise<Uint8Array> {
  const W = size, where = new Float32Array(W * W * 3), nor = new Float32Array(W * W * 3), hit = new Uint8Array(W * W);
  for (let t = 0; t < h.indices.length; t += 3) {
    const ids = [h.indices[t], h.indices[t + 1], h.indices[t + 2]], u = ids.map((i) => h.uv[i * 2] * W - 0.5), v = ids.map((i) => (1 - h.uv[i * 2 + 1]) * W - 0.5);
    const area = (u[1] - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (v[1] - v[0]); if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...v)) - 1); y <= Math.min(W - 1, Math.ceil(Math.max(...v)) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...u)) - 1); x <= Math.min(W - 1, Math.ceil(Math.max(...u)) + 1); x++) {
      const b = ((x - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (y - v[0])) / area, c = ((u[1] - u[0]) * (y - v[0]) - (x - u[0]) * (v[1] - v[0])) / area, a = 1 - b - c, slack = -1.2 / Math.sqrt(Math.abs(area));
      const inside = a >= 0 && b >= 0 && c >= 0, o = y * W + x; if (!(inside || (a > slack && b > slack && c > slack && !hit[o]))) continue; if (hit[o] === 2) continue; hit[o] = inside ? 2 : 1;
      for (let k = 0; k < 3; k++) { where[o * 3 + k] = h.positions[ids[0] * 3 + k] * a + h.positions[ids[1] * 3 + k] * b + h.positions[ids[2] * 3 + k] * c; nor[o * 3 + k] = h.normals[ids[0] * 3 + k] * a + h.normals[ids[1] * 3 + k] * b + h.normals[ids[2] * 3 + k] * c; }
    }
  }
  const [ex, ey, ez] = h.eye, s = p.seed * 17.3, col = new Float32Array(W * W * 3), rel = new Float32Array(W * W), out = Buffer.alloc(W * W * 4);
  // Landmarks measured from the head itself.
  let mouthY = ey - 0.066, noseZ = -9, noseY = 0, chinY = 9; for (let i = 0; i < h.positions.length; i += 3) { const [x, y, z] = h.positions.subarray(i, i + 3); if (Math.abs(x) < 0.006 && y > ey - 0.075 && y < ey + 0.02 && z > noseZ) { noseZ = z; noseY = y; } }
  for (let i = 0; i < h.positions.length; i += 3) { const [x, y, z] = h.positions.subarray(i, i + 3); if (Math.abs(x) < 0.02 && z > ez - 0.005 && y > ey - 0.15 && y < chinY) chinY = y; } mouthY = noseY - (noseY - chinY) * 0.47;
  for (let o = 0; o < W * W; o++) {
    if (!hit[o]) continue; const x = where[o * 3], y = where[o * 3 + 1], z = where[o * 3 + 2], ax = Math.abs(x), nz = nor[o * 3 + 2], ny = nor[o * 3 + 1], c: V3 = [...p.tone];
    const m1 = fbm(x * 9 + s, y * 9, z * 9), m2 = fbm(x * 38, y * 38 + s, z * 38), m3 = noise(x * 210, y * 210, z * 210), head = y > chinY - 0.05 && ax < 0.12;
    // Blood near the surface is uneven; sun darkens what faces up.
    const k = 0.82 + 0.2 * m1 + 0.14 * m2 + 0.05 * m3 - 0.05 * Math.max(0, ny); c[0] *= k * 1.02; c[1] *= k * (0.98 + 0.06 * (m2 - 0.5)); c[2] *= k * (0.96 + 0.1 * (m1 - 0.5));
    let r = 0.5 + (m3 - 0.5) * 0.16 + (m2 - 0.5) * 0.1; const por = pores(x * 620, y * 620, z * 620); r += (Math.min(por, 0.5) - 0.32) * 0.26;
    const flush = (cx: number, cy: number, cz: number, rad: number, a: number) => { const d = Math.hypot(ax - cx, y - cy, z - cz); if (d < rad) { const w = bump(d, rad) * a; c[0] *= 1 + 0.22 * w; c[1] *= 1 - 0.16 * w; c[2] *= 1 - 0.14 * w; } };
    if (head) {
      flush(0.0, noseY, noseZ, 0.022, 1); flush(0.036, noseY + 0.004, ez + 0.004, 0.034, 0.8); flush(0.078, ey - 0.012, ez - 0.075, 0.034, 1);
      const face = z > ez - 0.045;
      // Lips: a cupid's bow above, fuller below.
      const wl = 0.0245, t = ax / wl, up = 0.0068 * (1 - t * t) * (1 - 0.3 * Math.exp(-((ax / 0.0045) ** 2))), low = -0.0086 * (1 - t * t), dy = y - mouthY;
      if (face && t < 1.05 && z > ez - 0.005) { const inL = smoothstep(up + 0.0016, up - 0.0006, dy) * smoothstep(low - 0.0016, low + 0.0008, dy) * smoothstep(1.04, 0.9, t); const lip = p.lips ?? [p.tone[0] * 0.92, p.tone[1] * 0.56, p.tone[2] * 0.6]; mixin(c, lip, inL * 0.75); r += inL * 0.1 * Math.sin(x * 2600 + m2 * 6); const seam = bump(Math.abs(dy - 0.0002), 0.0014) * smoothstep(1.02, 0.8, t); c[0] *= 1 - 0.55 * seam; c[1] *= 1 - 0.6 * seam; c[2] *= 1 - 0.6 * seam; r -= seam * 0.25; }
      // Brows: many short strokes that lean outwards.
      if (p.brows && face && nz > 0.1) {
        const bx = (ax - 0.0125) / 0.041, by = ey + 0.0185 + 0.0062 * Math.sin(clamp(bx) * 2.1) - 0.0035 * clamp(bx), th = (p.female ? 0.0029 : 0.0044) * (1 - 0.62 * clamp(bx)) * smoothstep(-0.06, 0.12, bx) * smoothstep(1.06, 0.8, bx);
        const d = Math.abs(y - by), str = 0.5 + 0.5 * Math.sin((ax * 0.8 - (y - by) * 0.75) * 5200 + m3 * 5), w = smoothstep(th + 0.0016, th * 0.35, d) * (bx > -0.08 && bx < 1.08 ? 1 : 0) * (0.62 + 0.38 * str); mixin(c, p.brows, clamp(w)); r += 0.16 * w * str;
      }
      // Lash line and kohl.
      const e = Math.hypot((ax - ex) / 0.0172, (y - ey) / 0.0086), lash = face && nz > 0 ? smoothstep(1.28, 0.98, e) * (y > ey ? 1 : 0.55) : 0; mixin(c, [0.012, 0.008, 0.007], clamp(lash * (0.62 + (p.kohl ?? 0) * 0.5)));
      if (p.kohl && face) { const wing = bump(Math.abs(y - ey - 0.003 - (ax - ex) * 0.16), 0.0032) * smoothstep(ex + 0.01, ex + 0.016, ax) * smoothstep(ex + 0.035, ex + 0.024, ax); mixin(c, [0.012, 0.008, 0.007], wing * p.kohl); }
      if (p.stubble && face) { const area = smoothstep(ey - 0.03, ey - 0.052, y) * smoothstep(chinY - 0.045, chinY - 0.015, y) * smoothstep(0.012, 0.03, Math.hypot(ax, (y - noseY) * 1.2)), g = smoothstep(0.42, 0.7, noise(x * 1500, y * 1500, z * 1500)); mixin(c, [0.05, 0.036, 0.03], area * p.stubble * (0.16 + 0.42 * g)); r += area * p.stubble * g * 0.12; }
      if (p.shavedScalp) { const line = ey + 0.066 - Math.max(0, ax - 0.045) * 0.9 - smoothstep(ez - 0.03, ez - 0.1, z) * 0.085, scalp = smoothstep(line - 0.004, line + 0.012, y) * (z < ez - 0.012 || y > ey + 0.05 ? 1 : 0), g = noise(x * 1400, y * 1400, z * 1400); mixin(c, p.shavedScalp, scalp * (0.3 + 0.4 * g)); r += scalp * (g - 0.4) * 0.14; }
      if (p.tilak && z > ez && ax < 0.03) {
        const top = ey + 0.062, bot = ey + 0.022; let w = 0;
        if (p.tilak === 'line') w = smoothstep(0.0036, 0.0024, ax) * smoothstep(bot, bot + 0.004, y) * smoothstep(top, top - 0.008, y); else if (p.tilak === 'dot') w = smoothstep(0.0058, 0.0046, Math.hypot(x, y - bot - 0.008));
        else for (const q of [0.03, 0.041, 0.052]) w = Math.max(w, smoothstep(0.0032, 0.002, Math.abs(y - ey - q)) * smoothstep(0.03, 0.026, ax)); // Three bars of ash.
        mixin(c, p.tilak === 'bars' ? [0.72, 0.68, 0.6] : [0.62, 0.03, 0.015], w * 0.9);
      }
      if (p.warpaint && face) { const band = smoothstep(0.012, 0.009, Math.abs(y - ey + 0.004)) * smoothstep(0.35, 0.55, noise(x * 90, y * 260, 3) + 0.25), drip = ax > 0.02 && ax < 0.05 && y < ey ? smoothstep(0.62, 0.7, noise(ax * 420, 1, 2)) * smoothstep(ey - 0.05, ey - 0.02, y) : 0; mixin(c, p.warpaint, Math.max(band, drip) * 0.88); }
      // Forehead lines and the crease beside the nose.
      if (face && y > ey + 0.026) r -= 0.1 * bump(Math.abs(((y + 0.0016 * Math.sin(x * 90)) * 95) % 1 - 0.5), 0.12) * smoothstep(0.05, 0.02, ax);
    } else {
      // Knuckles, elbows and knees are redder and creased.
      if (y < 1.2 && ax > 0.42) { flush(0.555, 0.98, 0.0, 0.05, 0.5); r += 0.07 * Math.sin(Math.hypot(ax - 0.5, y - 1.04) * 2400); }
      // Veins raised along the forearms and over the biceps.
      if (!p.female && ax > 0.24 && y < 1.4) { const q = noise(ax * 26 + s, y * 11, z * 26), v = bump(Math.abs(q - 0.5), 0.05); r += 0.2 * v; c[2] *= 1 + 0.06 * v; c[0] *= 1 - 0.05 * v; }
      const nip = Math.hypot(ax - 0.098, y - 1.302, (z - 0.09) * 0.4); if (!p.female && nip < 0.02 && z > 0.03) { mixin(c, [p.tone[0] * 0.55, p.tone[1] * 0.42, p.tone[2] * 0.4], bump(nip, 0.016) * 0.8); }
      if (p.tattoo) {
        let w = 0; const line = (d: number, t = 0.0016) => smoothstep(t + 0.0008, t - 0.0004, Math.abs(d));
        if (p.tattoo === 'yantra') {
          // Original interlocking geometry on the chest, shoulders and back.
          for (const [cx, cy, R] of [[0, 1.36, 0.1], [0.0, 1.2, 0.055]] as const) { const px = x - cx, py = y - cy, d = Math.hypot(px, py), an = Math.atan2(py, px); if (d < R * 1.1 && Math.abs(z) > 0.02) { w = Math.max(w, line(d - R), line(d - R * 0.9, 0.0008), line(d - R * 0.42)); for (let q = 0; q < 6; q++) { const f = (q * TAU) / 6 + (z < 0 ? 0.3 : 0), pr = px * Math.cos(f) + py * Math.sin(f); if (d < R) w = Math.max(w, line(pr - R * 0.5)); } if (d > R * 0.9 && d < R) w = Math.max(w, line(Math.sin(an * 24) * 0.004, 0.0014)); if (d > R * 0.42 && d < R * 0.9) w = Math.max(w, 0.8 * line(Math.sin(an * 12 + d * 60) * 0.01, 0.0011)); } }
          if (ax > 0.215 && y > 1.2) { const l = (ax - 0.205) * 0.615 - (y - 1.465) * 0.788; for (const q of [0.09, 0.1, 0.15, 0.16]) w = Math.max(w, line(l - q)); if (l > 0.103 && l < 0.147) w = Math.max(w, line(Math.sin(z * 130) * 0.018 - (l - 0.125), 0.0015)); }
        } else if (ax > 0.215) { const l = (ax - 0.205) * 0.615 - (y - 1.465) * 0.788; for (const q of [0.08, 0.13, 0.34, 0.38, 0.42]) w = Math.max(w, smoothstep(0.0095, 0.008, Math.abs(l - q - 0.004 * Math.sin(z * 160)))); }
        mixin(c, [0.018, 0.026, 0.034], w * (0.72 + 0.16 * m2));
      }
    }
    if (p.scars) { const q = noise(x * 7 + s * 3, y * 3, z * 7), v = bump(Math.abs(q - 0.5), 0.008) * smoothstep(0.6, 0.72, noise(x * 5, y * 5 + s, z * 5)) * p.scars; mixin(c, [p.tone[0] * 1.35, p.tone[1] * 1.1, p.tone[2] * 1.1], v); r += v * 0.2; }
    if (p.mottled) { const v = smoothstep(0.5, 0.66, fbm(x * 15 + s, y * 11, z * 15)); mixin(c, p.mottled, v * 0.75); r += (noise(x * 160, y * 160, z * 160) - 0.5) * 0.4; }
    col.set(c, o * 3); rel[o] = r;
  }
  // Bleed colour past the seams so filtering never picks up the background.
  for (let it = 0; it < 6; it++) { const add: number[] = []; for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (hit[o]) continue; for (const q of [o - 1, o + 1, o - W, o + W]) if (hit[q]) { add.push(o, q); break; } } for (let i = 0; i < add.length; i += 2) { const [o, q] = [add[i], add[i + 1]]; hit[o] = 1; col.copyWithin(o * 3, q * 3, q * 3 + 3); rel[o] = rel[q]; } }
  for (let o = 0; o < W * W; o++) { const g = hit[o] ? [col[o * 3], col[o * 3 + 1], col[o * 3 + 2]] : p.tone; for (let k = 0; k < 3; k++) { const l = clamp(g[k]); out[o * 4 + k] = Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)); } out[o * 4 + 3] = Math.round(255 * clamp(hit[o] ? rel[o] : 0.5, 0.05, 1)); }
  return new Uint8Array(await sharp(out, { raw: { width: W, height: W, channels: 4 } }).webp({ quality: 84, alphaQuality: 70, effort: 5, exact: true }).toBuffer());
}
