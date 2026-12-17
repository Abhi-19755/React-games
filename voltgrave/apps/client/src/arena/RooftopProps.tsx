import { useMemo } from 'react';
import { MeshStandardMaterial } from 'three';
import { ARENAS, type Collider } from '@voltgrave/shared';
import { NOISE } from './glsl';

type M = Record<'concrete' | 'steel' | 'dark' | 'amber' | 'teal' | 'rust', MeshStandardMaterial>;
type V3 = [number, number, number];
const xyz = (v: { x: number; y: number; z: number }): V3 => [v.x, v.y, v.z];

function Box({ at, size, m, rot = [0, 0, 0] }: { at: V3; size: V3; m: MeshStandardMaterial; rot?: V3 }) {
  return <mesh position={at} rotation={rot} material={m} castShadow receiveShadow><boxGeometry args={size} /></mesh>;
}
function Tube({ at, r, h, m, rot = [0, 0, 0], seg = 28 }: { at: V3; r: number; h: number; m: MeshStandardMaterial; rot?: V3; seg?: number }) {
  return <mesh position={at} rotation={rot} material={m} castShadow receiveShadow><cylinderGeometry args={[r, r, h, seg]} /></mesh>;
}

/** Rain-streaked grime in world space, so plain boxes do not look plain. */
function weathered(m: MeshStandardMaterial, amount: number) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vWN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW, vWN; ${NOISE} float gW;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 n=abs(normalize(vWN)); vec2 p=n.y>.6?vW.xz:(n.x>n.z?vW.zy:vW.xy); float streak=n.y>.6?fbm(p*1.6):fbm(vec2(p.x*7.,p.y*.7)), g=fbm(p*2.3+5.), f=n2(p*70.);
          gW=n.y>.6?smoothstep(.4,.62,fbm(p*.9+3.)):.35*streak; diffuseColor.rgb*=mix(1.,(.45+.6*streak+.4*g)*(.86+.28*f),${amount.toFixed(2)})*(1.-.35*gW); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.1,gW*.85);');
  };
  m.customProgramCacheKey = () => `weathered-${amount}`;
  return m;
}

/** Dresses each collider. Sizes come from the shared arena data, so what you see is what you hit. */
function Prop({ c, m }: { c: Collider; m: M }) {
  const at = xyz(c.position);
  if (c.kind === 'ramp') {
    const n = 3, d = (c.half.z * 2) / n, h = (c.half.y * 2) / n;
    return <>{Array.from({ length: n }, (_, i) => {
      const height = h * (i + 1), z = at[2] + c.half.z - d * (i + 0.5);
      return <group key={i}><Box at={[at[0], height / 2, z]} size={[c.half.x * 2, height, d]} m={m.concrete} /><Box at={[at[0], height + 0.004, z + d / 2 - 0.03]} size={[c.half.x * 2, 0.014, 0.045]} m={m.amber} /></group>;
    })}</>;
  }
  if (c.kind === 'cylinder') {
    const h = c.halfHeight * 2;
    if (c.tag === 'catcher') return <group position={at}>
      {/* A lightning-catcher: three leaning spines around a live coil. */}
      <Tube at={[0, -1.46, 0]} r={1.15} h={0.24} m={m.dark} seg={6} />
      {[0, 1, 2].map((i) => <group key={i} position={[0, -1.58, 0]} rotation-y={i * 2.094 + 0.52}><Box at={[0.82, 1.5, 0]} size={[0.13, 3.1, 0.3]} rot={[0, 0, 0.2]} m={m.steel} /><Box at={[0.75, 1.5, 0]} size={[0.03, 2.5, 0.07]} rot={[0, 0, 0.2]} m={m.teal} /></group>)}
      <Tube at={[0, -0.23, 0]} r={0.11} h={2.5} m={m.steel} />{[0.7, 1.1, 1.5, 1.9].map((y) => <mesh key={y} position={[0, y - 1.58, 0]} rotation-x={Math.PI / 2} material={m.teal}><torusGeometry args={[0.2, 0.026, 8, 28]} /></mesh>)}
    </group>;
    if (c.tag === 'mast') return <group position={at}>
      <Tube at={[0, -h / 2 + 0.2, 0]} r={c.radius} h={0.4} m={m.concrete} /><Tube at={[0, 0, 0]} r={0.09} h={h} m={m.steel} />
      {[0, 1, 2].map((i) => <Tube key={i} at={[Math.cos(i * 2.1) * 0.19, 0, Math.sin(i * 2.1) * 0.19]} r={0.028} h={h} m={m.steel} seg={8} />)}
      {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[0, -h / 2 + 0.6 + i * 0.6, 0]} rotation-x={Math.PI / 2} material={m.steel}><torusGeometry args={[0.2, 0.018, 6, 18]} /></mesh>)}
      <Box at={[0.75, 1.9, 0]} size={[1.5, 0.05, 0.05]} m={m.steel} /><mesh position={[1.35, 1.9, 0]} rotation={[0.5, 0.9, 0]} material={m.dark} castShadow><sphereGeometry args={[0.5, 24, 10, 0, Math.PI * 2, 0, 1.1]} /></mesh>
    </group>;
    return <group position={at}>
      <Tube at={[0, 0.2, 0]} r={c.radius} h={h - 0.4} m={m.rust} seg={40} /><mesh position={[0, c.halfHeight, 0]} material={m.rust} castShadow><coneGeometry args={[c.radius * 1.04, 0.8, 40]} /></mesh>
      {[-1.1, -0.2, 0.7, 1.4].map((y) => <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2} material={m.steel}><torusGeometry args={[c.radius + 0.01, 0.035, 6, 48]} /></mesh>)}
      <Tube at={[0, -h / 2 + 0.12, 0]} r={c.radius * 0.94} h={0.24} m={m.concrete} seg={40} />
      <Box at={[-c.radius - 0.08, 0, -0.2]} size={[0.04, h, 0.04]} m={m.steel} /><Box at={[-c.radius - 0.08, 0, 0.2]} size={[0.04, h, 0.04]} m={m.steel} />
      {Array.from({ length: 9 }, (_, i) => <Box key={i} at={[-c.radius - 0.08, -h / 2 + 0.3 + i * 0.36, 0]} size={[0.03, 0.03, 0.4]} m={m.steel} />)}
    </group>;
  }
  const s: V3 = [c.half.x * 2, c.half.y * 2, c.half.z * 2], [hx, hy, hz] = [c.half.x, c.half.y, c.half.z], rot: V3 = [0, c.yaw ?? 0, 0];
  switch (c.tag) {
    case 'barrier': case 'step': return null;
    case 'deck': return <Box at={[0, -21.02, 0]} size={[s[0], 42, s[2]]} m={m.dark} />;
    case 'parapet': {
      const alongX = hx > hz, inward = alongX ? -Math.sign(at[2]) : -Math.sign(at[0]), len = alongX ? hx : hz;
      const strip: V3 = alongX ? [0, hy - 0.2, inward * (hz + 0.01)] : [inward * (hx + 0.01), hy - 0.2, 0];
      return <group position={at}>
        <Box at={[0, 0, 0]} size={s} m={m.concrete} /><Box at={[0, hy + 0.04, 0]} size={alongX ? [s[0], 0.08, 0.76] : [0.76, 0.08, s[2]]} m={m.steel} />
        <Box at={strip} size={alongX ? [s[0] - 0.6, 0.035, 0.02] : [0.02, 0.035, s[2] - 0.6]} m={alongX ? m.amber : m.teal} />
        {Array.from({ length: Math.floor(len / 1.7) }, (_, i) => { const o = -len + 1.7 + i * 3.4; return <Box key={i} at={alongX ? [o, -0.08, inward * (hz + 0.07)] : [inward * (hx + 0.07), -0.08, o]} size={alongX ? [0.22, s[1] - 0.16, 0.14] : [0.14, s[1] - 0.16, 0.22]} m={m.dark} />; })}
      </group>;
    }
    case 'dais': return <group position={at}>
      <Box at={[0, 0, 0]} size={s} m={m.concrete} /><Box at={[0, hy + 0.006, hz - 0.05]} size={[s[0], 0.016, 0.06]} m={m.amber} />
    </group>;
    case 'vent': return <group position={at}>
      <Box at={[0, 0, 0]} size={s} m={m.steel} />{Array.from({ length: 7 }, (_, i) => <Box key={i} at={[-hx - 0.01, -hy + 0.22 + i * 0.14, 0]} size={[0.05, 0.06, s[2] - 0.3]} rot={[0, 0, 0.5]} m={m.dark} />)}
      {[-0.8, 0.8].map((x) => <group key={x} position={[x, hy, 0]}><Tube at={[0, 0.06, 0]} r={0.62} h={0.12} m={m.dark} /><mesh position={[0, 0.13, 0]} rotation-x={Math.PI / 2} material={m.steel}><torusGeometry args={[0.6, 0.035, 8, 32]} /></mesh></group>)}
    </group>;
    case 'housing': return <group position={at}>
      <Box at={[0, 0, 0]} size={s} m={m.concrete} /><Box at={[0, hy + 0.06, 0]} size={[s[0] + 0.3, 0.12, s[2] + 0.3]} m={m.steel} />
      <Box at={[0.4, -0.25, hz + 0.02]} size={[1.1, 2.1, 0.07]} m={m.rust} /><Box at={[0.4, 0.94, hz + 0.09]} size={[1.3, 0.05, 0.16]} m={m.steel} /><Box at={[0.4, 0.88, hz + 0.1]} size={[0.9, 0.035, 0.06]} m={m.amber} />
      <Tube at={[-1.5, 0, hz + 0.1]} r={0.07} h={s[1]} m={m.steel} seg={12} /><Tube at={[-1.75, 0, hz + 0.1]} r={0.05} h={s[1]} m={m.rust} seg={12} />
    </group>;
    case 'crate': return <group position={at} rotation={rot}><Box at={[0, 0, 0]} size={s} m={m.rust} />{[-1, 1].map((k) => <Box key={k} at={[0, k * (hy - 0.05), 0]} size={[s[0] + 0.04, 0.08, s[2] + 0.04]} m={m.dark} />)}</group>;
    default: return null;
  }
}

export function RooftopProps() {
  const m = useMemo<M>(() => ({
    concrete: weathered(new MeshStandardMaterial({ color: '#4b5154', roughness: 0.62, metalness: 0.05 }), 1),
    steel: weathered(new MeshStandardMaterial({ color: '#7c878b', roughness: 0.36, metalness: 0.85 }), 0.6),
    dark: weathered(new MeshStandardMaterial({ color: '#171b1e', roughness: 0.55, metalness: 0.4 }), 0.6),
    rust: weathered(new MeshStandardMaterial({ color: '#7a3f26', roughness: 0.58, metalness: 0.35 }), 0.9),
    amber: new MeshStandardMaterial({ color: '#1a0d04', emissive: '#ff8a32', emissiveIntensity: 3.2 }),
    teal: new MeshStandardMaterial({ color: '#041416', emissive: '#37cfe0', emissiveIntensity: 2.4 }),
  }), []);
  return <>{ARENAS.stormdeck.colliders.map((c, i) => <Prop key={i} c={c} m={m} />)}</>;
}
