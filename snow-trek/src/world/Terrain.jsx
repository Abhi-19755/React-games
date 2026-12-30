// Ground drawn as a quadtree of patches: fine near the camera, coarse far away.
// One draw call; the vertex shader reads the height map (the approach Terrain3D
// uses for Godot, here with CDLOD morphing instead of clipmap rings).
import { useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { world } from './data.js';
import { RES } from '../shared/map.js';
import { terrainMaterial, finishTerrain, farMaterial, farFix } from './materials.js';

const LEVELS = 11, MAX = 1100;
function minMax() {
  const levels = [], H = world.H;
  for (let l = 0; l < LEVELS; l++) {
    const n = 1024 >> l, lo = new Float32Array(n * n), hi = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let a = Infinity, b = -Infinity;
      if (l === 0) { for (let y = Math.max(0, j * 2 - 1); y <= Math.min(RES - 1, j * 2 + 3); y++) for (let x = Math.max(0, i * 2 - 1); x <= Math.min(RES - 1, i * 2 + 3); x++) { const h = H[(y * RES + x) * 2]; if (h < a) a = h; if (h > b) b = h; } a -= 1.4; b += 1.4; }
      else { const p = levels[l - 1], m = n * 2; for (const q of [j * 2 * m + i * 2, j * 2 * m + i * 2 + 1, (j * 2 + 1) * m + i * 2, (j * 2 + 1) * m + i * 2 + 1]) { a = Math.min(a, p.lo[q]); b = Math.max(b, p.hi[q]); } }
      lo[j * n + i] = a; hi[j * n + i] = b;
    }
    levels.push({ n, lo, hi });
  }
  return levels;
}

export function Terrain() {
  const { mesh, update } = useMemo(() => {
    const LEAF = world.map.size / 1024, HALF = world.map.half, RANGE = Array.from({ length: LEVELS }, (_, l) => LEAF * 2.9 * 2 ** l);
    const grid = new THREE.PlaneGeometry(1, 1, 32, 32).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
    const geo = new THREE.InstancedBufferGeometry(); geo.index = grid.index; geo.setAttribute('position', grid.attributes.position); geo.setAttribute('normal', grid.attributes.normal);
    const patch = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aPatch', patch);
    const m = new THREE.Mesh(geo, finishTerrain(terrainMaterial())); m.frustumCulled = false; m.receiveShadow = true;
    const tree = minMax(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3(); let count = 0;
    const visit = (l, i, j, cam) => {
      const s = LEAF * 2 ** l, t = tree[l], q = j * t.n + i;
      box.min.set(i * s - HALF, t.lo[q], j * s - HALF); box.max.set((i + 1) * s - HALF, t.hi[q], (j + 1) * s - HALF);
      if (!fr.intersectsBox(box)) return;
      if (l > 0 && box.distanceToPoint(cam) < RANGE[l - 1]) { for (let k = 0; k < 4; k++) visit(l - 1, i * 2 + (k & 1), j * 2 + (k >> 1), cam); return; }
      if (count < MAX) patch.array.set([box.min.x, box.min.z, s, l === LEVELS - 1 ? 1e9 : RANGE[l]], 4 * count++);
    };
    return { mesh: m, update: (camera) => { count = 0; pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); visit(LEVELS - 1, 0, 0, camera.position); geo.instanceCount = count; patch.needsUpdate = true; } };
  }, []);
  useFrame(({ camera }) => { camera.updateMatrixWorld(); update(camera); }, -1);
  return <primitive object={mesh} />;
}

/** The ranges beyond the map edge. */
export function FarMountains() {
  const mesh = useMemo(() => {
    const { map } = world, A = 480, R = 46, r0 = map.half * 0.97, r1 = map.half * 3.2, pos = [], idx = [];
    for (let r = 0; r <= R; r++) { const rad = r0 * (r1 / r0) ** (r / R); for (let a = 0; a <= A; a++) {
      const t = (a / A) * Math.PI * 2, x = Math.cos(t) * rad, z = Math.sin(t) * rad, e = Math.max(Math.abs(x), Math.abs(z)); pos.push(x, map.height(x, z) - (e < map.half - 20 ? 260 : e < map.half + 60 ? 6 : 0), z);
      if (r && a) { const b = r * (A + 1) + a, c = b - A - 1; idx.push(c - 1, c, b, c - 1, b, b - 1); }
    } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, farFix(farMaterial())); m.frustumCulled = false; return m;
  }, []);
  return <primitive object={mesh} />;
}
