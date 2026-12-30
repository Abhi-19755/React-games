import { Document, NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Matrix4 } from 'three';
import type { Clip } from './clips';
import { gradient, surfaceNets } from './mesher';
import type { Recipe } from './recipe';
import { BONES, makeJoints, PARENT, skinner, type Bone } from './rig';
import { sub, union, type V3 } from './sdf';

/** Quarter-millimetre steps. Invisible, and the trailing zeros compress well. */
const grid = (v: number) => Math.round(v * 4096) / 4096;

/** Sculpts, skins, animates and writes one fighter. Pass no clips for a mesh that borrows its animation from another file. */
export async function forge(r: Recipe, file: string, clips: Clip[]) {
  await MeshoptSimplifier.ready;
  const j = makeJoints(r.proportions), doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(r.id);
  doc.getRoot().getAsset().generator = 'elemental arena forge';
  const armature = doc.createNode('Armature'); scene.addChild(armature);
  const nodes = {} as Record<Bone, Node>;
  for (const b of BONES) {
    const par = PARENT[b], n = doc.createNode(`mixamorig:${b}`).setTranslation(par ? sub(j[b], j[par]) : j[b]);
    nodes[b] = n; (par ? nodes[par] : armature).addChild(n);
  }
  const ibm = new Float32Array(BONES.flatMap((b) => new Matrix4().makeTranslation(-j[b][0], -j[b][1], -j[b][2]).toArray()));
  const skin = doc.createSkin('skin').setSkeleton(nodes.Hips).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buffer));
  BONES.forEach((b) => skin.addJoint(nodes[b]));

  const everything = union(...r.parts.map((p) => p.sdf)), mesh = doc.createMesh(r.id), far = doc.createMesh(`${r.id}-far`), n: V3 = [0, 0, 0];
  let tris = 0, farTris = 0;
  for (const part of r.parts) {
    const raw = part.mesh ?? surfaceNets(part.sdf, [-0.98, -0.04, -0.56], [0.98, 2.5, 0.5], part.cell ?? 0.008);
    // Drop faces buried under clothing or skin: nobody sees the inside of a breastplate.
    // Stones stay whole, since bending joints expose their tops.
    const keep: number[] = [], hidden = (i: number) => part.under ? part.under(raw.positions[i * 3], raw.positions[i * 3 + 1], raw.positions[i * 3 + 2]) < -0.003 : !part.mesh && part.name !== 'runes' && part.finish !== 'stone' && r.skin(raw.positions[i * 3], raw.positions[i * 3 + 1], raw.positions[i * 3 + 2]) < -0.009;
    for (let i = 0; i < raw.indices.length; i += 3) {
      const [a, b, c] = raw.indices.subarray(i, i + 3);
      if (!(hidden(a) && hidden(b) && hidden(c))) keep.push(a, b, c);
    }
    if (!keep.length) throw new Error(`${r.id}/${part.name} produced no geometry`);
    const reduce = (from: Uint32Array, share: number, error: number) => MeshoptSimplifier.simplify(from, raw.positions, 3, Math.ceil((from.length * share) / 3) * 3, error)[0];
    const near = part.mesh && (part.keep ?? 1) >= 1 ? new Uint32Array(keep) : reduce(new Uint32Array(keep), part.keep ?? 0.3, 0.004);
    // A second, coarser set of triangles over the same vertices is drawn when the fighter is far away.
    const distant = near.length > 300 ? reduce(new Uint32Array(near), 0.24, 0.02) : new Uint32Array(near);
    const index = new Uint32Array(near), [remap, unique] = MeshoptSimplifier.compactMesh(index); const coarse = Uint32Array.from(distant, (i) => remap[i]);
    const pos = new Float32Array(unique * 3), nor = new Float32Array(unique * 3), col = new Float32Array(unique * 3), tex = part.mesh?.uv ? new Float32Array(unique * 2) : null;
    const joints = new Uint8Array(unique * 4), weights = new Float32Array(unique * 4), weigh = part.weigh ?? skinner(j, part.bones);
    remap.forEach((to, from) => {
      if (to === 0xffffffff) return;
      const [x, y, z] = raw.positions.subarray(from * 3, from * 3 + 3);
      if (part.mesh) for (let k = 0; k < 3; k++) n[k] = part.mesh.normals[from * 3 + k]; else gradient(part.sdf, x, y, z, n);
      // Ambient occlusion from the field itself: how much nearer is other geometry than open space would be?
      let ao = 1;
      for (const [d, w] of [[0.015, 0.3], [0.04, 0.3], [0.1, 0.25]]) ao -= w * Math.max(0, 1 - Math.max(0, everything(x + n[0] * d, y + n[1] * d, z + n[2] * d)) / d);
      const t = part.tint?.(x, y, z, n) ?? [1, 1, 1];
      pos.set([grid(x), grid(y), grid(z)], to * 3); nor.set(n, to * 3); col.set(t.map((c) => Math.min(1, c * ao)), to * 3);
      if (tex) tex.set([part.mesh!.uv![from * 2], 1 - part.mesh!.uv![from * 2 + 1]], to * 2);
      if (part.mesh) { joints.set(part.mesh.joints.subarray(from * 4, from * 4 + 4), to * 4); weights.set(part.mesh.weights.subarray(from * 4, from * 4 + 4), to * 4); }
      else weigh(x, y, z).forEach(([b, w], i) => { joints[to * 4 + i] = b; weights[to * 4 + i] = w; });
    });
    if (process.env.PARTS) console.log(`  ${part.name.padEnd(10)} ${index.length / 3} ${coarse.length / 3}`);
    tris += index.length / 3; farTris += coarse.length / 3;
    const acc = (type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR', a: Float32Array | Uint8Array | Uint16Array | Uint32Array) => doc.createAccessor().setType(type).setArray(a as Float32Array<ArrayBuffer>).setBuffer(buffer);
    const mat = doc.createMaterial(part.name).setBaseColorFactor([...part.color, 1]).setMetallicFactor(part.metalness).setRoughnessFactor(part.roughness)
      .setEmissiveFactor(part.emissive ?? [0, 0, 0]).setExtras({ finish: part.finish });
    if (part.texture) { doc.createExtension(EXTTextureWebP).setRequired(true); mat.setBaseColorTexture(doc.createTexture(part.name).setImage(part.texture as Uint8Array<ArrayBuffer>).setMimeType('image/webp')); }
    const shared = { POSITION: acc('VEC3', pos), NORMAL: acc('VEC3', nor), COLOR_0: acc('VEC3', col), JOINTS_0: acc('VEC4', joints), WEIGHTS_0: acc('VEC4', weights), ...(tex ? { TEXCOORD_0: acc('VEC2', tex) } : {}) };
    for (const [target, list] of [[mesh, index], [far, coarse]] as const) {
      const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', unique < 65536 ? new Uint16Array(list) : list)); for (const [name, a] of Object.entries(shared)) prim.setAttribute(name, a); target.addPrimitive(prim);
    }
  }
  armature.addChild(doc.createNode('Body').setMesh(mesh).setSkin(skin)); armature.addChild(doc.createNode('BodyFar').setMesh(far).setSkin(skin));

  animate(doc, buffer, nodes, armature, clips);
  await write(doc, file);
  return { tris, farTris };
}

function animate(doc: Document, buffer: ReturnType<Document['createBuffer']>, nodes: Record<Bone, Node>, armature: Node, clips: Clip[]) {
  for (const c of clips) {
    const anim = doc.createAnimation(c.name), input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(c.times)).setBuffer(buffer);
    const track = (node: Node, path: 'rotation' | 'translation', data: number[]) => {
      const out = doc.createAccessor().setType(path === 'rotation' ? 'VEC4' : 'VEC3').setArray(new Float32Array(data)).setBuffer(buffer);
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(out).setInterpolation('LINEAR');
      anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler));
    };
    BONES.forEach((b) => track(nodes[b], 'rotation', c.rotations[b]));
    track(nodes.Hips, 'translation', c.hips);
  }
  if (clips.length) armature.setExtras({ clips: Object.fromEntries(clips.map((c) => [c.name, { loop: c.loop, speed: c.speed ?? 0 }])) });
}

async function write(doc: Document, file: string) {
  // Positions stay full precision: the client's surface shader reads them in metres.
  await MeshoptEncoder.ready;
  await doc.transform(dedup(), resample({ tolerance: 2e-4 }), prune({ keepExtras: true }), quantize({ pattern: /^(NORMAL|COLOR|WEIGHTS)(_\d)?$/, quantizeNormal: 10 }), reorder({ encoder: MeshoptEncoder, target: 'performance' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(file, doc);
}

/** Writes a skeleton with animation and no mesh. */
export async function forgeClips(proportions: Recipe['proportions'], file: string, clips: Clip[]) {
  const j = makeJoints(proportions), doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('clips');
  doc.getRoot().getAsset().generator = 'elemental arena forge';
  const armature = doc.createNode('Armature'); scene.addChild(armature);
  const nodes = {} as Record<Bone, Node>;
  for (const b of BONES) {
    const par = PARENT[b], n = doc.createNode(`mixamorig:${b}`).setTranslation(par ? sub(j[b], j[par]) : j[b]);
    nodes[b] = n; (par ? nodes[par] : armature).addChild(n);
  }
  animate(doc, buffer, nodes, armature, clips);
  await write(doc, file);
}
