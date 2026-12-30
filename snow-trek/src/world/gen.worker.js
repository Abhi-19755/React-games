// Builds pieces of the world off the main thread.
import { makeMap, RES, SUN, smooth } from '../shared/map.js';
let map;
onmessage = ({ data: m }) => {
  if (!map || map.km !== m.km || map.seed !== m.seed) map = makeMap(m.km, m.seed);
  const S = map.size, half = S / 2, step = S / (RES - 1);
  if (m.job === 'rows') {
    const out = new Float32Array(RES * (m.to - m.from) * 2), v = [0, 0];
    for (let j = m.from, q = 0; j < m.to; j++) { for (let i = 0; i < RES; i++, q += 2) { map.sample(i * step - half, j * step - half, v); out[q] = v[0]; out[q + 1] = v[1]; } if ((j - m.from) % 32 === 31) postMessage({ rows: 32 }); }
    postMessage({ done: 'rows', from: m.from, data: out }, [out.buffer]);
  } else if (m.job === 'light') { // sun shadows, sky occlusion, forest cover, ice; 1024 x 1024
    const M = 1024, H = m.H, light = new Uint8Array(M * M * 4), mask = new Uint8Array(M * M * 4), [sx, sy, sz] = SUN, sh = Math.hypot(sx, sz), tan = sy / sh, ux = sx / sh, uz = sz / sh;
    const at = (x, z) => { const fx = Math.min(RES - 1.001, Math.max(0, (x + half) / step)), fz = Math.min(RES - 1.001, Math.max(0, (z + half) / step)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, q = (j * RES + i) * 2; return (H[q] * (1 - u) + H[q + 2] * u) * (1 - v) + (H[q + RES * 2] * (1 - u) + H[q + RES * 2 + 2] * u) * v; };
    const dirs = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]), cell = S / M;
    for (let j = 0, o = 0; j < M; j++) for (let i = 0; i < M; i++, o += 4) {
      const x = (i + 0.5) * cell - half, z = (j + 0.5) * cell - half, y = at(x, z) + 1.5; let hz = -1;
      for (let d = 14; d < 2600; d += Math.max(12, d * 0.045)) { const t = (at(x + ux * d, z + uz * d) - y) / d; if (t > hz) hz = t; }
      let ao = 0; for (const [a, b] of dirs) { let t = 0; for (let d = 18; d < 500; d *= 1.9) t = Math.max(t, (at(x + a * d, z + b * d) - y) / d); ao += 1 - t / Math.hypot(1, t); }
      light[o] = 255 * (1 - smooth(tan - 0.05, tan + 0.03, hz)); light[o + 1] = (255 * ao) / 8; light[o + 2] = 255; light[o + 3] = 255;
      mask[o] = 0; mask[o + 1] = 255 * map.ice(x, z); mask[o + 2] = 255 * map.forest(x, z); mask[o + 3] = 255;
    }
    postMessage({ done: 'light', light, mask }, [light.buffer, mask.buffer]);
  }
};
