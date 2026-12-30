import { ARENAS, type ArenaId } from '@ea/config';
import type { Prop as SimProp } from '@ea/simulation';
import { AdditiveBlending, BufferGeometry, type Camera, CircleGeometry, Color, CylinderGeometry, DataTexture, DataUtils, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HalfFloatType, HemisphereLight, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, type MeshStandardMaterial, NormalBlending, Object3D, PlaneGeometry, PMREMGenerator, PointLight, RedFormat, Scene, ShaderMaterial, SphereGeometry, type Texture, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FOG_PARS, fogUniforms, NOISE, world } from '../shaders/common';
import { flames } from '../shaders/fire';
import { skyMaterial } from '../shaders/sky';
import { stageMaterial } from '../shaders/stage';
import { architectureMaterial } from '../shaders/stone';
import { terrainMaterial } from '../shaders/terrain';
import { cloudTexture } from '../shaders/textures';
import { fallsMaterial, waterMaterial } from '../shaders/water';
import { buildArena, type ArenaLand } from './arenas';
import { ChunkManager } from './chunks';
import { obstacleGeometry } from './propGeometry';
import { PropField } from './PropField';
import type { WeatherKind } from './types';

/** Terrain heights as a texture, for water depth and for planting grass on the GPU. */
export function heightTexture(l: ArenaLand): Texture { const n = l.land.cells + 1, d = new Uint16Array(n * n); for (let i = 0; i < d.length; i++) d[i] = DataUtils.toHalfFloat(l.land.data[i]); const t = new DataTexture(d, n, n, RedFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t; }

/** Blades grow on a patch that follows the camera and wraps, so a small number covers the whole world. */
function grass(l: ArenaLand, heights: Texture, count: number) {
  const r = l.realm, g = new InstancedBufferGeometry(), S = 78; g.setAttribute('position', new Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.32, 0.5, 0, 0.32, 0.5, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); const o = new Float32Array(count * 4); for (let i = 0; i < count; i++) { o[i * 4] = Math.random() * S; o[i * 4 + 1] = Math.random() * S; o[i * 4 + 2] = Math.random(); o[i * 4 + 3] = Math.random() * Math.PI; } g.setAttribute('iOff', new InstancedBufferAttribute(o, 4)); g.instanceCount = count;
  const m = new ShaderMaterial({
    side: DoubleSide, uniforms: { ...fogUniforms(), uTime: world.uTime, uWind: world.uWind, uHeight: { value: heights }, uWorld: { value: l.land.size }, uPaved: { value: r.ground.paved }, uWater: { value: r.water?.level ?? -999 }, uAmount: { value: r.ground.grassAmount }, cGrass: { value: new Color(r.ground.grass) }, cDry: { value: new Color(r.ground.dry) }, uAmb: { value: new Color(r.palette.ambientSky).multiplyScalar(r.palette.ambient * 0.55) }, uStrength: { value: r.palette.sunPower * 0.32 }, uFoe: { value: [0, 0, 0] } },
    vertexShader: /* glsl */ `attribute vec4 iOff; uniform sampler2D uHeight; uniform float uTime,uWind,uWorld,uPaved,uWater,uAmount; uniform vec3 uEye,uFoe; varying vec3 vWorld; varying float vT,vHue; ${NOISE}
      float H(vec2 p){ return texture2D(uHeight,(p+uWorld*.5)/uWorld).r; }
      void main(){ vec2 p=mod(iOff.xy-uEye.xz,${S}.)-${S}.*.5+uEye.xz; float h=H(p), sl=abs(H(p+vec2(1.5,0.))-h)+abs(H(p+vec2(0.,1.5))-h), big=fbm(p*.011), pat=vnoise(p*.16); float keep=step(length(p)+(big-.5)*-46.,1e9)*smoothstep(uPaved-8.,uPaved+8.,length(p)-(big-.5)*uPaved*.6)*step(sl,1.1)*step(uWater+1.2,h)*step(iOff.z,uAmount*(.35+pat)); float d=length(p-uEye.xz), fade=smoothstep(${S}.*.5,${S}.*.32,d);
        float s=(.34+.5*iOff.z)*(.6+.8*pat)*keep*fade; float a=iOff.w; vec3 q=position; q.x*=.085; q.y*=s; vec2 push=p-uFoe.xz; float pl=length(push); vec2 bend=vec2(sin(uTime*1.6+p.x*.25+p.y*.13),cos(uTime*1.3+p.y*.22))*.13*uWind+normalize(push+1e-4)*smoothstep(1.3,.2,pl)*.6; float t=position.y; vec3 w=vec3(p.x+cos(a)*q.x+bend.x*t*t*s*1.6,h+q.y*(1.-.18*t*length(bend)),p.y+sin(a)*q.x+bend.y*t*t*s*1.6); vWorld=w; vT=t; vHue=fract(iOff.z*7.+pat); gl_Position=projectionMatrix*viewMatrix*vec4(keep*fade>.01?w:vec3(0.,-9999.,0.),1.); }`,
    fragmentShader: /* glsl */ `varying vec3 vWorld; varying float vT,vHue; uniform vec3 cGrass,cDry,uAmb; uniform float uStrength; ${FOG_PARS} void main(){ vec3 c=mix(cGrass,cDry,vHue*.6)*(.35+1.1*vT); float back=pow(max(0.,dot(normalize(vWorld-uEye),uSunDir)),4.); c=c*(uSunColor*uStrength*(.6+uSunDir.y*.6)+uAmb)+c*uSunColor*back*vT*1.5; gl_FragColor=vec4(applyFog(c,vWorld),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; return mesh;
}
const FALLING: Record<Exclude<WeatherKind, 'clear'>, { color: [number, number, number]; size: number; speed: number; drift: number; stretch: number; additive: boolean; share: number }> = {
  snow: { color: [1, 1, 1], size: 0.045, speed: 1.6, drift: 0.8, stretch: 1, additive: false, share: 0.8 }, embers: { color: [2.6, 0.75, 0.14], size: 0.035, speed: -1.5, drift: 1.2, stretch: 1, additive: true, share: 0.5 }, petals: { color: [1, 0.72, 0.42], size: 0.06, speed: 0.9, drift: 1.3, stretch: 1, additive: false, share: 0.22 }, spores: { color: [0.75, 1.5, 0.5], size: 0.032, speed: -0.22, drift: 0.6, stretch: 1, additive: true, share: 0.4 }, mist: { color: [0.7, 1.3, 1.25], size: 0.022, speed: -0.3, drift: 0.7, stretch: 1, additive: true, share: 0.25 },
};
/** Everything that drifts or falls, moved entirely on the graphics card in a box that wraps around the camera. */
function precipitation(max: number) {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const o = new Float32Array(max * 4); for (let i = 0; i < o.length; i++) o[i] = Math.random(); g.setAttribute('iSeed', new InstancedBufferAttribute(o, 4)); g.instanceCount = 0;
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: world.uTime, uEye: world.uEye, uColor: { value: new Color() }, uSize: { value: 0 }, uSpeed: { value: 0 }, uDrift: { value: 0 }, uStretch: { value: 1 }, uAlpha: { value: 0 } },
    vertexShader: 'attribute vec4 iSeed; uniform float uTime,uSize,uSpeed,uDrift,uStretch; uniform vec3 uEye; varying vec2 vP; varying float vA; void main(){ vec3 B=vec3(34.,22.,34.); float sp=uSpeed*(.75+.5*iSeed.w); vec3 p=iSeed.xyz*B; p.y-=uTime*sp; p.x+=uTime*uDrift*abs(uSpeed)*.35+sin(uTime*(.6+iSeed.w)+iSeed.x*20.)*uDrift*step(uStretch,2.); p.z+=cos(uTime*(.5+iSeed.w*.8)+iSeed.y*20.)*uDrift*step(uStretch,2.); vec3 c=mod(p-uEye,B)-B*.5+uEye; vec3 f=normalize(uEye-c), up=uStretch>2.?normalize(vec3(uDrift*.35*-1.,1.,0.)):vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]), r=normalize(cross(up,f)); float s=uSize*(.6+.8*iSeed.w); vec3 w=c+r*position.x*s+up*position.y*s*uStretch; vP=position.xy; float d=length(c-uEye); vA=smoothstep(.6,2.4,d)*smoothstep(17.,10.,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
    fragmentShader: 'varying vec2 vP; varying float vA; uniform vec3 uColor; uniform float uAlpha,uStretch; void main(){ float a=uStretch>2.?(1.-abs(vP.x))*(1.-abs(vP.y))*.42:smoothstep(1.,.25,length(vP)); gl_FragColor=vec4(uColor,a*vA*uAlpha);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8;
  const set = (kind: WeatherKind, intensity: number, wind: number) => { if (kind === 'clear') { g.instanceCount = 0; return; } const f = FALLING[kind], u = m.uniforms; (u.uColor.value as Color).setRGB(...f.color); u.uSize.value = f.size; u.uSpeed.value = f.speed; u.uDrift.value = f.drift * (0.5 + 0.5 * wind); u.uStretch.value = f.stretch; u.uAlpha.value = Math.min(1, intensity * 1.2); g.instanceCount = Math.floor(Math.min(max, max * f.share * intensity)); const b = f.additive ? AdditiveBlending : NormalBlending; if (m.blending !== b) { m.blending = b; m.needsUpdate = true; } };
  return { mesh, set };
}
/** Banks of cloud that drift through the valleys below. */
function valleyClouds(l: ArenaLand) {
  const r = l.realm, n = r.clouds.count, g = new InstancedBufferGeometry(), plane = new PlaneGeometry(1, 1); g.index = plane.index; g.setAttribute('position', plane.attributes.position); g.setAttribute('uv', plane.attributes.uv); const o = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random(), d = r.clouds.low ? 40 + Math.random() * 330 : 150 + Math.random() * 250, x = Math.sin(a) * d, z = Math.cos(a) * d; o.set([x, r.clouds.low ? -34 - Math.random() * 46 : Math.max(l.land.at(x, z), r.water?.level ?? -99) + 12 + Math.random() * 26, z, 90 + Math.random() * 120], i * 4); } g.setAttribute('iPos', new InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...fogUniforms(), uTime: world.uTime, uNoise: { value: cloudTexture() }, cCloud: { value: new Color(r.palette.cloud).lerp(new Color(r.palette.fog), 0.5) }, uOpacity: { value: r.clouds.opacity }, uNear: { value: r.clouds.low ? 8 : 40 } }, vertexShader: 'attribute vec4 iPos; varying vec2 vUv; varying vec3 vWorld; varying float vSeed; uniform float uTime; uniform vec3 uEye; void main(){ vUv=uv; vSeed=fract(iPos.x*.37); vec3 c=iPos.xyz; c.x+=sin(uTime*.02+iPos.z)*24.; c.z+=cos(uTime*.017+iPos.x)*24.; vec3 f=normalize(uEye-c), r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r); vec3 w=c+r*position.x*iPos.w+u*position.y*iPos.w*.36; vWorld=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: `varying vec2 vUv; varying vec3 vWorld; varying float vSeed; uniform sampler2D uNoise; uniform vec3 cCloud; uniform float uTime,uOpacity,uNear; ${FOG_PARS} void main(){ vec2 p=vUv-.5; float n=texture2D(uNoise,vUv*.55+vSeed+uTime*.003).r*.7+texture2D(uNoise,vUv*1.4-vSeed).g*.45; float a=smoothstep(.5,.12,length(p*vec2(1.,1.15)))*smoothstep(.38,.8,n); float lit=.72+.5*(n-.5)+vUv.y*.25; float near=smoothstep(uNear,uNear*3.2,length(vWorld-uEye)); gl_FragColor=vec4(applyFog(cCloud*lit*(.55+.45*max(.2,uSunDir.y+.3)),vWorld),a*uOpacity*near);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; return mesh;
}
/** Shafts of light leaning away from the sun. Cones of dust, brightest where you look towards it. */
function lightShafts(l: ArenaLand): Mesh {
  const n = 9, g = new InstancedBufferGeometry(), cone = new CylinderGeometry(0.5, 1, 1, 14, 1, true).translate(0, -0.5, 0); g.index = cone.index; g.setAttribute('position', cone.attributes.position); g.setAttribute('uv', cone.attributes.uv); const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = i * 2.4, d = 13 + ((i * 7) % 11) * 2.6; o.set([Math.sin(a) * d, 0, Math.cos(a) * d, 1.4 + ((i * 5) % 4) * 0.7], i * 4); } g.setAttribute('iPos', new InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { ...fogUniforms(), uTime: world.uTime, uNoise: { value: cloudTexture() }, uDir: { value: new Vector3(...l.realm.sun).normalize() }, uPower: { value: l.realm.id === 'forest' ? 0.16 : 0.05 } }, vertexShader: 'attribute vec4 iPos; uniform vec3 uDir; varying vec2 vUv; varying vec3 vN,vWorld; varying float vSeed; void main(){ vUv=uv; vSeed=fract(iPos.x*.31+iPos.z*.17); vec3 s=normalize(cross(uDir,vec3(.2,.1,1.))), t=cross(s,uDir); float len=30.; vec3 c=vec3(iPos.x,-1.,iPos.z)+uDir*len; vec3 p=c+(s*position.x+t*position.z)*iPos.w+uDir*position.y*len; vN=normalize(s*position.x+t*position.z); vWorld=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: `varying vec2 vUv; varying vec3 vN,vWorld; varying float vSeed; uniform sampler2D uNoise; uniform float uTime,uPower; ${FOG_PARS} void main(){ vec3 v=normalize(uEye-vWorld); float soft=pow(abs(dot(normalize(vN),v)),2.2); float dust=.6+.5*texture2D(uNoise,vec2(vUv.x*.8+vSeed,vUv.y*.4-uTime*.012)).r; float ends=smoothstep(0.,.3,vUv.y)*smoothstep(1.,.5,vUv.y); float near=smoothstep(3.,11.,length(vWorld-uEye)); float toward=.35+.65*pow(max(0.,dot(-v,uSunDir)),2.); gl_FragColor=vec4(uSunColor*soft*dust*ends*near*toward*uPower,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7; cone.dispose(); return mesh;
}
/** Marked ground that plays a part in the fight: ice to slide on, water to stand in, wind to ride. */
function features(id: ArenaId): Mesh[] {
  return ARENAS[id].features.map((f) => {
    const m = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ...fogUniforms(), uTime: world.uTime, uNoise: { value: cloudTexture() }, uKind: { value: f.kind === 'pool' ? 0 : f.kind === 'slick' ? 1 : 2 } }, vertexShader: 'varying vec2 vP; varying vec3 vWorld; void main(){ vP=uv*2.-1.; vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `varying vec2 vP; varying vec3 vWorld; uniform float uTime,uKind; uniform sampler2D uNoise; ${FOG_PARS} void main(){ float n=texture2D(uNoise,vWorld.xz*.09).r, r=length(vP)+(n-.5)*.34; if(r>1.) discard; vec3 v=normalize(uEye-vWorld), c; float a=smoothstep(1.,.86,r); vec2 w1=texture2D(uNoise,vWorld.xz*.13+uTime*.02).rg-.5, w2=texture2D(uNoise,vWorld.xz*.31-uTime*.028).gb-.5;
        if(uKind<.5){ vec3 nn=normalize(vec3((w1.x+w2.x)*.34,1.,(w1.y+w2.y)*.34)); float f=.05+.95*pow(1.-max(0.,dot(nn,v)),4.); vec3 rr=reflect(-v,nn); c=mix(vec3(.05,.1,.06),mix(uFogColor,vec3(.55,.75,.85),clamp(rr.y,0.,1.)),f)+uSunColor*pow(max(0.,dot(rr,uSunDir)),140.)*3.; float cau=pow(1.-abs(w1.x+w2.y)*2.,9.); c+=uSunColor*cau*.05; a*=.82; c+=vec3(.5)*smoothstep(.93,.99,r)*.25; }
        else if(uKind<1.5){ vec3 nn=normalize(vec3((n-.5)*.12,1.,.02)); float f=.06+.94*pow(1.-max(0.,dot(nn,v)),4.); vec3 rr=reflect(-v,nn); float crk=smoothstep(.02,.0,abs(texture2D(uNoise,vWorld.xz*.17).g-.5)); c=mix(vec3(.1,.24,.34),vec3(.6,.8,1.),f)+uSunColor*pow(max(0.,dot(rr,uSunDir)),260.)*3.+crk*.3; a*=.86; }
        else { float an=atan(vP.y,vP.x); float sw=texture2D(uNoise,vec2(an*.32+r-uTime*.14,r*.7-uTime*.3)).g; c=vec3(.55,1.,.95)*(.5+1.6*smoothstep(.5,.72,sw)); a=smoothstep(1.,.7,r)*(.25+.5*smoothstep(.5,.7,sw)); }
        gl_FragColor=vec4(applyFog(c,vWorld),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const mesh = new Mesh(new CircleGeometry(f.r * 1.12, 48).rotateX(-Math.PI / 2), m); mesh.position.set(f.x, 0.02, f.z); mesh.renderOrder = 1; return mesh;
  });
}
export interface WorldQuality { shadow: number; grass: number; props: number; far: number; weather: number; lod: number; clouds: boolean; shafts: boolean }
const LIGHTS = 3;

/** A complete arena: sky and light, land, buildings, plants, water, weather, and the pieces the fight can break. */
export class ArenaWorld {
  readonly group = new Group(); readonly land: ArenaLand; readonly pulse = { value: 0 }; readonly fire: { x: number; y: number; z: number; size: number }[];
  private readonly sun: DirectionalLight; private readonly target = new Object3D(); private readonly chunks: ChunkManager; private readonly field: PropField; private readonly trash: { dispose(): void }[] = []; private readonly lamps: PointLight[]; private readonly grassFoe: number[] | null; private readonly obstacles: (Object3D | null)[] = []; private readonly stone: MeshStandardMaterial; private readonly env: WebGLRenderTarget; private readonly right = new Vector3(); private readonly up = new Vector3(); private clock = 0;

  constructor(readonly id: ArenaId, gl: WebGLRenderer, private readonly scene: Scene, q: WorldQuality) {
    const land = (this.land = buildArena(id)), r = land.realm, p = r.palette, own = <T extends Mesh>(m: T): T => { this.group.add(m); this.trash.push(m.geometry, m.material as MeshStandardMaterial); return m; };
    world.uSunDir.value.set(...r.sun).normalize(); world.uSunColor.value.set(p.sun).multiplyScalar(0.95); world.uFogColor.value.set(p.fog); world.uFogDensity.value = p.fogDensity; world.uGroundFog.value = p.groundFog; world.uFogBase.value = r.clouds.low ? -40 : -5; world.uWind.value = r.wind; world.uWet.value = 0; world.uFlash.value = 0;
    const sun = (this.sun = new DirectionalLight(p.sun, p.sunPower)); sun.target = this.target; if (q.shadow) { sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); const c = sun.shadow.camera; c.left = c.bottom = -REACH; c.right = c.top = REACH; c.near = 1; c.far = 230; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.intensity = 0.93; }
    this.group.add(sun, this.target, new HemisphereLight(p.ambientSky, p.ambientGround, p.ambient));
    const dome = own(new Mesh(new SphereGeometry(1, 48, 24), skyMaterial(p))); dome.frustumCulled = false; dome.renderOrder = -10; dome.scale.setScalar(900); if (p.moon) dome.material.uniforms.uMoon.value = 1;
    // Reflections and soft light come from this same sky.
    const box = new Scene(), copy = new Mesh(dome.geometry, dome.material); copy.frustumCulled = false; box.add(copy); const pmrem = new PMREMGenerator(gl), tone = gl.toneMapping; gl.toneMapping = 0; this.env = pmrem.fromScene(box, 0.02, 0.1, 50); gl.toneMapping = tone; pmrem.dispose(); scene.environment = this.env.texture; scene.environmentIntensity = 0.95;

    const ground = terrainMaterial(r); this.trash.push(ground); this.chunks = new ChunkManager(land.land, ground, q.lod); this.field = new PropField(land, q.props * q.far, q.shadow > 0); this.group.add(this.chunks.group, this.field.group); this.fire = this.field.flames;
    const face = stageMaterial(r, this.pulse), top = r.stage; this.trash.push(face); for (let i = 0; i < top.steps; i++) { const rad = top.radius + (top.steps - 1 - i) * 0.9, h = top.rise + (i ? 0 : 3), g = new CylinderGeometry(rad, rad + 0.05, h, 96), m = new Mesh(g, face); m.position.y = -top.rise * (top.steps - 1 - i) - h / 2; m.receiveShadow = true; this.group.add(m); this.trash.push(g); }
    const heights = heightTexture(land); this.trash.push(heights); if (r.water) { const w = own(new Mesh<BufferGeometry, ShaderMaterial>(new PlaneGeometry(land.land.size, land.land.size, 1, 1).rotateX(-Math.PI / 2), waterMaterial(r.water.color, r.water.deep, r.water.kind, heights, land.land.size, { horizon: new Color(p.horizon), zenith: new Color(p.zenith) }))); w.position.y = r.water.level; w.renderOrder = 2; }
    for (const f of r.falls ?? []) { const m = own(new Mesh(new PlaneGeometry(f.width, f.height, 8, 12), fallsMaterial(f.frozen ? '#8fc4de' : r.water?.color ?? '#9fd0e8', !!f.frozen))); m.position.set(f.x, f.top - f.height / 2, f.z); m.rotation.y = f.yaw; m.renderOrder = 3; }
    if (q.grass > 0 && r.ground.grassAmount > 0) { const b = own(grass(land, heights, q.grass)); this.grassFoe = b.material.uniforms.uFoe.value as number[]; } else this.grassFoe = null;
    const falling = precipitation(Math.round(2400 * q.weather)); own(falling.mesh); falling.set(r.weather, r.weather === 'snow' ? 1 : 0.8, r.wind); if (q.clouds) own(valleyClouds(land)); if (q.shafts && r.id !== 'volcano' && !p.moon) own(lightShafts(land)); for (const f of features(id)) own(f);
    if (this.fire.length) own(flames(this.fire)); this.lamps = Array.from({ length: LIGHTS }, () => { const l = new PointLight(r.flame ?? '#ffb066', 0, 16, 1.7); this.group.add(l); return l; });
    this.stone = architectureMaterial(r); this.trash.push(this.stone);
  }
  /** Shows the breakable pieces the simulation says are standing. */
  syncProps(props: readonly SimProp[]) {
    props.forEach((p, i) => { let m = this.obstacles[i]; if (!m) { m = new Mesh(obstacleGeometry(p.kind, p.r, p.h), this.stone); m.position.set(p.x, 0, p.z); m.rotation.y = p.kind === 'rock' ? p.x * 3 : Math.atan2(p.x, p.z); m.castShadow = m.receiveShadow = true; this.obstacles[i] = m; this.group.add(m); } m.visible = p.hp > 0; });
  }
  update(dt: number, camera: Camera, focus: { x: number; y: number; z: number }) {
    world.uTime.value += dt; world.uEye.value.setFromMatrixPosition(camera.matrixWorld); this.chunks.update(camera); this.field.update(camera); this.pulse.value = Math.max(0, this.pulse.value - dt * 1.3); world.uFlash.value = Math.max(0, world.uFlash.value - dt * 4); if (this.grassFoe) { this.grassFoe[0] = focus.x; this.grassFoe[1] = focus.y; this.grassFoe[2] = focus.z; }
    // The shadow box follows the fight in whole texels, so edges do not crawl.
    const d = world.uSunDir.value, size = this.sun.shadow.mapSize.x || 1024, texel = (REACH * 2) / size; this.right.set(d.z, 0, -d.x).normalize(); this.up.crossVectors(d, this.right); const a = focus.x * this.right.x + focus.z * this.right.z, b = focus.x * this.up.x + focus.z * this.up.z, da = Math.round(a / texel) * texel - a, db = Math.round(b / texel) * texel - b;
    this.target.position.set(focus.x, 0, focus.z).addScaledVector(this.right, da).addScaledVector(this.up, db); this.sun.position.copy(this.target.position).addScaledVector(d, 110); this.target.updateMatrixWorld(); this.sun.intensity = this.land.realm.palette.sunPower + world.uFlash.value * 3;
    if ((this.clock -= dt) <= 0) { this.clock = 0.4; const near = [...this.fire].sort((p, q) => Math.hypot(p.x - focus.x, p.z - focus.z) - Math.hypot(q.x - focus.x, q.z - focus.z)); this.lamps.forEach((l, i) => { const f = near[i]; if (f && Math.hypot(f.x - focus.x, f.z - focus.z) < 40) { l.position.set(f.x, f.y + 0.3, f.z); l.userData.power = 16 + 16 * f.size; } else l.userData.power = 0; }); }
    const t = world.uTime.value; this.lamps.forEach((l, i) => { l.intensity = ((l.userData.power as number | undefined) ?? 0) * (0.85 + 0.15 * Math.sin(t * 11 + i * 2) * Math.sin(t * 7.3 + i)); });
  }
  /** Lights the whole arena for an instant, as lightning does. */
  flash(v: number) { world.uFlash.value = Math.max(world.uFlash.value, v); }
  dispose() { this.group.removeFromParent(); this.chunks.dispose(); this.field.dispose(); this.trash.forEach((d) => d.dispose()); this.sun.dispose(); this.env.dispose(); if (this.scene.environment === this.env.texture) this.scene.environment = null; }
}
/** Half the width of the ground that receives sharp shadows, in metres. */
const REACH = 30;

