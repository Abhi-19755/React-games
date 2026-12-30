import { NodeIO, type Node } from '@gltf-transform/core';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONES, PARENT, type Bone, type Joints } from '../rig';

/** Universal Animation Library bones that drive ours. */
const SOURCE: Record<Bone, string> = {
  Hips: 'hips', Spine: 'spine.001', Spine1: 'spine.002', Spine2: 'spine.003', Neck: 'neck', Head: 'head',
  LeftShoulder: 'shoulder.L', LeftArm: 'upper_arm.L', LeftForeArm: 'forearm.L', LeftHand: 'hand.L',
  RightShoulder: 'shoulder.R', RightArm: 'upper_arm.R', RightForeArm: 'forearm.R', RightHand: 'hand.R',
  LeftUpLeg: 'thigh.L', LeftLeg: 'shin.L', LeftFoot: 'foot.L', LeftToeBase: 'toe.L',
  RightUpLeg: 'thigh.R', RightLeg: 'shin.R', RightFoot: 'foot.R', RightToeBase: 'toe.R',
};
const NEXT: Partial<Record<Bone, Bone>> = {
  LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot',
};
export interface Motion { duration: number; at(seconds: number): { local: Map<Bone, Quaternion>; hips: Vector3 } }

/** Plays clips from Quaternius' Universal Animation Library (CC0) on our skeleton. */
export async function loadMotions(file: string, j: Joints) {
  const doc = await new NodeIO().read(file), nodes = new Map<string, Node>();
  for (const n of doc.getRoot().listNodes()) nodes.set(n.getName().replace('DEF-', ''), n);
  const parent = new Map<Node, Node>();
  for (const n of doc.getRoot().listNodes()) for (const c of n.listChildren()) parent.set(c, n);
  const skin = doc.getRoot().listSkins()[0], ibm = skin.getInverseBindMatrices()!.getArray()!, restWorld = new Map<Bone, Quaternion>(), restPos = new Map<Bone, Vector3>();
  const joints = skin.listJoints();
  for (const b of BONES) {
    const i = joints.indexOf(nodes.get(SOURCE[b])!);
    const m = new Matrix4().fromArray(Array.from(ibm.slice(i * 16, i * 16 + 16))).invert(), q = new Quaternion(), p = new Vector3();
    m.decompose(p, q, new Vector3()); restWorld.set(b, q); restPos.set(b, p);
  }
  // Rotates our rest limb onto theirs, so an A-pose arm can follow a T-pose arm.
  const align = new Map<Bone, Quaternion>();
  for (const b of BONES) {
    const like = b.endsWith('Hand') ? (b.replace('Hand', 'ForeArm') as Bone) : b, next = NEXT[like], q = new Quaternion();
    if (next) q.setFromUnitVectors(new Vector3(...j[next]).sub(new Vector3(...j[like])).normalize(), restPos.get(next)!.clone().sub(restPos.get(like)!).normalize());
    align.set(b, q);
  }
  const scale = j.Hips[1] / restPos.get('Hips')!.y;

  return (name: string): Motion => {
    const anim = doc.getRoot().listAnimations().find((a) => a.getName() === name);
    if (!anim) throw new Error(`No motion called "${name}"`);
    const tracks = new Map<Node, Partial<Record<string, { t: Float32Array; v: Float32Array; n: number }>>>();
    let duration = 0;
    for (const c of anim.listChannels()) {
      const s = c.getSampler()!, t = s.getInput()!.getArray() as Float32Array, v = s.getOutput()!.getArray() as Float32Array, node = c.getTargetNode()!;
      duration = Math.max(duration, t[t.length - 1]);
      tracks.set(node, { ...tracks.get(node), [c.getTargetPath()!]: { t, v, n: v.length / t.length } });
    }
    const local = (n: Node, time: number) => {
      const read = (path: string, base: number[]) => {
        const k = tracks.get(n)?.[path];
        if (!k) return base;
        let i = 0; while (i < k.t.length - 2 && k.t[i + 1] < time) i++;
        const u = k.t.length < 2 ? 0 : Math.min(1, Math.max(0, (time - k.t[i]) / (k.t[i + 1] - k.t[i] || 1))), a = Array.from(k.v.slice(i * k.n, i * k.n + k.n)), b = k.t.length < 2 ? a : Array.from(k.v.slice((i + 1) * k.n, (i + 2) * k.n));
        if (k.n === 4) return new Quaternion().fromArray(a).slerp(new Quaternion().fromArray(b), u).toArray();
        return a.map((x, q) => x + (b[q] - x) * u);
      };
      return new Matrix4().compose(new Vector3(...read('translation', n.getTranslation()) as [number, number, number]), new Quaternion().fromArray(read('rotation', n.getRotation())), new Vector3(...n.getScale()));
    };
    const at = (time: number) => {
      const cache = new Map<Node, Matrix4>();
      const world = (n: Node): Matrix4 => { let m = cache.get(n); if (!m) { m = local(n, time); const p = parent.get(n); if (p) m.premultiply(world(p)); cache.set(n, m); } return m; };
      const ours = new Map<Bone, Quaternion>(), hips = new Vector3();
      for (const b of BONES) {
        const q = new Quaternion(), p = new Vector3(); world(nodes.get(SOURCE[b])!).decompose(p, q, new Vector3());
        ours.set(b, q.multiply(restWorld.get(b)!.clone().invert()).multiply(align.get(b)!));
        if (b === 'Hips') hips.set((p.x - restPos.get(b)!.x) * scale, (p.y - restPos.get(b)!.y) * scale + j.Hips[1], (p.z - restPos.get(b)!.z) * scale);
      }
      const out = new Map<Bone, Quaternion>();
      for (const b of BONES) { const p = PARENT[b]; out.set(b, p ? ours.get(p)!.clone().invert().multiply(ours.get(b)!) : ours.get(b)!); }
      return { local: out, hips };
    };
    return { duration, at };
  };
}
