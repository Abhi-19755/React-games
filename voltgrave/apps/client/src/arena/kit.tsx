import { Environment, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BackSide, Color, InstancedBufferAttribute, InstancedBufferGeometry, MeshStandardMaterial, NormalBlending, PlaneGeometry, PointLight, ShaderMaterial } from 'three';
import type { Quality } from '../game/GameStateManager';
import { NOISE } from './glsl';
import { storm } from './skyline';
import { NO_REFLECT } from './WetDeck';

/** Parts the outdoor arenas share. Each arena supplies its own colours, shapes and weather. */
export type V3 = [number, number, number];
export interface ArenaProps { quality: Quality; calm: boolean }
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const seededRandom = (s: number) => () => { s = (s * 48271) % 2147483647; return s / 2147483647; };

export function SkyDome({ low, high, cloud, glow, sun, cover = 0.5, stars = 0 }: { low: string; high: string; cloud: string; glow: string; sun: V3; cover?: number; stars?: number }) {
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { uTime: storm.time, uLow: { value: new Color(low) }, uHigh: { value: new Color(high) }, uCloud: { value: new Color(cloud) }, uGlow: { value: new Color(glow) }, uSun: { value: sun } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `${NOISE} varying vec3 vD; uniform float uTime; uniform vec3 uLow,uHigh,uCloud,uGlow,uSun;
      void main(){ vec3 d=normalize(vD),s=normalize(uSun); float up=max(d.y,0.),a=max(0.,dot(d,s)); vec3 col=mix(uLow,uHigh,pow(smoothstep(-.05,.6,d.y),.7));
        vec2 q=d.xz/(up+.2)*.8+uTime*.006; float c=smoothstep(${(0.72 - cover * 0.4).toFixed(2)},.85,fbm(q+fbm(q*1.8)*.8)); col=mix(col,uCloud*(.5+a*1.2),c*smoothstep(0.,.2,d.y)*.85);
        col+=uGlow*(pow(a,6.)*.45+pow(a,60.)*.7*(1.-c*.8)+smoothstep(.9986,.9992,a)*2.*(1.-c)); ${stars ? `vec3 g=floor(d*170.); float h=h21(g.xy+g.z*7.); col+=step(${(1 - stars * 0.004).toFixed(4)},h)*(.4+.6*sin(uTime*2.+h*900.))*up*(1.-c)*.9;` : ''} gl_FragColor=vec4(col,1.);${TAIL}}`,
  }), [low, high, cloud, glow, sun, cover, stars]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => { storm.time.value = clock.elapsedTime; storm.flash.value = 0; });
  return <mesh material={mat} frustumCulled={false} renderOrder={-10}><sphereGeometry args={[1, 32, 20]} /></mesh>;
}

/** Sun or moon, sky fill, and soft boxes for reflections on armour. */
export function Lights({ quality, fog, density, sun, sunColor, sunPower, sky, ground, fill, panels }: { quality: Quality; fog: string; density: number; sun: V3; sunColor: string; sunPower: number; sky: string; ground: string; fill: number; panels: [string, number, V3, V3][] }) {
  const shadow = quality === 'high' ? 2048 : 1024;
  return <>
    <fogExp2 attach="fog" args={[fog, density]} />
    <Environment resolution={128} frames={1} environmentIntensity={0.6}><color attach="background" args={[fog]} />{panels.map(([color, intensity, position, scale], i) => <Lightformer key={i} form="rect" color={color} intensity={intensity} position={position} scale={scale} target={[0, 0, 0]} />)}</Environment>
    <hemisphereLight args={[sky, ground, fill]} />
    <directionalLight key={shadow} position={sun} color={sunColor} intensity={sunPower} castShadow={quality !== 'low'} shadow-mapSize={[shadow, shadow]} shadow-bias={-0.0004} shadow-normalBias={0.025} shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={18} shadow-camera-bottom={-18} shadow-camera-far={55} />
  </>;
}

/** Drifting specks: embers, ash, fireflies. They wrap inside a box around the arena. */
export function Motes({ count, color, size, drift, area = [34, 9, 28], glow = true, sway = 0.6, twinkle = 1 }: { count: number; color: string; size: number; drift: V3; area?: V3; glow?: boolean; sway?: number; twinkle?: number }) {
  const geo = useMemo(() => { const g = new InstancedBufferGeometry(), p = new PlaneGeometry(1, 1), a = new Float32Array(count * 4).map(() => Math.random()); g.index = p.index; g.setAttribute('position', p.getAttribute('position')); g.setAttribute('uv', p.getAttribute('uv')); g.setAttribute('aSeed', new InstancedBufferAttribute(a, 4)); g.instanceCount = count; return g; }, [count]);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: glow ? AdditiveBlending : NormalBlending, uniforms: { uTime: storm.time, uColor: { value: new Color(color).multiplyScalar(glow ? 2.6 : 1) }, uDrift: { value: drift }, uArea: { value: area }, uSize: { value: size } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime,uSize; uniform vec3 uDrift,uArea; varying vec2 vUv; varying float vA; void main(){ vUv=uv; float t=uTime*(.6+.8*aSeed.w); vec3 p=mod(aSeed.xyz*uArea+uDrift*t,uArea); p.xz-=uArea.xz*.5; p.x+=sin(t*1.3+aSeed.w*40.)*${sway.toFixed(2)}; p.z+=cos(t*1.1+aSeed.x*40.)*${sway.toFixed(2)};
      float e=p.y/uArea.y; vA=smoothstep(0.,.08,e)*smoothstep(1.,.7,e)*mix(1.,.5+.5*sin(uTime*3.+aSeed.w*90.),${twinkle.toFixed(2)}); vec4 v=viewMatrix*vec4(p,1.); v.xy+=position.xy*uSize*(.5+aSeed.w); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform vec3 uColor; varying vec2 vUv; varying float vA; void main(){ float d=length(vUv-.5)*2.; gl_FragColor=vec4(uColor,vA*pow(max(0.,1.-d),1.6));${TAIL}}`,
  }), [color, size, drift, area, glow, sway, twinkle]);
  return <mesh geometry={geo} material={mat} frustumCulled={false} layers={NO_REFLECT} />;
}

/** Rolling columns of smoke or mist. */
export function Plumes({ at, color, rise, spread, opacity }: { at: V3[]; color: string; rise: number; spread: number; opacity: number }) {
  const n = at.length * 14, geo = useMemo(() => { const g = new InstancedBufferGeometry(), p = new PlaneGeometry(1, 1), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([...at[i % at.length], ((i * 0.618) % 1)], i * 4); g.index = p.index; g.setAttribute('position', p.getAttribute('position')); g.setAttribute('uv', p.getAttribute('uv')); g.setAttribute('aSeed', new InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; }, [at, n]);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: storm.time, uColor: { value: new Color(color) } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; varying vec2 vUv; varying float vT,vS; void main(){ vUv=uv; vS=aSeed.w; vT=fract(uTime*.07+aSeed.w); vec3 p=aSeed.xyz+vec3(vT*vT*${(rise * 0.3).toFixed(2)}+sin(aSeed.w*50.)*.5,vT*${rise.toFixed(2)},cos(aSeed.w*37.)*.5); vec4 v=viewMatrix*vec4(p,1.); v.xy+=position.xy*(${(spread * 0.35).toFixed(2)}+vT*${spread.toFixed(2)}); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `${NOISE} uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying float vT,vS; void main(){ float a=smoothstep(.5,.05,length(vUv-.5))*fbm(vUv*2.6+vS*30.-vec2(0.,uTime*.12)); gl_FragColor=vec4(uColor*(.7+.6*vUv.y),a*smoothstep(0.,.15,vT)*(1.-vT)*${opacity.toFixed(2)});${TAIL}}`,
  }), [color, rise, spread, opacity]);
  return <mesh geometry={geo} material={mat} frustumCulled={false} layers={NO_REFLECT} />;
}

/** A fire you only see as light. */
export function Flicker({ at, color, power, distance }: { at: V3; color: string; power: number; distance: number }) {
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => { const t = clock.elapsedTime + at[0]; if (light.current) light.current.intensity = power * (0.78 + 0.14 * Math.sin(t * 11) + 0.1 * Math.sin(t * 23.7) + 0.08 * Math.sin(t * 5.3)); });
  return <pointLight ref={light} position={at} color={color} distance={distance} />;
}

/** Standard material with a world-space surface written in GLSL. The snippet sets `col`, `rough` and `glow` from `p` (metres) and `n`. */
export function surfaced(key: string, body: string, base: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) {
  const m = new MeshStandardMaterial({ roughness: 0.9, ...base });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = storm.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 ww=vec4(transformed,1.); mat3 wn=mat3(modelMatrix);
      #ifdef USE_INSTANCING
      ww=instanceMatrix*ww; wn=wn*mat3(instanceMatrix);
      #endif
      vW=(modelMatrix*ww).xyz; vWN=wn*objectNormal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW,vWN; uniform float uTime; ${NOISE} float gR; vec3 gE;
        float band(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a,w+a,abs(d)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 n=normalize(vWN),an=abs(n); vec2 p=an.y>.6?vW.xz:(an.x>an.z?vW.zy:vW.xy); vec3 col=diffuseColor.rgb,glow=vec3(0.); float rough=roughness; ${body} diffuseColor.rgb=col; gR=rough; gE=glow; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.05,1.);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gE;');
  };
  m.customProgramCacheKey = () => key; return m;
}
