import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DodecahedronGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, RingGeometry, ShaderMaterial, Vector3 } from 'three';
import { clamp, type ArenaSimulation } from '@voltgrave/shared';
import { fx } from './fx';

const MAX = 480, TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** Every spark in one draw call, stretched along its own velocity. */
function Sparks() {
  const { geo, mat, a, b, c } = useMemo(() => {
    const geo = new InstancedBufferGeometry(), p = new PlaneGeometry(1, 1), make = () => { const x = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4); x.setUsage(DynamicDrawUsage); return x; }, a = make(), b = make(), c = make();
    geo.index = p.index; geo.setAttribute('position', p.getAttribute('position')); geo.setAttribute('uv', p.getAttribute('uv')); geo.setAttribute('aPos', a); geo.setAttribute('aVel', b); geo.setAttribute('aCol', c);
    const mat = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: `attribute vec4 aPos,aVel,aCol; varying vec2 vUv; varying vec4 vC; void main(){ vUv=uv; vC=aCol; vec3 v=aVel.xyz, toCam=normalize(cameraPosition-aPos.xyz); vec3 d=normalize(v+vec3(1e-4)), s=normalize(cross(d,toCam)); vec3 p=aPos.xyz+d*position.y*aPos.w*(1.+length(v)*.55)+s*position.x*aPos.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; void main(){ vec2 q=abs(vUv-.5)*2.; float m=(1.-q.x)*(1.-q.y*q.y); gl_FragColor=vec4(vC.rgb*3.2,m*vC.a);${TAIL}}` });
    return { geo, mat, a, b, c };
  }, []);
  useFrame(() => {
    const n = Math.min(MAX, fx.sparks.length);
    for (let i = 0; i < n; i++) { const s = fx.sparks[i]; a.setXYZW(i, s.pos.x, s.pos.y, s.pos.z, s.size); b.setXYZ(i, s.vel.x, s.vel.y, s.vel.z); c.setXYZW(i, s.color.r, s.color.g, s.color.b, 1 - (s.age / s.life) ** 2); }
    geo.instanceCount = n; a.needsUpdate = b.needsUpdate = c.needsUpdate = true;
  });
  return <mesh geometry={geo} material={mat} frustumCulled={false} />;
}

function Rings() {
  const group = useRef<Group>(null), geo = useMemo(() => new RingGeometry(0.9, 1, 64), []);
  const mats = useMemo(() => Array.from({ length: 24 }, () => new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })), []);
  useFrame(({ camera }) => group.current?.children.forEach((m, i) => {
    const r = fx.rings[i]; m.visible = !!r; if (!r) return;
    const t = Math.max(0, r.age / r.life), e = 1 - (1 - t) ** 3; m.position.copy(r.pos); m.scale.setScalar(r.size * (0.15 + e)); mats[i].color.copy(r.color).multiplyScalar(2.4); mats[i].opacity = (1 - t) ** 2 * 0.6;
    if (r.flat) m.rotation.set(-Math.PI / 2, 0, 0); else m.quaternion.copy(camera.quaternion);
  }));
  return <group ref={group}>{mats.map((m, i) => <mesh key={i} geometry={geo} material={m} visible={false} />)}</group>;
}

/** Stones that shove up through the deck, hang, then sink. */
function Rocks() {
  const mesh = useMemo(() => {
    const g = new DodecahedronGeometry(1, 0), m = new InstancedMesh(g, new MeshStandardMaterial({ color: '#7b848b', roughness: 0.75, flatShading: true }), 90); m.frustumCulled = false; m.castShadow = true; return m;
  }, []);
  const t = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), p: new Vector3(), s: new Vector3(), up: new Vector3(0, 1, 0), tip: new Quaternion(), ax: new Vector3(1, 0, 0) }), []);
  useFrame(({ camera }) => {
    fx.rocks.forEach((r, i) => {
      // Stones between the lens and the fight shrink away instead of filling the screen.
      const clear = clamp((Math.hypot(camera.position.x - r.pos.x, camera.position.z - r.pos.z) - 2.6) / 1.4, 0.001, 1);
      const k = Math.max(0, r.age) / r.life, rise = 1 - (1 - Math.min(1, k * 7)) ** 3, sink = Math.max(0, (k - 0.7) / 0.3) ** 2, h = r.height * (rise - sink);
      t.q.setFromAxisAngle(t.up, r.spin).multiply(t.tip.setFromAxisAngle(t.ax, r.lean)); t.p.set(r.pos.x, r.pos.y + h - r.height * 0.62, r.pos.z); t.s.set(r.width, r.height * 0.62, r.width * 0.8).multiplyScalar(clear);
      mesh.setMatrixAt(i, t.m.compose(t.p, t.q, t.s));
    });
    mesh.count = fx.rocks.length; mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

/** Lightning: a camera-facing strip with a jagged bright line drawn in the shader. */
function Bolts() {
  const group = useRef<Group>(null), geo = useMemo(() => new PlaneGeometry(1.6, 11).translate(0, 5.5, 0), []);
  const mats = useMemo(() => Array.from({ length: 24 }, () => new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uT: { value: 0 }, uSeed: { value: 0 }, uColor: { value: new Color() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uT,uSeed; uniform vec3 uColor; float h(float n){return fract(sin(n*91.7+uSeed)*4375.5);} float n1(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f);}
      void main(){ float y=vUv.y*11.,s=floor(uT*5.)*7.,x=(vUv.x-.5)*1.6,c=((n1(y*1.1+s)-.5)*.7+(n1(y*3.7+s)-.5)*.3+(n1(y*9.+s)-.5)*.1)*smoothstep(0.,.12,vUv.y); float d=abs(x-c),g=.012/(d+.006)+.05/(d*9.+.25); float a=g*(1.-uT)*smoothstep(1.,.7,vUv.y)*smoothstep(.5,.3,abs(vUv.x-.5)); gl_FragColor=vec4(mix(uColor,vec3(1.),smoothstep(.04,0.,d))*2.,min(a,1.));${TAIL}}` })), []);
  useFrame(({ camera }) => group.current?.children.forEach((m, i) => {
    const b = fx.bolts[i]; m.visible = !!b && b.age >= 0; if (!b || b.age < 0) return;
    m.position.copy(b.pos); m.rotation.y = Math.atan2(camera.position.x - b.pos.x, camera.position.z - b.pos.z); const u = mats[i].uniforms; u.uT.value = b.age / b.life; u.uSeed.value = b.seed; u.uColor.value.copy(b.color);
  }));
  return <group ref={group}>{mats.map((m, i) => <mesh key={i} geometry={geo} material={m} visible={false} frustumCulled={false} />)}</group>;
}

/** Shards are drawn here; a wave only drops rocks along its path. */
function Projectiles({ sim }: { sim: RefObject<ArenaSimulation | null> }) {
  const group = useRef<Group>(null), orbs = useRef<Group>(null), violet = useMemo(() => new Color('#b79bff'), []), orb = useMemo(() => new OctahedronGeometry(0.17, 0), []), glow = useMemo(() => new MeshBasicMaterial({ color: new Color('#c9b5ff').multiplyScalar(3) }), []), geo = useMemo(() => new OctahedronGeometry(1, 0).scale(0.07, 0.035, 0.26), []);
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#f6efe2', emissive: '#ffa63a', emissiveIntensity: 1.6, roughness: 0.2, flatShading: true }), []), laid = useRef(new Map<number, number>()), gold = useMemo(() => new Color('#ffb657'), []);
  useFrame((_, dt) => {
    const live = sim.current?.combat.projectiles ?? [], shards = live.filter((p) => p.kind === 'shard'), arcs = live.filter((p) => p.kind === 'arc');
    orbs.current?.children.forEach((m, i) => {
      const p = arcs[i]; m.visible = !!p; if (!p) return;
      m.position.set(p.position.x, p.position.y, p.position.z); m.scale.setScalar(0.85 + Math.random() * 0.5); m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      if (Math.random() < dt * 60) fx.burst(m.position, violet, 2, 2.4, { life: 0.22, gravity: 0 });
    });
    group.current?.children.forEach((m, i) => {
      const p = shards[i]; m.visible = !!p; if (!p) return;
      m.position.set(p.position.x, p.position.y, p.position.z); m.rotation.set(0, p.yaw, p.age * 0.5);
      if (Math.random() < dt * 50) fx.burst(m.position, gold, 1, 0.8, { life: 0.3, gravity: 2 });
    });
    for (const p of live) if (p.kind === 'wave' && p.age - (laid.current.get(p.id) ?? -9) >= 3) {
      laid.current.set(p.id, p.age); const y = p.position.y - p.spec.height, side = (Math.random() - 0.5) * 0.9;
      fx.rock(p.position.x + Math.cos(p.yaw) * side, y, p.position.z - Math.sin(p.yaw) * side, 0.65 + Math.random() * 0.7, 0.2 + Math.random() * 0.16, 0.75, (Math.random() - 0.5) * 0.9);
      fx.burst(new Vector3(p.position.x, y + 0.1, p.position.z), new Color('#4fe3c1'), 4, 2.6, { up: 2, life: 0.4 });
    }
    if (!live.length) laid.current.clear();
  });
  return <><group ref={group}>{Array.from({ length: 12 }, (_, i) => <mesh key={i} geometry={geo} material={mat} visible={false} />)}</group>
    <group ref={orbs}>{Array.from({ length: 8 }, (_, i) => <mesh key={i} geometry={orb} material={glow} visible={false} />)}</group></>;
}

const NEXT: Record<string, string> = {
  LeftForeArm: 'LeftArm',
  LeftHand: 'LeftForeArm',
  RightHand: 'RightForeArm',
  LeftFoot: 'LeftLeg',
  RightFoot: 'RightLeg'
};
const POINTS = 14;
/** A ribbon swept by the striking limb. */
function Trail({ index, sim }: { index: number; sim: RefObject<ArenaSimulation | null> }) {
  const mesh = useRef<Mesh>(null), history = useRef<{ a: Vector3; b: Vector3; age: number }[]>([]), limb = useRef('');
  const { geo, mat, pos, fade } = useMemo(() => {
    const geo = new BufferGeometry(), pos = new BufferAttribute(new Float32Array(POINTS * 6), 3), fade = new BufferAttribute(new Float32Array(POINTS * 2), 1), idx: number[] = [];
    for (let i = 0; i < POINTS - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx); geo.setAttribute('position', pos); geo.setAttribute('aFade', fade);
    return { geo, pos, fade, mat: new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uColor: { value: new Color() } },
      vertexShader: 'attribute float aFade; varying float vF; void main(){ vF=aFade; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `uniform vec3 uColor; varying float vF; void main(){ gl_FragColor=vec4(uColor*2.6,vF*vF*.5);${TAIL}}` }) };
  }, []);
  useFrame((_, dt) => {
    const f = sim.current?.fighters[index], rig = fx.rigs[index], list = history.current, m = f?.move; if (!mesh.current) return;
    list.forEach((h) => { h.age += dt * fx.timeScale; });
    while (list.length && list[list.length - 1].age > 0.13) list.pop();
    const first = m?.hits[0]?.from ?? m?.projectiles?.[0]?.at ?? 0, last = m?.hits.length ? m.hits[m.hits.length - 1].to : first + 4;
    if (f && m && rig && f.state.combat.action === 'attack' && f.moveTicks >= first - 5 && f.moveTicks <= last + 4) {
      if (limb.current !== m.limb) { list.length = 0; limb.current = m.limb; }
      const tip = rig.getObjectByName(`mixamorig${m.limb}`), root = rig.getObjectByName(`mixamorig${NEXT[m.limb]}`);
      if (tip && root) { const a = tip.getWorldPosition(new Vector3()), b = root.getWorldPosition(new Vector3()); a.lerp(b, -0.35); list.unshift({ a, b: b.lerp(a, 0.35), age: 0 }); if (list.length > POINTS) list.pop(); }
    }
    mesh.current.visible = list.length > 1; if (list.length < 2) return;
    for (let i = 0; i < POINTS; i++) { const h = list[Math.min(i, list.length - 1)], k = i < list.length ? Math.max(0, 1 - h.age / 0.13) : 0; pos.setXYZ(i * 2, h.a.x, h.a.y, h.a.z); pos.setXYZ(i * 2 + 1, h.b.x, h.b.y, h.b.z); fade.setX(i * 2, k); fade.setX(i * 2 + 1, k * 0.15); }
    pos.needsUpdate = fade.needsUpdate = true; mat.uniforms.uColor.value.copy(fx.accent(index));
  });
  return <mesh ref={mesh} geometry={geo} material={mat} frustumCulled={false} visible={false} />;
}

/** Damage numbers are HTML, so they stay sharp at every resolution. */
function Pops() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => { const d = document.createElement('div'); d.className = 'pops'; d.setAttribute('aria-hidden', 'true'); d.append(...Array.from({ length: 14 }, () => document.createElement('b'))); document.body.append(d); layer.current = d; return () => d.remove(); }, []);
  const v = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => layer.current && [...layer.current.children].forEach((el, i) => {
    const p = fx.pops[i], s = (el as HTMLElement).style; if (!p) { s.opacity = '0'; return; }
    v.copy(p.pos).project(camera); if (v.z > 1) { s.opacity = '0'; return; }
    const t = p.age / p.life, grow = 1 + 0.7 * Math.exp(-p.age * 22); el.className = p.kind; if (el.textContent !== p.text) el.textContent = p.text;
    s.opacity = String(Math.min(1, (1 - t) * 3)); s.transform = `translate(${((v.x + 1) / 2) * size.width}px,${((1 - v.y) / 2) * size.height - t * 46}px) translate(-50%,-50%) scale(${grow})`;
  }));
  return null;
}

export function Effects({ sim }: { sim: RefObject<ArenaSimulation | null> }) {
  return <><Sparks /><Rings /><Rocks /><Bolts /><Projectiles sim={sim} /><Trail index={0} sim={sim} /><Trail index={1} sim={sim} /><Pops /></>;
}
