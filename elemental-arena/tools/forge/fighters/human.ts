import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONES, type Bone, type Joints } from '../rig';
import { clamp, smoothstep, type Sdf, type V3 } from '../sdf';

/** A body described as amounts of MakeHuman shapes, for example `{ 'nose/nose-hump-incr': 0.4 }`. An `l-` or `r-` shape is applied to both sides. */
export interface Figure {
  sex: 'male' | 'female';
  /** 0 is a trained body, 1 is the most muscular the base mesh offers. */
  muscle: number;
  /** -1 lean, 0 average, 1 heavy. */
  weight: number;
  /** 0 young, 1 old. */
  age?: number;
  /** Mix of the three facial ancestries in the base mesh. */
  face?: { asian?: number; african?: number; caucasian?: number };
  shapes?: Record<string, number>;
  /** Overall thickness of limbs and torso. */
  bulk?: number;
}

type Span = [number, number];
interface Pack {
  vertices: Span; source: Span; uv: Span; quads: Span; bones: string[]; weightBone: Span; weight: Span;
  targets: Record<string, { i: Span; d: Span }>; joints: Record<string, number[]>; rig: Record<string, [string, string]>;
}
const raw = gunzipSync(readFileSync(fileURLToPath(new URL('../assets/human.bin.gz', import.meta.url)))), size = raw.readUInt32LE(0);
const pack = JSON.parse(raw.subarray(4, 4 + size).toString()) as Pack, body = raw.buffer.slice(raw.byteOffset + 4 + size, raw.byteOffset + raw.byteLength);
const f32 = ([o, n]: Span) => new Float32Array(body, o, n), u16 = ([o, n]: Span) => new Uint16Array(body, o, n);
const VERT = f32(pack.vertices), SOURCE = u16(pack.source), UV = f32(pack.uv), QUADS = u16(pack.quads), WB = new Uint8Array(body, ...pack.weightBone), WW = f32(pack.weight);

export interface Human {
  /** Unwelded by texture seam: position, uv and four bone weights per vertex. */
  positions: Float32Array; uv: Float32Array; indices: Uint32Array; joints: Uint8Array; weights: Float32Array; normals: Float32Array;
  /** Index of the welded vertex behind each vertex. */
  source: Uint16Array;
  eye: V3; eyeRadius: number;
  /** Distance to the finished body, for fitting clothes and armour. */
  sdf: Sdf;
  /** Weights of the nearest point of skin, so armour moves with the flesh under it. */
  follow(x: number, y: number, z: number, allowed?: Bone[]): [number, number][];
}

function shaped(f: Figure): Float32Array {
  const v = Float32Array.from(VERT);
  const add = (name: string, k: number) => {
    if (Math.abs(k) < 1e-4) return; const t = pack.targets[name];
    // The average body is the base mesh itself, so it has no shape of its own.
    if (!t && name.includes('universal')) return; if (!t) throw new Error(`No body shape called "${name}"`);
    const idx = u16(t.i), d = new Int16Array(body, t.d[0], t.d[1]);
    for (let n = 0; n < idx.length; n++) for (let a = 0; a < 3; a++) v[idx[n] * 3 + a] += (d[n * 3 + a] / 50000) * k;
  };
  const face = f.face ?? { caucasian: 1 }, sum = (face.asian ?? 0) + (face.african ?? 0) + (face.caucasian ?? 0), old = f.age ?? 0;
  for (const [age, ka] of [['young', 1 - old], ['old', old]] as const) {
    for (const r of ['asian', 'african', 'caucasian'] as const) add(`macrodetails/${r}-${f.sex}-${age}`, ka * ((face[r] ?? 0) / sum));
    for (const [m, km] of [['average', 1 - f.muscle], ['max', f.muscle]] as const) for (const [w, kw] of [['average', 1 - Math.abs(f.weight)], ['max', Math.max(0, f.weight)], ['min', Math.max(0, -f.weight)]] as const) add(`macrodetails/universal-${f.sex}-${age}-${m}muscle-${w}weight`, ka * km * kw);
  }
  add(`macrodetails/proportions/${f.sex}-young-maxmuscle-averageweight-idealproportions`, 0.5 * (1 - old));
  for (const [name, k] of Object.entries({ 'armslegs/hand-fingers-diameter-incr': 0.6, 'armslegs/hand-fingers-distance-decr': 0.8, ...f.shapes })) {
    const [dir, file] = name.split('/'), sided = pack.targets[`${dir}/l-${file}`];
    if (sided) { add(`${dir}/l-${file}`, k); add(`${dir}/r-${file}`, k); } else add(name, k);
  }
  return v;
}

const GROUP = (b: string): string => /^(upperarm)/.test(b) ? 'Arm' : /^lowerarm/.test(b) ? 'ForeArm' : /^(wrist|metacarpal)/.test(b) ? 'Hand' : /^finger/.test(b) ? b.slice(0, 9) : /^(clavicle|shoulder)/.test(b) ? 'Shoulder' : /^upperleg/.test(b) ? 'UpLeg' : /^lowerleg/.test(b) ? 'Leg' : /^foot/.test(b) ? 'Foot' : /^toe/.test(b) ? 'ToeBase' : /^(root|pelvis|spine|breast|neck)/.test(b) ? 'Torso' : 'Head';

/** Builds a body, closes its hands and stands it on the game's skeleton. */
export function human(f: Figure, j: Joints): Human {
  const v = shaped(f), bulk = f.bulk ?? 1, at = (name: string): Vector3 => {
    const ids = pack.joints[name], p = new Vector3(); for (const i of ids) p.add(new Vector3(v[i * 3], v[i * 3 + 1], v[i * 3 + 2])); return p.multiplyScalar(1 / ids.length);
  };
  const head = (b: string) => at(pack.rig[b][0]), tail = (b: string) => at(pack.rig[b][1]), J = (b: keyof Joints) => new Vector3(...j[b]);

  // Torso and head: a smooth map in height that lands each landmark on our joints.
  const hip = head('upperleg01.L'), neck = head('neck01'), skull = head('head'), arm = head('upperarm01.L');
  const spine = head('spine01'), scale = (j.Head[1] - j.LeftUpLeg[1]) / (skull.y - hip.y), headScale = scale * (f.sex === 'female' ? 0.99 : 1);
  const marks: [number, number, number, number, number][] = [ // source y, our y, source z, our z, width scale
    [hip.y, j.LeftUpLeg[1], hip.z, 0.0, scale * bulk], [spine.y, j.Spine2[1] + (spine.y - (neck.y + hip.y) / 2) * 0.1, spine.z, j.Spine2[2] - 0.02, (j.LeftArm[0] / arm.x) * 0.985],
    [neck.y, j.Neck[1], neck.z, j.Neck[2] - 0.006, scale * (1 + (bulk - 1) * 0.5)], [skull.y, j.Head[1], skull.z, j.Head[2] - 0.002, headScale],
  ];
  const torso = (p: Vector3): Vector3 => {
    let i = 0; while (i < marks.length - 2 && p.y > marks[i + 1][0]) i++;
    const a = marks[i], b = marks[i + 1], t = (p.y - a[0]) / (b[0] - a[0]), u = clamp(t), m = (k: number) => a[k] + (b[k] - a[k]) * smoothstep(0, 1, u), s = m(4);
    const y = t < 0 ? a[1] + (p.y - a[0]) * scale : t > 1 ? b[1] + (p.y - b[0]) * headScale : a[1] + (b[1] - a[1]) * t;
    const mz = a[2] + (b[2] - a[2]) * u, oz = a[3] + (b[3] - a[3]) * u; return new Vector3(p.x * s, y, (p.z - mz) * s + oz);
  };
  type Fn = (p: Vector3) => Vector3;
  /** Carries a limb segment onto ours: length and thickness scale separately. `side` keeps the roll of the hand. */
  const limb = (a: Vector3, b: Vector3, ta: Vector3, tb: Vector3, thick: number, side?: Vector3, toSide?: Vector3): Fn => {
    const d = b.clone().sub(a), l = d.length(), td = tb.clone().sub(ta), tl = td.length(); d.normalize(); td.normalize();
    let q = new Quaternion().setFromUnitVectors(d, td);
    if (side && toSide) {
      const frame = (y: Vector3, s: Vector3) => { const z = s.clone().addScaledVector(y, -s.dot(y)).normalize(); return new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z); };
      q = new Quaternion().setFromRotationMatrix(frame(td, toSide)).multiply(new Quaternion().setFromRotationMatrix(frame(d, side)).invert());
    }
    return (p) => { const r = p.clone().sub(a), along = r.dot(d); return r.addScaledVector(d, -along).multiplyScalar(thick).addScaledVector(d, along * (tl / l)).applyQuaternion(q).add(ta); };
  };
  const elbow = head('lowerarm01.L'), wrist = head('wrist.L'), knee = head('lowerleg01.L'), ankle = head('foot.L'), toe = head('toe2-1.L');
  const legThick = scale * bulk, armThick = scale * bulk, map: Record<string, Fn> = { Torso: torso, Head: (p) => p.clone().sub(skull).multiplyScalar(headScale).add(J('Head')).add(new Vector3(0, 0, -0.002)) };
  const shift = J('LeftArm').sub(torso(arm)); map.Shoulder = (p) => torso(p).add(shift);
  map.Arm = limb(arm, elbow, J('LeftArm'), J('LeftForeArm'), armThick); map.ForeArm = limb(elbow, wrist, J('LeftForeArm'), J('LeftHand'), armThick);
  map.UpLeg = limb(hip, knee, J('LeftUpLeg'), J('LeftLeg'), legThick); map.Leg = limb(knee, ankle, J('LeftLeg'), J('LeftFoot'), legThick);
  map.Foot = limb(ankle, toe, J('LeftFoot'), J('LeftToeBase'), scale); map.ToeBase = (p) => { const e = map.Foot(toe); return p.clone().sub(toe).multiplyScalar(scale).add(e); };

  // Hand: the middle of the grip, not the knuckles, must sit where the weapon's shaft runs.
  const k1 = head('finger2-1.L'), k5 = head('finger5-1.L'), mid = head('finger3-1.L'), row = k1.clone().sub(k5).normalize(), out = mid.clone().sub(wrist), palm = new Vector3().crossVectors(out, row).normalize();
  const tip = tail('finger3-3.L'); if (tip.clone().sub(mid).dot(palm) < 0 && palm.x > 0) palm.negate(); if (palm.x > 0) palm.negate(); // The left palm faces the body.
  const gripAt = mid.clone().lerp(wrist, 0.12).addScaledVector(palm, 0.03), fist = J('LeftHand').add(J('LeftHand').sub(J('LeftForeArm')).normalize().multiplyScalar(0.086));
  const handMap = limb(wrist, gripAt, J('LeftHand'), fist, scale * (0.94 + 0.06 * bulk), row, new Vector3(0, 0, 1)); map.Hand = handMap;
  const CURL: Record<number, [number, number, number]> = { 2: [70, 88, 42], 3: [72, 90, 42], 4: [74, 88, 42], 5: [76, 84, 42] };
  for (let n = 1; n <= 5; n++) {
    let m = new Matrix4();
    for (let k = 1; k <= 3; k++) {
      const base = head(`finger${n}-${k}.L`), pivot = base.clone().applyMatrix4(m), turn = (axis: Vector3, deg: number) => new Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z).multiply(new Matrix4().makeRotationAxis(axis, (deg * Math.PI) / 180)).multiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
      const flex = new Vector3().crossVectors(out, palm).normalize();
      if (n > 1) {
        // Fingers lie side by side before they close.
        if (k === 1) { const d = head(`finger${n}-2.L`).sub(base).normalize(), flat = d.addScaledVector(palm, -d.dot(palm)).normalize(), want = out.clone().normalize().addScaledVector(row, (3 - n) * -0.09).normalize(); m = turn(palm, (Math.atan2(new Vector3().crossVectors(flat, want).dot(palm), flat.dot(want)) * 180) / Math.PI); }
        m = turn(flex, CURL[n][k - 1]).multiply(m);
      } else {
        // The thumb comes forward, then crosses over the first two fingers. Amounts are outwards, towards the palm, towards the thumb side.
        const [a, b, c] = ([[0.62, 0.72, 0.3], [0.72, 0.42, -0.5], [0.12, 0.1, -1]] as V3[])[k - 1], want = out.clone().normalize().multiplyScalar(a).addScaledVector(palm, b).addScaledVector(row, c).normalize();
        const now = tail(`finger1-${k}.L`).applyMatrix4(m).sub(pivot).normalize(), q = new Quaternion().setFromUnitVectors(now, want);
        m = new Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z).multiply(new Matrix4().makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)).multiply(m);
      }
      const mk = m.clone(); map[`finger${n}-${k}`] = (p) => handMap(p.clone().applyMatrix4(mk));
    }
  }

  const count = 13380, pos = new Float32Array(count * 3), groups = pack.bones.map((b) => ({ g: GROUP(b), left: b.endsWith('.L'), right: b.endsWith('.R') })), p = new Vector3(), acc = new Vector3(), w22 = new Float32Array(count * BONES.length);
  const spineAt: [number, Bone][] = [[j.Hips[1] - 0.02, 'Hips'], [j.Spine[1] + 0.01, 'Spine'], [j.Spine1[1] + 0.02, 'Spine1'], [j.Spine2[1] + 0.04, 'Spine2'], [j.Neck[1] + 0.015, 'Neck'], [j.Head[1] + 0.02, 'Head']];
  for (let i = 0; i < count; i++) {
    acc.set(0, 0, 0);
    let torsoW = 0; const own: [string, number][] = [];
    for (let k = 0; k < 6; k++) {
      const w = WW[i * 6 + k]; if (!w) continue; const g = groups[WB[i * 6 + k]], flip = g.right ? -1 : 1;
      p.set(v[i * 3] * flip, v[i * 3 + 1], v[i * 3 + 2]); const r = map[g.g](p); r.x *= flip; acc.addScaledVector(r, w);
      if (g.g === 'Head') own.push(['Head', w]); else if (g.g === 'Torso') torsoW += w; else own.push([(g.right ? 'Right' : 'Left') + (g.g.startsWith('finger') ? 'Hand' : g.g), w]);
    }
    pos.set([acc.x, acc.y, acc.z], i * 3);
    for (const [b, w] of own) w22[i * BONES.length + BONES.indexOf(b as Bone)] += w;
    if (torsoW) {
      let k = 0; while (k < spineAt.length - 2 && acc.y > spineAt[k + 1][0]) k++;
      const t = smoothstep(0, 1, clamp((acc.y - spineAt[k][0]) / (spineAt[k + 1][0] - spineAt[k][0])));
      w22[i * BONES.length + BONES.indexOf(spineAt[k][1])] += torsoW * (1 - t); w22[i * BONES.length + BONES.indexOf(spineAt[k + 1][1])] += torsoW * t;
    }
  }
  // Heels and toes on the ground.
  let low = 9; for (let i = 0; i < count; i++) low = Math.min(low, pos[i * 3 + 1]);
  for (let i = 0; i < count; i++) if (pos[i * 3 + 1] < 0.12) pos[i * 3 + 1] += (0.011 - low) * smoothstep(0.12, 0.02, pos[i * 3 + 1]);

  const tris: number[] = []; for (let q = 0; q < QUADS.length; q += 4) { const [a, b, c, d] = QUADS.subarray(q, q + 4); tris.push(a, b, c); if (d !== c) tris.push(a, c, d); }
  const n = SOURCE.length, positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), soft = new Float32Array(count * 3), joints = new Uint8Array(n * 4), weights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) positions.set(pos.subarray(SOURCE[i] * 3, SOURCE[i] * 3 + 3), i * 3);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]].map((k) => new Vector3().fromArray(positions, k * 3)), nn = b.sub(a).cross(c.sub(a));
    for (let k = 0; k < 3; k++) { const s = SOURCE[tris[t + k]] * 3; soft[s] += nn.x; soft[s + 1] += nn.y; soft[s + 2] += nn.z; }
  }
  const best = new Uint8Array(count * 4), bestW = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const l = Math.hypot(soft[i * 3], soft[i * 3 + 1], soft[i * 3 + 2]) || 1; for (let a = 0; a < 3; a++) soft[i * 3 + a] /= l;
    const list = Array.from(w22.subarray(i * BONES.length, (i + 1) * BONES.length), (w, b) => [b, w]).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = list.reduce((s, x) => s + x[1], 0) || 1;
    list.forEach(([b, w], k) => { best[i * 4 + k] = b; bestW[i * 4 + k] = w / sum; });
  }
  for (let i = 0; i < n; i++) { const s = SOURCE[i]; normals.set(soft.subarray(s * 3, s * 3 + 3), i * 3); joints.set(best.subarray(s * 4, s * 4 + 4), i * 4); weights.set(bestW.subarray(s * 4, s * 4 + 4), i * 4); }

  const welded = Uint32Array.from(tris, (t) => SOURCE[t]), field = distanceField(pos, soft, welded);
  const cells = new Map<number, number[]>(), C = 0.03, id = (x: number, y: number, z: number) => (Math.floor(x / C) + 100) * 1000000 + (Math.floor(y / C) + 100) * 1000 + Math.floor(z / C) + 100;
  for (let i = 0; i < count; i++) { const k = id(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); (cells.get(k) ?? cells.set(k, []).get(k)!).push(i); }
  const follow = (x: number, y: number, z: number, allowed?: Bone[]): [number, number][] => {
    // The nearest few points share the vote, which keeps plates from creasing.
    const near: [number, number][] = [];
    for (let r = 1; r < 8 && near.length < 8; r++) { near.length = 0; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const i of cells.get(id(x + a * C, y + b * C, z + c * C)) ?? []) near.push([Math.hypot(pos[i * 3] - x, pos[i * 3 + 1] - y, pos[i * 3 + 2] - z), i]); }
    near.sort((a, b) => a[0] - b[0]); const sum = new Float32Array(BONES.length), d0 = near[0]?.[0] ?? 0;
    for (const [d, i] of near.slice(0, 10)) for (let k = 0; k < 4; k++) if (!allowed || allowed.includes(BONES[best[i * 4 + k]])) sum[best[i * 4 + k]] += bestW[i * 4 + k] / (0.004 + d - d0);
    const list = Array.from(sum, (w, b) => [b, w] as [number, number]).sort((a, b) => b[1] - a[1]).slice(0, 4), total = list.reduce((s, q) => s + q[1], 0);
    return total ? list.map(([b, w]) => [b, w / total]) : [[BONES.indexOf(allowed?.[0] ?? 'Hips'), 1]];
  };
  const eye = map.Head(at('joint-l-eye' in pack.joints ? 'joint-l-eye' : pack.rig['eye.L'][0]));
  return { positions, uv: UV, indices: Uint32Array.from(tris), joints, weights, normals, source: SOURCE, eye: [eye.x, eye.y, eye.z], eyeRadius: 0.0148 * (headScale / 1.0), sdf: field, follow };
}

/** Samples the signed distance to a closed mesh on a grid: exact near the skin, approximate further out. */
function distanceField(pos: Float32Array, nor: Float32Array, tri: Uint32Array): Sdf {
  const S = 0.006, min: V3 = [-0.72, -0.06, -0.3], N = [241, 336, 101], [nx, ny, nz] = N, BAND = 0.024, g = new Float32Array(nx * ny * nz).fill(9), id = (i: number, k: number, l: number) => i + nx * (k + ny * l);
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), q = new Vector3(), ab = new Vector3(), ac = new Vector3(), ap = new Vector3(), cl = new Vector3(), n = new Vector3();
  for (let t = 0; t < tri.length; t += 3) {
    const [ia, ib, ic] = [tri[t], tri[t + 1], tri[t + 2]]; a.fromArray(pos, ia * 3); b.fromArray(pos, ib * 3); c.fromArray(pos, ic * 3); ab.subVectors(b, a); ac.subVectors(c, a);
    const lo = [0, 1, 2].map((k) => Math.max(0, Math.floor((Math.min(a.getComponent(k), b.getComponent(k), c.getComponent(k)) - BAND - min[k]) / S))), hi = [0, 1, 2].map((k) => Math.min(N[k] - 1, Math.ceil((Math.max(a.getComponent(k), b.getComponent(k), c.getComponent(k)) + BAND - min[k]) / S)));
    // Most samples are ruled out by their distance to the triangle's plane alone.
    const px = ab.y * ac.z - ab.z * ac.y, py = ab.z * ac.x - ab.x * ac.z, pz = ab.x * ac.y - ab.y * ac.x, pl = 1 / (Math.hypot(px, py, pz) || 1e-12);
    const d00 = ab.dot(ab), d01 = ab.dot(ac), d11 = ac.dot(ac), den = d00 * d11 - d01 * d01 || 1e-12;
    for (let l = lo[2]; l <= hi[2]; l++) for (let k = lo[1]; k <= hi[1]; k++) for (let i = lo[0]; i <= hi[0]; i++) {
      const o = id(i, k, l); if (Math.abs((min[0] + i * S - a.x) * px + (min[1] + k * S - a.y) * py + (min[2] + l * S - a.z) * pz) * pl >= Math.min(Math.abs(g[o]), BAND)) continue;
      q.set(min[0] + i * S, min[1] + k * S, min[2] + l * S); ap.subVectors(q, a); const d20 = ap.dot(ab), d21 = ap.dot(ac); let v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
      if (v < 0 || w < 0 || v + w > 1) { // Nearest point on the three edges.
        let bd = 1e9, bv = 0, bw = 0; const edge = (v0: number, w0: number, v1: number, w1: number, px: number) => { const s = clamp(px), ev = v0 + (v1 - v0) * s, ew = w0 + (w1 - w0) * s; cl.copy(a).addScaledVector(ab, ev).addScaledVector(ac, ew); const dd = cl.distanceToSquared(q); if (dd < bd) { bd = dd; bv = ev; bw = ew; } };
        edge(0, 0, 1, 0, d20 / d00); edge(0, 0, 0, 1, d21 / d11); const bcx = d00 - 2 * d01 + d11; edge(1, 0, 0, 1, (d21 - d20 + d00 - d01) / (bcx || 1e-12)); v = bv; w = bw;
      }
      cl.copy(a).addScaledVector(ab, v).addScaledVector(ac, w); const d = cl.distanceTo(q); if (d >= Math.abs(g[o]) - 1e-7) continue;
      const u = 1 - v - w; n.set(nor[ia * 3] * u + nor[ib * 3] * v + nor[ic * 3] * w, nor[ia * 3 + 1] * u + nor[ib * 3 + 1] * v + nor[ic * 3 + 1] * w, nor[ia * 3 + 2] * u + nor[ib * 3 + 2] * v + nor[ic * 3 + 2] * w);
      g[o] = q.sub(cl).dot(n) < 0 ? -d : d;
    }
  }
  // Which side of the skin the rest lies on is decided by filling the empty space from a corner, not by the
  // nearest triangle, so one bad normal in a fold can never spread through the whole field.
  const open = new Uint8Array(g.length), stack = [0]; open[0] = 1;
  while (stack.length) { const o = stack.pop()!, i = o % nx, k = Math.floor(o / nx) % ny, l = Math.floor(o / (nx * ny)); for (const [d, ok] of [[-1, i > 0], [1, i < nx - 1], [-nx, k > 0], [nx, k < ny - 1], [-nx * ny, l > 0], [nx * ny, l < nz - 1]] as const) if (ok && !open[o + d] && (g[o + d] >= 9 || g[o + d] > 0)) { open[o + d] = 1; stack.push(o + d); } }
  for (let o = 0; o < g.length; o++) { if (open[o]) g[o] = Math.abs(g[o]); else if (g[o] >= 9) g[o] = -9; else if (g[o] > 0) g[o] = -1e-4; }
  const pass = (step: number) => {
    for (let l = step > 0 ? 0 : nz - 1; l !== (step > 0 ? nz : -1); l += step) for (let k = step > 0 ? 0 : ny - 1; k !== (step > 0 ? ny : -1); k += step) for (let i = step > 0 ? 0 : nx - 1; i !== (step > 0 ? nx : -1); i += step) {
      const o = id(i, k, l), sign = g[o] < 0 ? -1 : 1; let v = Math.abs(g[o]);
      if (step > 0 ? i > 0 : i < nx - 1) v = Math.min(v, Math.abs(g[o - step]) + S); if (step > 0 ? k > 0 : k < ny - 1) v = Math.min(v, Math.abs(g[o - step * nx]) + S); if (step > 0 ? l > 0 : l < nz - 1) v = Math.min(v, Math.abs(g[o - step * nx * ny]) + S); g[o] = v * sign;
    }
  };
  pass(1); pass(-1);
  return (x, y, z) => {
    const fx = (x - min[0]) / S, fy = (y - min[1]) / S, fz = (z - min[2]) / S, cx = clamp(fx, 0, nx - 1.001), cy = clamp(fy, 0, ny - 1.001), cz = clamp(fz, 0, nz - 1.001), i = Math.floor(cx), k = Math.floor(cy), l = Math.floor(cz), u = cx - i, v = cy - k, w = cz - l, o = id(i, k, l);
    const e = (p0: number) => (g[p0] * (1 - u) + g[p0 + 1] * u) * (1 - v) + (g[p0 + nx] * (1 - u) + g[p0 + nx + 1] * u) * v, d = e(o) * (1 - w) + e(o + nx * ny) * w;
    return fx === cx && fy === cy && fz === cz ? d : d + Math.hypot(fx - cx, fy - cy, fz - cz) * S;
  };
}
