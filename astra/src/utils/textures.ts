import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, type Texture, UnsignedByteType } from 'three';
import { seeded } from '../shared/random';

/** Periodic gradient noise, so every texture made from it tiles without a seam. */
function tiling(seed: number) {
  const r = seeded(seed), table = Float32Array.from({ length: 4096 }, () => r() * Math.PI * 2);
  return (x: number, y: number, period: number) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const g = (i: number, j: number, dx: number, dy: number) => { const a = table[((((X + i) % period) + period) % period * 57 + (((Y + j) % period) + period) % period * 131) & 4095]; return Math.cos(a) * dx + Math.sin(a) * dy; };
    const a = g(0, 0, fx, fy), b = g(1, 0, fx - 1, fy), c = g(0, 1, fx, fy - 1), d = g(1, 1, fx - 1, fy - 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
  };
}
/** Packs a height field into one texture: normal in RG, height in B, cavity (ambient occlusion) in A. */
function pack(size: number, height: Float32Array, strength: number): DataTexture {
  const out = new Uint8Array(size * size * 4), h = (x: number, y: number) => height[((x + size) % size) + ((y + size) % size) * size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const nx = (h(x - 1, y) - h(x + 1, y)) * strength, ny = (h(x, y - 1) - h(x, y + 1)) * strength, l = Math.hypot(nx, ny, 1), i = (x + y * size) * 4, c = h(x, y), around = (h(x - 4, y) + h(x + 4, y) + h(x, y - 4) + h(x, y + 4)) / 4;
    out[i] = (nx / l) * 127 + 128; out[i + 1] = (ny / l) * 127 + 128; out[i + 2] = Math.max(0, Math.min(255, c * 255)); out[i + 3] = Math.max(40, Math.min(255, 255 - Math.max(0, around - c) * 1500));
  }
  const t = new DataTexture(out, size, size, RGBAFormat, UnsignedByteType); return finish(t);
}
const finish = <T extends Texture>(t: T, srgb = false): T => { t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.needsUpdate = true; return t; };
const cache = new Map<string, Texture>();
const once = (key: string, make: () => Texture) => { let t = cache.get(key); if (!t) cache.set(key, (t = make())); return t; };
const field = (size: number, f: (u: number, v: number) => number) => { const h = new Float32Array(size * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[x + y * size] = f(x / size, y / size); return h; };

/** Cracked rock: ridges with fine grain. */
export const rockTexture = () => once('rock', () => { const n = tiling(5); return pack(512, field(512, (u, v) => { let h = 0, a = 0.5, p = 5; for (let i = 0; i < 6; i++) { h += a * (1 - Math.abs(n(u * p + 0.3 * n(u * 4, v * 4, 4), v * p, p)) * 1.8); a *= 0.52; p *= 2; } return h * 0.72 - 0.06; }), 7); });
/** Soil and turf: soft lumps and small stones. */
export const soilTexture = () => once('soil', () => { const n = tiling(23); return pack(512, field(512, (u, v) => { let h = 0.5, a = 0.24, p = 8; for (let i = 0; i < 5; i++) { h += a * n(u * p, v * p, p); a *= 0.62; p *= 2; } const s = n(u * 40, v * 40, 40); return h + Math.max(0, s - 0.35) * 0.35; }), 6); });
/** Fitted stone blocks with worn edges and chisel marks. One tile is four courses high. */
export const masonryTexture = () => once('masonry', () => {
  const n = tiling(71), rand = seeded(9), rows = 4, cuts = Array.from({ length: rows }, () => { const c = [0]; while (c[c.length - 1] < 0.82) c.push(c[c.length - 1] + 0.2 + rand() * 0.2); c.push(1); return c; }), tone = Array.from({ length: 64 }, () => rand()), shift = Array.from({ length: rows }, () => rand());
  return pack(512, field(512, (u, v) => { const row = Math.floor(v * rows), fv = v * rows - row, c = cuts[row], x = (u + shift[row]) % 1; let k = 0; while (k < c.length - 2 && x > c[k + 1]) k++; const du = Math.min(x - c[k], c[k + 1] - x) * rows, dv = Math.min(fv, 1 - fv), wob = 0.012 * n(u * 24, v * 24, 24), edge = Math.min(1, Math.max(0, (Math.min(du, dv) + wob - 0.016) / 0.06)), grain = 0.5 * n(u * 20, v * 20, 20) + 0.3 * n(u * 64, v * 64, 64) + 0.2 * n(u * 128, v * 128, 128); return edge * (0.6 + 0.16 * tone[(row * 7 + k * 13) & 63] + 0.12 * grain) + 0.12; }), 5);
});
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) throw new Error('2D canvas is not available'); return [c, g] as const; };

/** A spray of leaves with alpha, for foliage cards. */
export const leafTexture = (kind: 'leaf' | 'needle') => once(`leaf-${kind}`, () => {
  const [c, g] = canvas(256, 256), r = seeded(kind === 'leaf' ? 3 : 4); g.translate(128, 128);
  const count = kind === 'leaf' ? 120 : 210;
  for (let i = 0; i < count; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 104, l = 55 + r() * 45, s = kind === 'leaf' ? 1 : 0; g.save(); if (s) { g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(a + (r() - 0.5) * 1.6); } else { g.translate((r() - 0.5) * 40, (i / count) * 230 - 115); g.rotate((r() < 0.5 ? 0.5 : Math.PI - 0.5) + (r() - 0.5) * 0.5); } g.fillStyle = `hsl(0 0% ${l}%)`; g.beginPath(); if (s) g.ellipse(0, 0, 17 + r() * 8, 7 + r() * 3, 0, 0, 7); else g.ellipse(36, 0, 44 * (0.5 + 0.5 * (i / count)), 2.4, 0, 0, 7); g.fill(); g.restore(); }
  return finish(new CanvasTexture(c), true);
});

/** Real Sanskrit words for the elements and virtues the realms are built on. */
const WORDS = ['अग्नि', 'वायु', 'पृथ्वी', 'जल', 'आकाश', 'वज्र', 'धर्म', 'सत्य', 'तेजस्', 'शक्ति', 'प्राण', 'वीर्य'];
export const DEVANAGARI = '"Tiro Devanagari Sanskrit", "Nirmala UI", "Noto Serif Devanagari", serif';
/** A vertical inscription, white on black, used as a glow mask. */
export const inscriptionTexture = () => once('inscription', () => { const [c, g] = canvas(256, 1024); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 1024); g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `84px ${DEVANAGARI}`; for (let i = 0; i < 6; i++) { g.fillText(WORDS[i], 128, 130 + i * 152); g.lineWidth = 3; if (i) { g.beginPath(); g.moveTo(70, 54 + i * 152); g.lineTo(186, 54 + i * 152); g.stroke(); } } g.lineWidth = 6; g.strokeRect(24, 24, 208, 976); return finish(new CanvasTexture(c)); });

/** A yantra: lotus petals, interlocked triangles and a ring of script. White on transparent. */
export function drawYantra(g: CanvasRenderingContext2D, R: number, line: number) {
  const ring = (r: number, w = line) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); };
  const petals = (n: number, r0: number, r1: number) => { g.lineWidth = line; for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * Math.PI * 2); const w = (Math.PI * r0) / n; g.beginPath(); g.moveTo(-w, r0); g.quadraticCurveTo(-w * 1.5, (r0 + r1) / 2, 0, r1); g.quadraticCurveTo(w * 1.5, (r0 + r1) / 2, w, r0); g.stroke(); g.beginPath(); g.moveTo(0, r0 + (r1 - r0) * 0.15); g.lineTo(0, r0 + (r1 - r0) * 0.6); g.stroke(); g.restore(); } };
  const triangle = (r: number, up: boolean) => { g.lineWidth = line; g.beginPath(); for (let i = 0; i < 4; i++) { const a = (i / 3) * Math.PI * 2 + (up ? -Math.PI / 2 : Math.PI / 2); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); };
  ring(R * 0.985, line * 2); ring(R * 0.95); ring(R * 0.82); ring(R * 0.8); petals(24, R * 0.62, R * 0.79); ring(R * 0.61, line * 1.6); petals(12, R * 0.44, R * 0.6); ring(R * 0.43); ring(R * 0.41);
  for (const r of [0.4, 0.31, 0.22, 0.13]) { triangle(R * r, true); triangle(R * r * 0.92, false); } ring(R * 0.05, line * 2);
  g.font = `${R * 0.085}px ${DEVANAGARI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 24; i++) { g.save(); g.rotate((i / 24) * Math.PI * 2); g.translate(0, -R * 0.885); g.rotate(Math.PI); g.fillText(WORDS[i % WORDS.length], 0, 0); g.restore(); }
}
export const yantraTexture = () => once('yantra', () => { const [c, g] = canvas(1024, 1024); g.translate(512, 512); g.strokeStyle = g.fillStyle = '#fff'; drawYantra(g, 505, 4); const t = finish(new CanvasTexture(c)); return t; });
/** The stage floor: rings of worn paving with the yantra carved through it. R is stone tone, G carving, B joints. */
export const stageTexture = () => once('stage', () => {
  const S = 2048, [c, g] = canvas(S, S), r = seeded(12); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2);
  for (let i = 0, a = 40; a < S / 2; i++, a += 62 + (i % 3) * 14) { const w = 62 + (i % 3) * 14, n = Math.max(6, Math.round((a * Math.PI * 2) / 118)), off = r() * 6; for (let k = 0; k < n; k++) { const t0 = off + (k / n) * Math.PI * 2, t1 = off + ((k + 1) / n) * Math.PI * 2, gap = 2.6 / a, tone = Math.floor(105 + r() * 95); g.fillStyle = `rgb(${tone},0,0)`; g.beginPath(); g.arc(0, 0, a + w - 3, t0 + gap, t1 - gap); g.arc(0, 0, a, t1 - gap, t0 + gap, true); g.fill(); } }
  g.fillStyle = 'rgb(150,0,0)'; g.beginPath(); g.arc(0, 0, 37, 0, 7); g.fill(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = g.fillStyle = 'rgb(0,255,0)'; drawYantra(g, S * 0.4, 5); return finish(new CanvasTexture(c));
});
/** Smooth cloud-like noise for skies, water and effects. R low, G medium, B high frequency. */
export const cloudTexture = () => once('cloud', () => { const n = tiling(41), S = 256, out = new Uint8Array(S * S * 4), f = (u: number, v: number, p0: number, oct: number) => { let h = 0, a = 0.5, p = p0; for (let i = 0; i < oct; i++) { h += a * n(u * p, v * p, p); a *= 0.5; p *= 2; } return Math.max(0, Math.min(255, (h * 0.75 + 0.5) * 255)); }; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (x + y * S) * 4, u = x / S, v = y / S; out[i] = f(u, v, 4, 6); out[i + 1] = f(u + 0.37, v + 0.11, 8, 5); out[i + 2] = f(u + 0.71, v + 0.53, 24, 3); out[i + 3] = 255; } return finish(new DataTexture(out, S, S, RGBAFormat, UnsignedByteType)); });
export const disposeTextures = () => { cache.forEach((t) => t.dispose()); cache.clear(); };
