// Everything people or monsters left on the mountain, put where the map says.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Kit, boulder, rnd } from './build.js';
import { world, heightAt } from './data.js';
import { shadeByWorld, U } from './materials.js';
import { live } from '../store.js';

const WOOD = '#6b4a33', DARK = '#3d2b20', ROPE = '#a08a68', SNOW = '#e9f0f8', STEEL = '#59616b';
const mats = {}; const propMat = (top = true) => (mats[top] ??= shadeByWorld(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { snowTop: top ? 0.35 : 0, key: 'prop' }));

function tent(k, x, z, yaw, main, trim) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (a, b, d) => [x + a * c + d * s, b, z - a * s + d * c];
  const dome = (r, h, l, color, dy = 0) => k.add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), color, { p: P(0, dy, 0), r: [0, yaw, 0], s: [r, h, l], flat: true, vary: 0.03 });
  dome(1.55, 1.45, 2.0, main, -0.05); dome(1.66, 0.42, 2.12, trim, -0.06);
  for (const [off, w] of [[0, 1], [1, 0.87], [-1, 0.87]]) { let last = null; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI, q = P(Math.cos(a) * 1.57 * w, Math.sin(a) * 1.48 * w - 0.05, off); if (last) k.bar(last, q, 0.022, '#d9d4c4', 4); last = q; } }
  k.add(new THREE.CircleGeometry(0.62, 14, 0, Math.PI), '#20242c', { p: P(0, 0.02, 1.93), r: [-0.42, yaw, 0], s: [1, 1.55, 1] });
}
const fire = (k) => { for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; k.add(boulder(i + 3, 1), '#55535a', { p: [Math.cos(a) * 0.72, 0.06, Math.sin(a) * 0.72], s: [0.2, 0.17, 0.18], flat: false }); } for (let i = 0; i < 5; i++) { const a = i * 1.26; k.bar([Math.cos(a) * 0.5, 0.05, Math.sin(a) * 0.5], [Math.cos(a) * -0.06, 0.45, Math.sin(a) * -0.06], 0.055, '#241a15', 6); } };
const crate = (k, x, y, z, a, c = '#7a5a3a') => { k.box(0.78, 0.52, 0.54, c, { p: [x, y + 0.26, z], r: [0, a, 0] }); for (const h of [0.12, 0.40]) k.box(0.82, 0.06, 0.58, DARK, { p: [x, y + h, z], r: [0, a, 0] }); };

const BUILD = {
  camp() { const k = new Kit(); tent(k, -6.5, -2.5, 0.75, '#d9581c', '#b23f12'); tent(k, -5.5, 5, 1.7, '#d99a1c', '#b87a10'); tent(k, 5.5, 7.5, 3.7, '#2b6f8f', '#1d5570'); fire(k); k.bar([-2.1, 0.18, 1.6], [-0.3, 0.18, 2.5], 0.2, WOOD, 9); k.bar([1.9, 0.18, 1.5], [2.3, 0.18, -0.7], 0.2, WOOD, 9); crate(k, -2.6, 0, -4.6, 0.2); crate(k, -1.75, 0, -4.9, -0.15, '#86643f'); crate(k, -2.2, 0.55, -4.7, 0.5, '#6e5034');
    for (let i = 0; i < 4; i++) k.box(0.09, 1.75, 0.025, ['#b02a22', '#b02a22', '#2a5f86', '#2a5f86'][i], { p: [7.6 + i * 0.22, 0.75, 1.5 + (i % 2) * 0.12], r: [0.09, 0.3, 0.05 * (i - 1.5)] }); return k.geo(); },
  tent() { const k = new Kit(); tent(k, -3.6, -1.2, 1.2, '#8d8f6a', '#6c6e4e'); fire(k); crate(k, 1.8, 0, -1.9, 0.6, '#5f4a34'); k.bar([-0.9, 0.17, 2.0], [0.9, 0.17, 2.1], 0.19, WOOD, 9); return k.geo(); },
  hut() {
    const k = new Kit(), W = 6.4, D = 4.6, H = 2.5;
    const wall = (len, place, hole) => { for (let r = 0; r < 9; r++) { let u = -len / 2 - rnd() * 0.3; while (u < len / 2) { const w = 0.42 + rnd() * 0.5, c = u + w / 2, y = r * (H / 9) + H / 18; if (!hole?.(c, y)) { const q = place(Math.max(-len / 2 + 0.1, Math.min(len / 2 - 0.1, c))); k.box(w * 0.97, (H / 9) * 0.95, 0.46 + rnd() * 0.09, ['#6d6c70', '#7b7672', '#5d5f66', '#83796f'][Math.floor(rnd() * 4)], { p: [q[0], y, q[1]], r: [0, q[2] + (rnd() - 0.5) * 0.05, 0], vary: 0.14 }); } u += w; } } };
    const door = (c, y) => Math.abs(c + 1.2) < 0.62 && y < 2.0, win = (c, y) => Math.abs(c - 1.3) < 0.55 && y > 0.9 && y < 1.75;
    wall(W, (u) => [u, D / 2, 0], (c, y) => door(c, y) || win(c, y)); wall(W, (u) => [u, -D / 2, 0]); wall(D, (u) => [W / 2, u, Math.PI / 2]); wall(D, (u) => [-W / 2, u, Math.PI / 2]);
    k.box(W - 0.3, H, D - 0.3, '#2b2624', { p: [0, H / 2 - 0.05, 0] }); k.box(1.0, 1.95, 0.1, WOOD, { p: [-1.2, 0.98, D / 2 + 0.12] }); for (const i of [-0.33, 0, 0.33]) k.box(0.02, 1.9, 0.12, DARK, { p: [-1.2 + i, 0.98, D / 2 + 0.13] }); k.box(1.5, 0.2, 0.62, WOOD, { p: [-1.2, 2.08, D / 2] }); k.box(1.4, 0.16, 0.62, WOOD, { p: [1.3, 1.82, D / 2] });
    for (const i of [-0.5, 0, 0.5]) k.box(0.07, 0.85, 0.12, DARK, { p: [1.3 + i, 1.32, D / 2 + 0.1] }); k.box(1.1, 0.07, 0.12, DARK, { p: [1.3, 1.32, D / 2 + 0.1] });
    const rise = 1.75, half = D / 2 + 0.55, pitch = Math.atan2(rise, half), L = Math.hypot(rise, half), gable = new THREE.Shape([new THREE.Vector2(-D / 2 - 0.1, 0), new THREE.Vector2(D / 2 + 0.1, 0), new THREE.Vector2(0, rise * 0.86)]);
    for (const e of [-1, 1]) { k.add(new THREE.ExtrudeGeometry(gable, { depth: 0.3, bevelEnabled: false }), WOOD, { p: [e * (W / 2 - 0.05) - 0.15, H, 0], r: [0, Math.PI / 2, 0] }); k.box(W + 1.2, 0.14, L, DARK, { p: [0, H + rise / 2 - 0.02, (e * half) / 2], r: [e * pitch, 0, 0] }); k.box(W + 1.35, 0.42, L + 0.12, SNOW, { p: [0, H + rise / 2 + 0.27, (e * half) / 2], r: [e * pitch, 0, 0], vary: 0 }); }
    k.cyl(0.24, 0.24, W + 1.35, SNOW, { p: [0, H + rise + 0.32, 0], r: [0, 0, Math.PI / 2], vary: 0 }, 10); k.box(0.75, 1.9, 0.75, '#6d6c70', { p: [1.9, H + rise + 0.1, -0.7] }); crate(k, -2.9, 0, D / 2 + 0.8, 0.2); return k.geo();
  },
  beacon() { const k = new Kit(), T = 15, at = (i, h) => { const r = 1.5 * (1 - h / T) + 0.22, a = (i * Math.PI) / 2 + Math.PI / 4; return [Math.cos(a) * r, h, Math.sin(a) * r]; }; for (let i = 0; i < 4; i++) { k.bar(at(i, -0.3), at(i, T), 0.075, STEEL, 6); for (let h = 0; h < T - 1; h += 2.1) { k.bar(at(i, h), at(i + 1, Math.min(T, h + 2.1)), 0.035, STEEL, 4); k.bar(at(i, h), at(i + 1, h), 0.035, STEEL, 4); } } k.bar([0, T, 0], [0, T + 3, 0], 0.05, '#b8372a', 6);
    k.add(new THREE.SphereGeometry(1.0, 18, 6, 0, 6.283, 0, 0.95).scale(1, 0.9, 1), '#c9ced3', { p: [0, 8.6, 0.55], r: [-1.35, 0, 0], flat: false, vary: 0.02 }); k.bar([0, 8.7, 0], [0, 8.75, 1.9], 0.05, STEEL, 6); k.bar([0, 8.7, 0.1], [0.55, 7.9, 0.2], 0.05, STEEL, 5); k.box(1.15, 1.5, 0.6, '#3f5a4b', { p: [0, 0.8, 2.15] }); k.box(0.95, 0.75, 0.06, '#20262a', { p: [0, 1.0, 2.47] }); for (let i = 0; i < 5; i++) k.box(0.09, 0.09, 0.05, ['#c9402b', '#d9a521', '#c9ced3'][i % 3], { p: [-0.32 + i * 0.16, 0.45, 2.47] }); k.box(1.25, 0.1, 0.72, SNOW, { p: [0, 1.6, 2.15], vary: 0 }); return k.geo(); },
  cache() { const k = new Kit(); crate(k, 0, -0.05, 0, 0.3, '#4d6a4a'); crate(k, 0.95, -0.1, 0.25, -0.4, '#5f4a34'); k.bar([-0.6, -0.2, -0.3], [-0.6, 1.9, -0.3], 0.03, DARK, 5); k.box(0.42, 0.28, 0.02, '#c9402b', { p: [-0.38, 1.72, -0.3] }); return k.geo(); },
  lair() { const k = new Kit(); for (let i = 0; i < 17; i++) { const a = (i / 17) * 5.2 + 0.5, r = 8.5 + rnd() * 2.5, h = 2.5 + rnd() * 5; k.add(new THREE.ConeGeometry(0.5 + h * 0.13, h, 5), ['#8fb9cf', '#a9cddd', '#6f9fb9'][i % 3], { p: [Math.cos(a) * r, h / 2 - 0.4, Math.sin(a) * r], r: [Math.sin(a) * -0.35 + rnd() * 0.2, rnd() * 3, Math.cos(a) * 0.35] }); } for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = 2 + rnd() * 4; k.bar([Math.cos(a) * r, 0.08, Math.sin(a) * r], [Math.cos(a) * r + rnd() - 0.5, 0.12 + rnd() * 0.3, Math.sin(a) * r + rnd() - 0.5], 0.05, '#d8d0bb', 5); } return k.geo(); },
  exit() { const k = new Kit(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.cyl(0.1, 0.1, 0.35, '#e2572b', { p: [Math.cos(a) * 9, 0.12, Math.sin(a) * 9] }, 8); } k.box(0.5, 0.06, 4.4, '#e2572b', { p: [-1.4, 0.03, 0] }); k.box(0.5, 0.06, 4.4, '#e2572b', { p: [1.4, 0.03, 0] }); k.box(2.4, 0.06, 0.5, '#e2572b', { p: [0, 0.03, 0] }); return k.geo(); },
};
// round walls you bump into: [x, z, radius] in the site's own directions
const SOLID = { camp: [[-6.5, -2.5, 1.7], [-5.5, 5, 1.7], [5.5, 7.5, 1.7], [0, 0, 0.8], [-2.2, -4.7, 0.9]], tent: [[-3.6, -1.2, 1.7], [0, 0, 0.8]], hut: [[-1.7, 0, 2.6], [1.7, 0, 2.6]], beacon: [[0, 0, 1.45], [0, 2.1, 0.6]], cache: [[0.4, 0.1, 0.8]], lair: [], exit: [] };
let solids = [];
export function bump(p, r) { for (const [x, z, R] of solids) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), k = R + r; if (d < k && d > 1e-4) { p.x = x + (dx / d) * k; p.z = z + (dz / d) * k; } } }

const billboard = (tall) => `varying vec2 v; void main(){ v = uv; vec4 c = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); vec3 u = mat3(viewMatrix) * vec3(0.0,1.0,0.0); c.xyz += vec3(position.x * ${tall ? '7.0' : '0.95'},0.0,0.0) + u * position.y * ${tall ? '46.0' : '1.35'}; gl_Position = projectionMatrix * c; }`;
const flameMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: billboard(false), fragmentShader: 'varying vec2 v; uniform float uTime; uniform sampler2D uNoise; void main(){ float n = texture2D(uNoise, vec2(v.x * 0.35, v.y * 0.28 - uTime * 0.55)).r; float x = (v.x - 0.5) * 2.0 + (n - 0.5) * 1.3 * v.y; float w = 0.72 * pow(1.0 - v.y, 0.8); float f = smoothstep(w, w * 0.25, abs(x)) * smoothstep(0.0, 0.10, v.y) * smoothstep(0.98, 0.45, v.y + (n - 0.5) * 0.7); gl_FragColor = vec4(mix(vec3(3.2,0.7,0.10), vec3(4.6,2.6,0.8), f * (1.0 - v.y)) * f, f); }' });
const smokeMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: billboard(true), fragmentShader: 'varying vec2 v; uniform float uTime; uniform sampler2D uNoise; void main(){ float n = texture2D(uNoise, vec2(v.x * 0.22, v.y * 0.5 - uTime * 0.07)).r; float x = (v.x - 0.5) * 2.0 + (n - 0.5) * 1.5 * v.y; float w = 0.12 + 0.75 * v.y; float a = smoothstep(w, w * 0.2, abs(x)) * smoothstep(1.0, 0.3, v.y) * smoothstep(0.25, 0.62, n + 0.12) * 0.9; gl_FragColor = vec4(mix(vec3(0.05,0.55,0.16), vec3(0.45,0.85,0.5), n), a); }' });

function helicopter() {
  const k = new Kit(), c = '#c2472b'; k.add(new THREE.SphereGeometry(1, 16, 12), c, { s: [1.25, 1.25, 2.5], p: [0, 1.9, 0], flat: false, vary: 0 }); k.add(new THREE.SphereGeometry(1, 14, 10), '#1d2a35', { s: [1.05, 0.9, 1.1], p: [0, 2.1, -1.6], flat: false, vary: 0 }); k.bar([0, 2.3, 2], [0, 2.8, 7], 0.26, c, 8); k.box(0.12, 1.5, 0.8, '#e9e4d8', { p: [0, 3.4, 7] }); k.box(1.8, 0.08, 0.5, c, { p: [0, 2.8, 6.4] }); k.bar([0, 3, 0], [0, 3.6, 0], 0.12, STEEL); for (const s of [-1, 1]) { k.bar([s * 1.1, 0.12, -2], [s * 1.1, 0.12, 2.2], 0.07, STEEL); for (const z of [-0.9, 1]) k.bar([s * 1.1, 0.12, z], [s * 0.7, 1.1, z], 0.05, STEEL); }
  const g = new THREE.Group(), body = new THREE.Mesh(k.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })), r = new Kit(); for (let i = 0; i < 2; i++) r.box(9.6, 0.05, 0.36, '#2a2d31', { r: [0, (i * Math.PI) / 2, 0] }); const rotor = new THREE.Mesh(r.geo(), body.material); rotor.position.y = 3.65; body.castShadow = true; g.add(body, rotor); g.userData.rotor = rotor; return g;
}

export function Places() {
  const s = useMemo(() => {
    const g = new THREE.Group(), geo = {}, items = [], fm = flameMat(), quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), bulb = new THREE.SphereGeometry(0.22, 10, 8), win = new THREE.PlaneGeometry(1.05, 0.82).translate(1.3, 1.32, 2.33), winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.6) }); solids = [];
    for (const p of world.map.sites) {
      const y = heightAt(p.x, p.z), o = new THREE.Group(); o.position.set(p.x, y - 0.06, p.z); o.rotation.y = p.rot; const m = new THREE.Mesh((geo[p.type] ??= BUILD[p.type]()), propMat(p.type !== 'exit')); m.castShadow = m.receiveShadow = true; o.add(m);
      const c = Math.cos(p.rot), n = Math.sin(p.rot); for (const [a, b, r] of SOLID[p.type]) solids.push([p.x + a * c + b * n, p.z - a * n + b * c, r]);
      const it = { p, o, reach: p.type === 'beacon' ? 5000 : 1400 }; if (p.type === 'camp' || p.type === 'tent') { const f = new THREE.Mesh(quad, fm); f.position.y = 0.12; o.add(f); it.fire = [p.x, y + 0.9, p.z]; }
      if (p.type === 'hut') { o.add(new THREE.Mesh(win, winMat)); it.fire = [p.x + 1.3 * c + 3.4 * n, y + 1.4, p.z - 1.3 * n + 3.4 * c]; } if (p.type === 'beacon') { it.lamp = new THREE.Mesh(bulb, new THREE.MeshBasicMaterial({ color: 'red', fog: false })); it.lamp.position.y = 18.1; o.add(it.lamp); }
      g.add(o); items.push(it);
    }
    const exit = items.find((i) => i.p.type === 'exit'), smoke = new THREE.Mesh(quad, smokeMat()), heli = helicopter(); smoke.position.set(6, 0, 6); smoke.visible = heli.visible = false; smoke.frustumCulled = false; exit.o.add(smoke, heli);
    const lights = [0, 1].map(() => { const l = new THREE.PointLight('#ff9142', 0, 17, 2); g.add(l); return l; });
    const bagK = new Kit(); bagK.add(new THREE.SphereGeometry(0.2, 10, 8), '#b5562c', { s: [1, 0.85, 1], p: [0, 0.16, 0], flat: false }); bagK.cyl(0.05, 0.09, 0.12, ROPE, { p: [0, 0.36, 0] }); const bags = new THREE.InstancedMesh(bagK.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: '#ff7a2c', emissiveIntensity: 0.25 }), 60); bags.count = 0; bags.frustumCulled = false; g.add(bags);
    return { g, items, exit, smoke, heli, lights, bags };
  }, []);
  const m4 = useRef(new THREE.Matrix4());
  useFrame(({ camera, clock }) => {
    const c = camera.position, t = clock.elapsedTime, v = live.view, fires = [];
    for (const i of s.items) { const d = Math.hypot(i.p.x - c.x, i.p.z - c.z); i.o.visible = d < i.reach; if (i.fire && d < 90) fires.push([d, i.fire]); if (i.lamp) { const done = (v?.b.find((b) => b[0] === i.p.id)?.[1] || 0) >= 1, on = done || (t * 0.7 + i.p.id) % 1 < 0.45; i.lamp.material.color.setRGB(...(done ? [0.4, 5, 1] : on ? [7, 0.5, 0.3] : [0.25, 0.02, 0.02])); i.lamp.scale.setScalar(Math.max(1, d / 170)); } }
    fires.sort((a, b) => a[0] - b[0]); s.lights.forEach((l, k) => { const f = fires[k]; l.intensity = f ? 24 + 6 * Math.sin(t * 11 + k) + 5 * Math.sin(t * 17.3) : 0; if (f) l.position.set(...f[1]); });
    const e = v?.exit; s.smoke.visible = e !== null && e !== undefined; s.heli.visible = s.smoke.visible && e < 14; if (s.heli.visible) { s.heli.position.y = Math.max(0, e) ** 1.4 * 1.8; s.heli.userData.rotor.rotation.y = t * 28; }
    const D = v?.drops || []; s.bags.count = Math.min(60, D.length); D.slice(0, 60).forEach((d, k) => s.bags.setMatrixAt(k, m4.current.makeRotationY(d.id).setPosition(d.x, heightAt(d.x, d.z), d.z))); s.bags.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={s.g} />;
}
