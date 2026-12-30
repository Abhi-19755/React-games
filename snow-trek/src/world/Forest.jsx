// Snow-laden pines and boulders. Close trees are real geometry, distant ones are
// pictures of the same trees taken once at start-up.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { useFrame, useThree } from '@react-three/fiber';
import { world, heightAt } from './data.js';
import { rng, smooth } from '../shared/map.js';
import { shadeByWorld, rockMaterial } from './materials.js';
import { boulder } from './build.js';
import { QUALITY, useGame } from '../store.js';

const TALL = 9;
function random(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }

function branchTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = random(91);
  g.lineCap = 'round';
  const twig = (x, y, a, L, snow) => {
    const n = Math.floor(L / 2.3);
    for (let i = 0; i < n; i++) { const t = i / n, px = x + Math.cos(a) * L * t, py = y + Math.sin(a) * L * t; for (const side of [-1, 1]) {
      const b = a + side * (0.75 + r() * 0.35), l = (9 + r() * 5) * (1 - t * 0.55), v = r();
      g.strokeStyle = snow ? `rgba(${232 + v * 20},${239 + v * 14},250,${0.75 + v * 0.25})` : `rgb(${22 + v * 24},${44 + v * 34},${36 + v * 22})`; g.lineWidth = snow ? 2.6 + v * 1.6 : 1.7;
      if (snow && r() < 0.60) continue; const k = snow ? 0.62 : 1; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * l * k, py + Math.sin(b) * l * k); g.stroke();
    } }
  };
  for (const snow of [false, true]) { // the stem runs up the middle, root at the bottom
    for (let i = 0; i < 13; i++) { const t = i / 13, y = S - 10 - t * (S - 46), L = (1 - t * 0.72) * 98 + 8; for (const q of [-1, 1]) twig(S / 2, y, -Math.PI / 2 + q * (0.95 - t * 0.25), L * (0.85 + r() * 0.2), snow); }
    twig(S / 2, S - 4, -Math.PI / 2, S - 26, snow);
    if (!snow) { g.strokeStyle = '#33261f'; g.lineWidth = 5; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, 40); g.stroke(); }
  }
  g.fillStyle = '#4a382c'; g.fillRect(0, S - 16, 16, 16); // bark
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function pineGeometry(seed) {
  const r = random(seed), parts = [];
  const tint = (g, f) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const c = f(i); a.set(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const trunk = new THREE.CylinderGeometry(0.02, 0.17, TALL * 0.95, 7, 1).translate(0, TALL * 0.475, 0); const uv = trunk.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.028, 0.028); // bark corner of the texture
  parts.push(tint(trunk, () => [1.1, 0.95, 0.9]));
  const whorls = 21;
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1), y = 0.9 + t * (TALL - 1.25), reach = (2.05 * Math.pow(1 - t, 0.8) + 0.30) * (0.88 + r() * 0.24), n = t > 0.85 ? 4 : t > 0.5 ? 5 : 6, off = r() * 6.28;
    for (let b = 0; b < n; b++) {
      const lift = (r() - 0.5) * 0.42;
      const a = off + (b / n) * 6.283 + (r() - 0.5) * 0.35, L = reach * (0.8 + r() * 0.35), W = L * 0.86 + 0.12, droop = 0.36 + 0.42 * (1 - t) + r() * 0.22;
      const g = new THREE.PlaneGeometry(1, 1, 2, 3), p = g.attributes.position, nm = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const s = p.getX(i), k = u.getY(i), x = s * W, out = k * L, yy = y + lift + 0.10 * L * k - droop * L * k * k * 0.95 - Math.abs(s) * W * 0.30, ca = Math.cos(a), sa = Math.sin(a), X = ca * out - sa * x, Z = sa * out + ca * x;
        p.setXYZ(i, X, yy, Z); const h = Math.hypot(X, Z) + 0.001, N = new THREE.Vector3((X / h) * 0.75, 0.75, (Z / h) * 0.75).normalize(); nm.setXYZ(i, N.x, N.y, N.z);
      }
      const v = 0.86 + r() * 0.2; parts.push(tint(g, (i) => { const o = 0.50 + 0.55 * u.getY(i); return [v * o, v * o, v * o]; }));
    }
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

const SOFT = (m) => { // leaves light the same from both sides; undersides are darker
  const f = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { f(s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')).replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb *= 0.62;'); };
  return m;
};

function snapshots(gl, geos, map) { // side views of the pines, side by side
  const W = 256, Hh = 512, rt = new THREE.WebGLRenderTarget(W * 3, Hh, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-2.6, 2.6, TALL + 0.4, -0.1, 0.1, 20); cam.position.z = 10;
  const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide, fog: false }); const m = new THREE.Mesh(geos[0], mat); sc.add(m);
  const old = gl.getRenderTarget(), col = gl.getClearColor(new THREE.Color()), al = gl.getClearAlpha(), auto = gl.autoClear; gl.autoClear = false;
  gl.setRenderTarget(rt); gl.setClearColor(new THREE.Color(0.30, 0.36, 0.38), 0); gl.clear();
  geos.forEach((g, i) => { m.geometry = g; rt.viewport.set(W * i, 0, W, Hh); gl.setRenderTarget(rt); gl.render(sc, cam); });
  rt.viewport.set(0, 0, W * 3, Hh); gl.setRenderTarget(old); gl.setClearColor(col, al); gl.autoClear = auto; mat.dispose(); return rt.texture;
}

// ---- trees and rocks are made in 96 m squares around the player, always the same for the same seed
const CH = 96, store = new Map();
function chunk(i, j) {
  const k = i * 65536 + j; let c = store.get(k); if (c) return c;
  const { map } = world, r = rng((map.seed + 1) * 374761 + i * 668265 + j * 974634), trees = [], rocks = [];
  const ok = (x, z, d) => !map.clear(x, z) && map.ice(x, z) < 0.05 && trees.every((t) => Math.hypot(t[0] - x, t[2] - z) > d) && rocks.every((t) => Math.hypot(t[0] - x, t[2] - z) > d);
  const slope = (x, z) => Math.hypot(heightAt(x + 2, z) - heightAt(x - 2, z), heightAt(x, z + 2) - heightAt(x, z - 2)) / 4;
  for (let n = 0; n < 62; n++) { const x = (i + r()) * CH, z = (j + r()) * CH, p = r(), s = 0.6 + 0.8 * r() ** 1.3, yaw = r() * 6.283, v = Math.floor(r() * 3); if (Math.max(Math.abs(x), Math.abs(z)) > map.half - 60 || p > map.forest(x, z) * 0.95 + 0.012 || !ok(x, z, 2.6 + 1.8 * s) || p > 1 - smooth(0.5, 0.85, slope(x, z))) continue; trees.push([x, heightAt(x, z) - 0.2, z, s, yaw, v]); }
  for (let n = 0; n < 9; n++) { const x = (i + r()) * CH, z = (j + r()) * CH, p = r(), s = 0.35 + 2.6 * r() ** 4, yaw = r() * 6.283, v = Math.floor(r() * 3); if (Math.max(Math.abs(x), Math.abs(z)) > map.half - 60 || !ok(x, z, 1.5 + s) || p > 0.2 + 0.6 * smooth(0.3, 0.9, slope(x, z))) continue; rocks.push([x, heightAt(x, z) - s * 0.22, z, s, yaw, v]); }
  c = { trees, rocks }; store.set(k, c); return c;
}
/** Push a walker (radius r) out of trunks and boulders. */
export function collide(p, r) {
  const a = Math.floor(p.x / CH), b = Math.floor(p.z / CH);
  for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const c = store.get(i * 65536 + j); if (!c) continue;
    for (const [list, k] of [[c.trees, 0.24], [c.rocks, 0.98]]) for (const t of list) { const R = r + k * t[3], dx = p.x - t[0], dz = p.z - t[2], d = Math.hypot(dx, dz); if (d < R && d > 1e-4) { p.x = t[0] + (dx / d) * R; p.z = t[2] + (dz / d) * R; } } }
}

export function Forest() {
  const gl = useThree((s) => s.gl), quality = useGame((s) => s.quality);
  const f = useMemo(() => {
    store.clear(); const map = branchTexture(), geos = [3, 17, 58].map(pineGeometry), pic = snapshots(gl, geos, map), group = new THREE.Group(), NEAR = 420, FAR = 3600, ROCK = 900;
    const near = SOFT(shadeByWorld(new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.95 }), { sway: 0.35, key: 'pine' }));
    const far = SOFT(shadeByWorld(new THREE.MeshStandardMaterial({ map: pic, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1 }), { sway: 0.2, key: 'pinefar' }));
    const depth = new THREE.MeshDepthMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide });
    const card = (v) => mergeGeometries([0, 1, 2].map((k) => { const g = new THREE.PlaneGeometry(5.2, TALL + 0.5).translate(0, TALL / 2 + 0.15, 0).rotateY((k * Math.PI) / 3); const u = g.attributes.uv, N = g.attributes.normal, P = g.attributes.position; for (let i = 0; i < u.count; i++) { u.setX(i, (u.getX(i) + v) / 3); const q = new THREE.Vector3(P.getX(i), 2.4, P.getZ(i)).normalize(); N.setXYZ(i, q.x, q.y, q.z); } return g; }));
    const add = (g, m, n, shadow) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = o.receiveShadow = shadow; o.frustumCulled = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(o); return o; };
    const nearM = geos.map((g) => { const m = add(g, near, NEAR, true); m.customDepthMaterial = depth; return m; }), farM = geos.map((_, v) => add(card(v), far, FAR, false)), rm = rockMaterial(), rockM = [2, 3, 4].map((s) => add(boulder(s), rm, ROCK, true));
    const write = (arr, o, t, flat) => { const c = Math.cos(t[4]) * t[3], s = Math.sin(t[4]) * t[3]; arr.set([c, 0, -s, 0, 0, t[3] * flat, 0, 0, s, 0, c, 0, t[0], t[1], t[2], 1], o * 16); };
    const last = new THREE.Vector3(1e9, 0, 0); let lastQ = null, missing = false;
    const place = (cam, Q) => {
      if (last.distanceTo(cam) < 6 && lastQ === Q && !missing) return; const first = lastQ === null || last.distanceTo(cam) > 300; last.copy(cam); lastQ = Q; missing = false;
      const R = Q.view, a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], ci = Math.floor(cam.x / CH), cj = Math.floor(cam.z / CH), n = Math.ceil(R / CH); let budget = first ? 1e9 : 7;
      for (let ring = 0; ring <= n; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring || Math.hypot(i, j) * CH > R) continue; const key = (ci + i) * 65536 + cj + j; if (!store.has(key)) { if (budget-- <= 0) { missing = true; continue; } } const k = chunk(ci + i, cj + j);
        for (const t of k.trees) { const d = (t[0] - cam.x) ** 2 + (t[1] - cam.y) ** 2 + (t[2] - cam.z) ** 2, v = t[5]; if (d < Q.trees * Q.trees && a[v] < NEAR) write(nearM[v].instanceMatrix.array, a[v]++, t, 1); else if (b[v] < FAR) write(farM[v].instanceMatrix.array, b[v]++, t, 1); }
        if (ring < 4) for (const t of k.rocks) if (c[t[5]] < ROCK) write(rockM[t[5]].instanceMatrix.array, c[t[5]]++, t, 1);
      }
      for (let v = 0; v < 3; v++) for (const [m, k] of [[nearM[v], a[v]], [farM[v], b[v]], [rockM[v], c[v]]]) { m.count = k; m.instanceMatrix.needsUpdate = true; }
      if (store.size > 1500) for (const k of store.keys()) { const i = Math.round(k / 65536), j = k - i * 65536; if (Math.hypot(i - ci, j - cj) * CH > R * 1.6) store.delete(k); }
    };
    return { group, place };
  }, [gl]);
  useFrame(({ camera }) => f.place(camera.position, QUALITY[quality]), -1);
  useEffect(() => () => f.group.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); }), [f]);
  return <primitive object={f.group} />;
}
