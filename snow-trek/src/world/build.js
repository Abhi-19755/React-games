// Small kit for building props from coloured primitives, merged into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
let s = 7; export const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
export class Kit {
  parts = [];
  add(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s: sc = [1, 1, 1], vary = 0.08, flat = true } = {}) {
    let g = geo.index && flat ? geo.toNonIndexed() : geo.clone(); if (!flat && g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv'); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...sc)));
    if (flat) g.computeVertexNormals();
    const c = new THREE.Color(color), k = 1 + (rnd() - 0.5) * 2 * vary, n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r * k, c.g * k, c.b * k], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.parts.push(g); return this;
  }
  box(w, h, d, color, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  cyl(a, b, h, color, o, seg = 7) { return this.add(new THREE.CylinderGeometry(a, b, h, seg), color, { flat: false, ...o }); }
  /** round bar between two points */
  bar(a, b, rad, color, seg = 5) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.cyl(rad, rad, L, color, { p: A.add(B).multiplyScalar(0.5).toArray(), r: [e.x, e.y, e.z] }, seg);
  }
  geo() { return mergeGeometries(this.parts); }
}
/** Lumpy boulder. */
export function boulder(seed, detail = 3, flat = 0.72) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
  const pl = Array.from({ length: 11 }, (_, i) => { const a = Math.sin(seed * 12.9 + i * 78.2) * 43758.5, b = Math.sin(seed * 39.3 + i * 11.1) * 24634.6, f = (n) => n - Math.floor(n); return new THREE.Vector4(f(a) * 2 - 1, f(b) * 2 - 1, f(a * 7) * 2 - 1, 0.62 + f(b * 5) * 0.3); }).map((q) => { const l = Math.hypot(q.x, q.y, q.z); return new THREE.Vector4(q.x / l, q.y / l, q.z / l, q.w); });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    for (const q of pl) { const d = v.x * q.x + v.y * q.y + v.z * q.z; if (d > q.w) { const k = (d - q.w) * 0.92; v.x -= q.x * k; v.y -= q.y * k; v.z -= q.z * k; } }
    const w = 1 + 0.05 * Math.sin(v.x * 7 + seed) * Math.sin(v.z * 8 + v.y * 5); p.setXYZ(i, v.x * w * 1.15, v.y * w * flat, v.z * w);
  }
  g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}
