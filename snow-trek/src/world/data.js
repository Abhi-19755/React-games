// The generated world, and the question everything asks: how high is the ground here?
import * as THREE from 'three';
import { makeMap, RES } from '../shared/map.js';
import { hash12 } from '../vendor/cpuNoise.js';
import { U, makeNoise } from './materials.js';

export const DN = 256, DCELL = 3, DAMP = 2.6; // small relief: a repeating 768 m tile, up to 2.6 m high
export const world = { map: null };

let detail;
function makeDetail() {
  if (detail) return detail; const h = new Float32Array(DN * DN);
  const tile = (x, y, f, s) => { const X = (x / DN) * f, Y = (y / DN) * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (p, q) => hash12((p % f) + s, (q % f) + s * 1.7); return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) h[y * DN + x] = (tile(x, y, 24, 5) - 0.5) * 0.62 + (tile(x, y, 52, 19) - 0.5) * 0.28 + (tile(x, y, 110, 37) - 0.5) * 0.10;
  const px = new Uint16Array(DN * DN * 4), half = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) { const at = (a, b) => h[((b + DN) % DN) * DN + ((a + DN) % DN)], q = (y * DN + x) * 4; px[q] = half(h[y * DN + x]); px[q + 1] = half((at(x + 1, y) - at(x - 1, y)) / (2 * DCELL)); px[q + 2] = half((at(x, y + 1) - at(x, y - 1)) / (2 * DCELL)); px[q + 3] = half(1); }
  const t = new THREE.DataTexture(px, DN, DN, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  const f = new THREE.DataTexture(h, DN, DN, THREE.RedFormat, THREE.FloatType); f.wrapS = f.wrapT = THREE.RepeatWrapping; f.needsUpdate = true;
  return (detail = { h, tex: t, raw: f });
}

/** Generate the world for (km, seed). onProgress gets 0..1. */
export async function buildWorld(km, seed, onProgress = () => {}) {
  if (world.map?.km === km && world.map.seed === seed) return world;
  const map = makeMap(km, seed), D = makeDetail(), n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1)), H = new Float32Array(RES * RES * 2); let rows = 0;
  const run = (msg, transfer) => new Promise((ok, no) => { const w = new Worker(new URL('./gen.worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { if (data.rows) { rows += data.rows; onProgress((rows / RES) * 0.72); } else { w.terminate(); ok(data); } }; w.onerror = (e) => { w.terminate(); no(new Error(e.message || 'The world could not be generated.')); }; w.postMessage({ km, seed, ...msg }, transfer || []); });
  await Promise.all(Array.from({ length: n }, (_, k) => run({ job: 'rows', from: Math.floor((k * RES) / n), to: Math.floor(((k + 1) * RES) / n) }).then((r) => H.set(r.data, r.from * RES * 2))));
  onProgress(0.74); const copy = H.slice(), L = await run({ job: 'light', H: copy }, [copy.buffer]); onProgress(0.94);
  const step = map.size / (RES - 1), nor = new Uint16Array(RES * RES * 2), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0, q = 0; j < RES; j++) for (let i = 0; i < RES; i++, q++) { const l = i ? q - 1 : q, r = i < RES - 1 ? q + 1 : q, t = j ? q - RES : q, b = j < RES - 1 ? q + RES : q, x = (H[l * 2] - H[r * 2]) / (2 * step), z = (H[t * 2] - H[b * 2]) / (2 * step), k = 1 / Math.sqrt(x * x + z * z + 1); nor[q * 2] = half(x * k); nor[q * 2 + 1] = half(z * k); }
  const tex = (data, size, format, type, mip) => { const t = new THREE.DataTexture(data, size, size, format, type); const lin = type !== THREE.FloatType; t.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : t.magFilter; t.generateMipmaps = !!mip; if (mip) t.anisotropy = 4; t.needsUpdate = true; return t; };
  for (const k of ['uHeight', 'uNormalMap2', 'uLight', 'uMask']) U[k].value?.dispose();
  U.uHeight.value = tex(H, RES, THREE.RGFormat, THREE.FloatType); U.uNormalMap2.value = tex(nor, RES, THREE.RGFormat, THREE.HalfFloatType, true); U.uLight.value = tex(L.light, 1024, THREE.RGBAFormat, THREE.UnsignedByteType); U.uMask.value = tex(L.mask, 1024, THREE.RGBAFormat, THREE.UnsignedByteType, true);
  U.uNoise.value ??= makeNoise(); U.uDetail.value = D.tex; U.uDetailRaw.value = D.raw; U.uSize.value = map.size;
  Object.assign(world, { map, H, light: L.light, woods: L.mask, detail: D.h, step }); return world;
}

// quadratic B-spline: smooth ground from coarse samples; the vertex shader does the same sum
const w3 = (t) => [0.5 * (1 - t) * (1 - t), 0.75 - (t - 0.5) * (t - 0.5), 0.5 * t * t];
export function heightAt(x, z) {
  const { H, step, map, detail: D } = world, gx = (x + map.half) / step + 0.5, gz = (z + map.half) / step + 0.5, i = Math.floor(gx), j = Math.floor(gz), a = w3(gx - i), b = w3(gz - j); let h = 0, s = 0;
  for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) { const q = (Math.min(RES - 1, Math.max(0, j - 1 + v)) * RES + Math.min(RES - 1, Math.max(0, i - 1 + u))) * 2, w = a[u] * b[v]; h += H[q] * w; s += H[q + 1] * w; }
  if (s < 0.004) return h;
  const dx = x / DCELL + 0.5, dz = z / DCELL + 0.5, k = Math.floor(dx), l = Math.floor(dz), c = w3(dx - k), d = w3(dz - l); let e = 0; const m = (n) => ((n % DN) + DN) % DN;
  for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) e += D[m(l - 1 + v) * DN + m(k - 1 + u)] * c[u] * d[v];
  return h + e * DAMP * s;
}
