import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferGeometry, Color, CylinderGeometry, DataTexture, DataUtils, DoubleSide, Float32BufferAttribute, Group, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, NormalBlending, PlaneGeometry, PointLight, RedFormat, ShaderMaterial, type Texture } from 'three';
import type { RealmLand } from '../realms';
import type { WeatherKind } from '../realms/types';
import { FOG_PARS, fogUniforms, NOISE, world } from '../shaders/common';
import { flames } from '../shaders/fire';
import { stageMaterial } from '../shaders/stone';
import { fallsMaterial, waterMaterial } from '../shaders/water';
import { cloudTexture } from '../utils/textures';
import type { PropField } from './Props';
import type { WeatherSystem } from './WeatherSystem';

/** Terrain heights as a texture, for water depth and for planting grass on the GPU. */
export function heightTexture(l: RealmLand): Texture { const n = l.land.cells + 1, d = new Uint16Array(n * n); for (let i = 0; i < d.length; i++) d[i] = DataUtils.toHalfFloat(l.land.data[i]); const t = new DataTexture(d, n, n, RedFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t; }

/** Blades grow on a patch that follows the camera and wraps, so a small number covers the whole world. */
function grass(l: RealmLand, heights: Texture, count: number) {
  const r = l.realm, g = new InstancedBufferGeometry(), S = 78; g.setAttribute('position', new Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.32, 0.5, 0, 0.32, 0.5, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); const o = new Float32Array(count * 4); for (let i = 0; i < count; i++) { o[i * 4] = Math.random() * S; o[i * 4 + 1] = Math.random() * S; o[i * 4 + 2] = Math.random(); o[i * 4 + 3] = Math.random() * Math.PI; } g.setAttribute('iOff', new InstancedBufferAttribute(o, 4)); g.instanceCount = count;
  const m = new ShaderMaterial({
    side: DoubleSide, uniforms: { ...fogUniforms(), uTime: world.uTime, uWind: world.uWind, uHeight: { value: heights }, uWorld: { value: l.land.size }, uPaved: { value: r.ground.paved }, uWater: { value: r.water?.level ?? -999 }, uAmount: { value: r.ground.grassAmount }, cGrass: { value: new Color(r.ground.grass) }, cDry: { value: new Color(r.ground.dry) }, uAmb: { value: new Color(r.palette.ambientSky).multiplyScalar(r.palette.ambient * 0.55) }, uStrength: { value: r.palette.sunPower * 0.32 }, uFoe: { value: [0, 0, 0] } },
    vertexShader: /* glsl */ `attribute vec4 iOff; uniform sampler2D uHeight; uniform float uTime,uWind,uWorld,uPaved,uWater,uAmount; uniform vec3 uEye,uFoe; varying vec3 vWorld; varying float vT,vHue; ${NOISE}
      float H(vec2 p){ return texture2D(uHeight,(p+uWorld*.5)/uWorld).r; }
      void main(){ vec2 p=mod(iOff.xy-uEye.xz,${S}.)-${S}.*.5+uEye.xz; float h=H(p), sl=abs(H(p+vec2(1.5,0.))-h)+abs(H(p+vec2(0.,1.5))-h), big=fbm(p*.011), pat=vnoise(p*.16); float keep=step(length(p)+(big-.5)*-46.,1e9)*smoothstep(uPaved-8.,uPaved+8.,length(p)-(big-.5)*46.)*step(sl,1.1)*step(uWater+1.2,h)*step(iOff.z,uAmount*(.35+pat)); float d=length(p-uEye.xz), fade=smoothstep(${S}.*.5,${S}.*.32,d);
        float s=(.34+.5*iOff.z)*(.6+.8*pat)*keep*fade; float a=iOff.w; vec3 q=position; q.x*=.085; q.y*=s; vec2 push=p-uFoe.xz; float pl=length(push); vec2 bend=vec2(sin(uTime*1.6+p.x*.25+p.y*.13),cos(uTime*1.3+p.y*.22))*.13*uWind+normalize(push+1e-4)*smoothstep(1.3,.2,pl)*.6; float t=position.y; vec3 w=vec3(p.x+cos(a)*q.x+bend.x*t*t*s*1.6,h+q.y*(1.-.18*t*length(bend)),p.y+sin(a)*q.x+bend.y*t*t*s*1.6); vWorld=w; vT=t; vHue=fract(iOff.z*7.+pat); gl_Position=projectionMatrix*viewMatrix*vec4(keep*fade>.01?w:vec3(0.,-9999.,0.),1.); }`,
    fragmentShader: /* glsl */ `varying vec3 vWorld; varying float vT,vHue; uniform vec3 cGrass,cDry,uAmb; uniform float uStrength; ${FOG_PARS} void main(){ vec3 c=mix(cGrass,cDry,vHue*.6)*(.35+1.1*vT); float back=pow(max(0.,dot(normalize(vWorld-uEye),uSunDir)),4.); c=c*(uSunColor*uStrength*(.6+uSunDir.y*.6)+uAmb)+c*uSunColor*back*vT*1.5; gl_FragColor=vec4(applyFog(c,vWorld),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; return mesh;
}
const FALLING: Record<Exclude<WeatherKind, 'clear'>, { color: [number, number, number]; size: number; speed: number; drift: number; stretch: number; additive: boolean; share: number }> = {
  rain: { color: [0.62, 0.72, 0.82], size: 0.016, speed: 21, drift: 0.12, stretch: 46, additive: false, share: 1 }, storm: { color: [0.66, 0.76, 0.88], size: 0.018, speed: 25, drift: 0.32, stretch: 54, additive: false, share: 1.3 }, snow: { color: [1, 1, 1], size: 0.045, speed: 1.6, drift: 0.8, stretch: 1, additive: false, share: 0.8 }, embers: { color: [2.6, 0.75, 0.14], size: 0.035, speed: -1.5, drift: 1.2, stretch: 1, additive: true, share: 0.5 }, petals: { color: [1, 0.72, 0.42], size: 0.06, speed: 0.9, drift: 1.3, stretch: 1, additive: false, share: 0.22 }, spores: { color: [0.75, 1.5, 0.5], size: 0.032, speed: -0.22, drift: 0.6, stretch: 1, additive: true, share: 0.4 }, mist: { color: [0.7, 1.3, 1.25], size: 0.022, speed: -0.3, drift: 0.7, stretch: 1, additive: true, share: 0.25 },
};
/** Everything that drifts or falls, moved entirely on the graphics card in a box that wraps around the camera. */
function precipitation(max: number) {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const o = new Float32Array(max * 4); for (let i = 0; i < o.length; i++) o[i] = Math.random(); g.setAttribute('iSeed', new InstancedBufferAttribute(o, 4)); g.instanceCount = 0;
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: world.uTime, uEye: world.uEye, uColor: { value: new Color() }, uSize: { value: 0 }, uSpeed: { value: 0 }, uDrift: { value: 0 }, uStretch: { value: 1 }, uAlpha: { value: 0 } },
    vertexShader: 'attribute vec4 iSeed; uniform float uTime,uSize,uSpeed,uDrift,uStretch; uniform vec3 uEye; varying vec2 vP; varying float vA; void main(){ vec3 B=vec3(34.,22.,34.); float sp=uSpeed*(.75+.5*iSeed.w); vec3 p=iSeed.xyz*B; p.y-=uTime*sp; p.x+=uTime*uDrift*abs(uSpeed)*.35+sin(uTime*(.6+iSeed.w)+iSeed.x*20.)*uDrift*step(uStretch,2.); p.z+=cos(uTime*(.5+iSeed.w*.8)+iSeed.y*20.)*uDrift*step(uStretch,2.); vec3 c=mod(p-uEye,B)-B*.5+uEye; vec3 f=normalize(uEye-c), up=uStretch>2.?normalize(vec3(uDrift*.35*-1.,1.,0.)):vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]), r=normalize(cross(up,f)); float s=uSize*(.6+.8*iSeed.w); vec3 w=c+r*position.x*s+up*position.y*s*uStretch; vP=position.xy; float d=length(c-uEye); vA=smoothstep(.6,2.4,d)*smoothstep(17.,10.,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
    fragmentShader: 'varying vec2 vP; varying float vA; uniform vec3 uColor; uniform float uAlpha,uStretch; void main(){ float a=uStretch>2.?(1.-abs(vP.x))*(1.-abs(vP.y))*.42:smoothstep(1.,.25,length(vP)); gl_FragColor=vec4(uColor,a*vA*uAlpha);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8;
  const update = (w: WeatherSystem) => { if (w.kind === 'clear') { g.instanceCount = 0; return; } const f = FALLING[w.kind], u = m.uniforms; (u.uColor.value as Color).setRGB(...f.color); u.uSize.value = f.size; u.uSpeed.value = f.speed; u.uDrift.value = f.drift * (0.5 + 0.5 * w.wind); u.uStretch.value = f.stretch; u.uAlpha.value = Math.min(1, w.intensity * 1.2); g.instanceCount = Math.floor(Math.min(max, max * f.share * w.intensity)); const b = f.additive ? AdditiveBlending : NormalBlending; if (m.blending !== b) { m.blending = b; m.needsUpdate = true; } };
  return { mesh, update };
}
/** Banks of cloud that drift through the valleys below. */
function valleyClouds(l: RealmLand) {
  const r = l.realm, n = r.id === 'arena' ? 46 : r.id === 'temple' ? 30 : r.id === 'forest' ? 22 : 12, g = new InstancedBufferGeometry(), plane = new PlaneGeometry(1, 1); g.index = plane.index; g.setAttribute('position', plane.attributes.position); g.setAttribute('uv', plane.attributes.uv); const o = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random(), d = 150 + Math.random() * 250, x = Math.sin(a) * d, z = Math.cos(a) * d; o.set([x, Math.max(l.land.at(x, z), r.water?.level ?? -99) + 12 + Math.random() * 26, z, 90 + Math.random() * 120], i * 4); } g.setAttribute('iPos', new InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...fogUniforms(), uTime: world.uTime, uNoise: { value: cloudTexture() }, cCloud: { value: new Color(r.palette.cloud).lerp(new Color(r.palette.fog), 0.5) }, uOpacity: { value: r.id === 'arena' ? 0.75 : 0.42 } }, vertexShader: 'attribute vec4 iPos; varying vec2 vUv; varying vec3 vWorld; varying float vSeed; uniform float uTime; uniform vec3 uEye; void main(){ vUv=uv; vSeed=fract(iPos.x*.37); vec3 c=iPos.xyz; c.x+=sin(uTime*.02+iPos.z)*24.; c.z+=cos(uTime*.017+iPos.x)*24.; vec3 f=normalize(uEye-c), r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r); vec3 w=c+r*position.x*iPos.w+u*position.y*iPos.w*.36; vWorld=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: `varying vec2 vUv; varying vec3 vWorld; varying float vSeed; uniform sampler2D uNoise; uniform vec3 cCloud; uniform float uTime,uOpacity; ${FOG_PARS} void main(){ vec2 p=vUv-.5; float n=texture2D(uNoise,vUv*.55+vSeed+uTime*.003).r*.7+texture2D(uNoise,vUv*1.4-vSeed).g*.45; float a=smoothstep(.5,.12,length(p*vec2(1.,1.15)))*smoothstep(.38,.8,n); float lit=.72+.5*(n-.5)+vUv.y*.25; float near=smoothstep(40.,130.,length(vWorld-uEye)); gl_FragColor=vec4(applyFog(cCloud*lit*(.55+.45*max(.2,uSunDir.y+.3)),vWorld),a*uOpacity*near);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; return mesh;
}
const LIGHTS = 4;

export function Environment({ land, weather, grassCount, rain, field, focus, stagePulse, clouds }: { land: RealmLand; weather: WeatherSystem; grassCount: number; rain: number; field: PropField | null; focus: { x: number; y: number; z: number }; stagePulse: { value: number }; clouds: boolean }) {
  const built = useMemo(() => {
    const r = land.realm, group = new Group(), heights = heightTexture(land), dispose: { dispose(): void }[] = [heights], add = (m: Mesh) => { group.add(m); dispose.push(m.geometry, m.material as ShaderMaterial); return m; };
    for (const p of r.platforms) { const mat = stageMaterial(r, p.radius, stagePulse); dispose.push(mat); for (let i = 0; i < p.steps; i++) { const g = new CylinderGeometry(p.radius + (p.steps - 1 - i) * 0.9, p.radius + (p.steps - 1 - i) * 0.9 + 0.05, p.rise + (i ? 0 : 1.5), 96), m = new Mesh(g, mat); m.position.set(p.x, p.y + p.rise * (i + 0.5) - (i ? 0 : 0.75), p.z); m.receiveShadow = true; group.add(m); dispose.push(g); } }
    if (r.water) { const w = add(new Mesh<BufferGeometry, ShaderMaterial>(new PlaneGeometry(land.land.size, land.land.size, 1, 1).rotateX(-Math.PI / 2), waterMaterial(r.water.color, r.water.deep, r.water.kind, heights, land.land.size, { horizon: new Color(r.palette.horizon), zenith: new Color(r.palette.zenith) }))); w.position.y = r.water.level; w.renderOrder = 2; }
    for (const f of r.falls ?? []) { const m = add(new Mesh(new PlaneGeometry(f.width, f.height, 8, 12), fallsMaterial(r.water?.color ?? '#5aa0a8'))); m.position.set(f.x, f.top - f.height / 2, f.z); m.rotation.y = f.yaw; m.renderOrder = 3; }
    const blades = grassCount > 0 && r.ground.grassAmount > 0 ? add(grass(land, heights, grassCount)) : null, falling = precipitation(rain); add(falling.mesh); if (clouds) add(valleyClouds(land)); return { group, dispose, blades, falling };
  }, [land, grassCount, rain, stagePulse, clouds]);
  const fire = useMemo(() => (field?.flames.length ? flames(field.flames) : null), [field]), lamps = useMemo(() => Array.from({ length: LIGHTS }, () => new PointLight(land.realm.id === 'temple' || land.realm.id === 'forest' ? '#ffb066' : '#ff9a48', 0, 17, 1.7)), [land]), clock = useRef(0);
  useEffect(() => () => built.dispose.forEach((d) => d.dispose()), [built]); useEffect(() => () => { fire?.geometry.dispose(); fire?.material.dispose(); }, [fire]);
  useFrame(({ camera }, dt) => {
    world.uEye.value.copy(camera.position); built.falling.update(weather); if (built.blades) { const f = (built.blades.material as ShaderMaterial).uniforms.uFoe.value as number[]; f[0] = focus.x; f[1] = focus.y; f[2] = focus.z; }
    // A handful of real lights hop to whichever flames are closest to the player.
    if (field && (clock.current += dt) > 0.5) { clock.current = 0; const near = field.flames.filter((f) => !field.hidden.has(f.prop)).map((f) => ({ f, d: Math.hypot(f.x - focus.x, f.z - focus.z) })).sort((a, b) => a.d - b.d); lamps.forEach((l, i) => { const n = near[i]; if (n && n.d < 45) { l.position.set(n.f.x, n.f.y + 0.3, n.f.z); l.userData.power = 16 + 16 * n.f.size; } else l.userData.power = 0; }); }
    lamps.forEach((l, i) => { const p = (l.userData.power as number | undefined) ?? 0; l.intensity = p * (0.85 + 0.15 * Math.sin(world.uTime.value * 11 + i * 2) * Math.sin(world.uTime.value * 7.3 + i)); });
  });
  return <><primitive object={built.group} />{fire && <primitive object={fire} />}{lamps.map((l, i) => <primitive key={i} object={l} />)}</>;
}
