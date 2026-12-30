import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { AnimationMixer, BufferGeometry, type Camera, DynamicDrawUsage, Euler, Float32BufferAttribute, Frustum, Group, InstancedMesh, type Material, Matrix4, Quaternion, SkinnedMesh, Sphere, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assets } from '../core/AssetManager';
import type { RealmLand } from '../realms';
import { architectureMaterial, foliageMaterial } from '../shaders/stone';
import { perf } from '../utils/perf';
import { asStone, propMesh } from './PropGeometry';
import { PROPS, type PropKind } from './propLayout';

/** Freezes a guardian in its stance, five times life size, for the realm's statues. */
export function statueGeometry(): BufferGeometry {
  const model = clone(assets.character('guardian').scene), mixer = new AnimationMixer(model), clip = assets.clips('gadha').find((c) => c.name === 'gadha_idle'); if (clip) { mixer.clipAction(clip).play(); mixer.setTime(0.4); } model.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [], v = new Vector3(); model.traverse((o) => { if (!(o instanceof SkinnedMesh)) return; const src = o.geometry, n = src.attributes.position.count, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.position, i); o.applyBoneTransform(i, v); v.toArray(pos, i * 3); } const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(src.index); parts.push(g); });
  mixer.stopAllAction(); const g = mergeGeometries(parts.map((p) => p.toNonIndexed())); if (!g) throw new Error('Statue could not be built'); g.scale(4.6, 4.6, 4.6).translate(0, 2.2, 0); g.computeVertexNormals(); return asStone(g);
}
interface Layer { mesh: InstancedMesh; near: number; far: number }
interface Batch { kind: PropKind; matrices: Matrix4[]; spheres: Sphere[]; index: number[]; layers: Layer[] }

/** All props of a realm as instanced meshes. A few times a second each batch keeps only what is near enough and in view. */
class PropField {
  readonly group = new Group(); readonly hidden = new Set<number>(); readonly flames: { x: number; y: number; z: number; size: number; prop: number }[] = [];
  private readonly batches: Batch[] = []; private readonly frustum = new Frustum(); private readonly m = new Matrix4(); private readonly eye = new Vector3(); private readonly last = new Matrix4(); private clock = 0; private readonly owned: BufferGeometry[] = []; private readonly materials: Material[];
  constructor(r: RealmLand, range: number, shadows: boolean) {
    const stone = architectureMaterial(r.realm), leaf = foliageMaterial(r.realm, 'leaf'), needle = foliageMaterial(r.realm, 'needle'); this.materials = [stone, leaf, needle]; const byKind = new Map<PropKind, number[]>(); r.props.forEach((p, i) => { const l = byKind.get(p.kind); if (l) l.push(i); else byKind.set(p.kind, [i]); });
    for (const [kind, index] of byKind) {
      const mesh = propMesh(kind), far = PROPS[kind].far * range, lod = mesh.lod ? mesh.lod * range : far, layers: Layer[] = [];
      const add = (g: BufferGeometry | undefined, mat: Material, a: number, b: number, cast: boolean) => { if (!g) return; const i = new InstancedMesh(g, mat, index.length); i.instanceMatrix.setUsage(DynamicDrawUsage); i.castShadow = cast && shadows; i.receiveShadow = true; i.frustumCulled = false; i.count = 0; this.group.add(i); layers.push({ mesh: i, near: a, far: b }); };
      add(mesh.solid, stone, 0, mesh.solidFar ? lod : far, true); add(mesh.solidFar, stone, lod, far, true); add(mesh.foliage, mesh.leaf === 'needle' ? needle : leaf, 0, mesh.foliageFar ? lod : far, true); add(mesh.foliageFar, mesh.leaf === 'needle' ? needle : leaf, lod, far, false);
      if (kind === 'statue') { const g = statueGeometry(); this.owned.push(g); add(g, stone, 0, far, true); }
      const matrices = index.map((i) => { const p = r.props[i]; return new Matrix4().compose(new Vector3(p.x, p.y, p.z), new Quaternion().setFromEuler(new Euler(p.tilt ?? 0, p.yaw, (p.tilt ?? 0) * 0.6, 'YXZ')), new Vector3(p.scale, p.scale, p.scale)); }), box = new Sphere(), base = (mesh.solid ?? mesh.foliage)?.boundingSphere ?? new Sphere(new Vector3(), PROPS[kind].radius);
      this.batches.push({ kind, matrices, index, layers, spheres: matrices.map((m) => { box.copy(base); if (kind === 'statue') box.set(new Vector3(0, 6, 0), 8); else if (mesh.foliage) box.radius = Math.max(box.radius, 5); return box.clone().applyMatrix4(m); }) });
      if (mesh.flame) index.forEach((i) => { const p = r.props[i]; this.flames.push({ x: p.x, y: p.y + mesh.flame![0] * p.scale, z: p.z, size: mesh.flame![1] * p.scale, prop: i }); });
    }
  }
  update(camera: Camera, force = false) {
    // Skip the work entirely while the view is still.
    if (!force && ++this.clock % 4 !== 0) return; this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (!force && this.m.equals(this.last)) return; this.last.copy(this.m); this.frustum.setFromProjectionMatrix(this.m); this.eye.setFromMatrixPosition(camera.matrixWorld); let shown = 0;
    // Things just outside the view still cast shadows into it, so near props are kept regardless.
    for (const b of this.batches) { const n = b.layers.map(() => 0); for (let i = 0; i < b.matrices.length; i++) { const s = b.spheres[i], d = s.center.distanceTo(this.eye) - s.radius; if (this.hidden.has(b.index[i]) || (d > 34 && !this.frustum.intersectsSphere(s))) continue; b.layers.forEach((l, k) => { if (d >= l.near && d < l.far) { l.mesh.setMatrixAt(n[k]++, b.matrices[i]); shown++; } }); } b.layers.forEach((l, k) => { l.mesh.count = n[k]; l.mesh.visible = n[k] > 0; l.mesh.instanceMatrix.clearUpdateRanges(); l.mesh.instanceMatrix.addUpdateRange(0, n[k] * 16); l.mesh.instanceMatrix.needsUpdate = true; }); } perf.props = shown;
  }
  dispose() { for (const b of this.batches) for (const l of b.layers) l.mesh.dispose(); this.owned.forEach((g) => g.dispose()); this.materials.forEach((m) => m.dispose()); this.group.clear(); }
}
export type { PropField };
export function Props({ land, range, shadows, onReady }: { land: RealmLand; range: number; shadows: boolean; onReady(f: PropField): void }) {
  const field = useMemo(() => new PropField(land, range, shadows), [land, range, shadows]);
  useEffect(() => { onReady(field); return () => field.dispose(); }, [field, onReady]); useFrame(({ camera }) => field.update(camera));
  return <primitive object={field.group} />;
}
