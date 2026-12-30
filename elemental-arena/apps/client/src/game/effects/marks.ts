import type { Strike, Zone } from '@ea/simulation';
import type { ZoneKind } from '@ea/config';
import { DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { ObjectPool } from '../pool';
import { FOG_PARS, fogUniforms, world } from '../shaders/common';
import { cloudTexture } from '../shaders/textures';

/** 0 warning, 1 fire, 2 molten, 3 ice, 4 water, 5 electric, 6 cracks, 7 mud, 8 swirl, 9 scorch, 10 frost, 11 seismic ring, 12 target. */
const KIND: Partial<Record<ZoneKind, number>> = { flame: 1, fireWall: 1, pool: 4, ice: 3, rubble: 6, electric: 5, molten: 2, mud: 7, vacuum: 8, tornado: 8, dust: 8, geyser: 2 };
const FRAG = /* glsl */ `varying vec2 vP; varying vec3 vWorld; uniform sampler2D uNoise; uniform float uTime,uKind,uFade,uT,uSeed,uFoe,uAspect; uniform vec3 uColor; ${FOG_PARS}
  float N(vec2 p){ return texture2D(uNoise,p).r; } float M(vec2 p){ return texture2D(uNoise,p).g; }
  void main(){ vec2 p=vP; float r=length(p), an=atan(p.y,p.x); vec2 w=vWorld.xz; float n=N(w*.14+uSeed), m=M(w*.33-uSeed), rough=r+(n-.5)*.55; vec3 c=uColor; float a=0.; bool lit=false;
    if(uKind<.5){ if(r>1.) discard; vec3 hue=mix(uColor,vec3(1.8,.22,.06),uFoe); float rim=smoothstep(.935,.965,r)*smoothstep(1.,.985,r), fill=smoothstep(uT,uT-.05,r), tick=step(.5,fract(an*3.8197+uTime*.5))*smoothstep(.85,.87,r)*smoothstep(.91,.89,r), beat=.75+.25*sin(uTime*(8.+uT*26.)); a=(rim*1.1+fill*(.2+.12*m)+tick*.55+.05)*beat*mix(.45,1.,uFoe); c=hue*(1.+fill*.35); }
    else if(uKind<1.5){ if(uAspect>1.01){ rough=max(abs(p.x)*1.02,abs(p.y))+(n-.5)*.5; } float e=smoothstep(1.,.7,rough); float f=M(w*.42+vec2(uTime*.05,-uTime*.12)), g=N(w*.8-vec2(0.,uTime*.16)); float hot=smoothstep(.4,.68,f*.62+g*.46); a=e*(.5+.5*hot)*uFade; c=mix(vec3(.05,.012,.004),mix(vec3(1.7,.3,.03),vec3(3.1,1.4,.3),hot),hot); }
    else if(uKind<2.5){ float e=smoothstep(1.,.8,rough); float f=N(w*.2+uTime*.01), v=smoothstep(.09,.0,abs(M(w*.4)-.5)); float cr=smoothstep(.45,.6,f); a=e*uFade; c=mix(vec3(2.7,.85,.1),vec3(.055,.028,.022),cr*(1.-v)); c+=vec3(1.4,.3,.02)*smoothstep(.65,.9,rough)*.6; }
    else if(uKind<3.5||(uKind>9.5&&uKind<10.5)){ float grow=smoothstep(0.,1.,uT*1.6-r*.7+(m-.5)*.4); float vein=smoothstep(.035,.0,abs(N(w*.34)-.5)), star=pow(abs(sin(an*9.+n*7.)),7.)*smoothstep(.5,1.,r); vec3 v=normalize(uEye-vWorld); float gl=pow(max(0.,dot(reflect(-v,normalize(vec3((m-.5)*.3,1.,(n-.5)*.3))),uSunDir)),80.); float e=smoothstep(1.02,.86,rough+star*.12); a=e*grow*uFade*(.72+.28*vein); c=mix(vec3(.26,.52,.72),vec3(.86,.96,1.),clamp(vein+star*.7+m*.35,0.,1.))*(.45+uSunColor*.4)+gl*1.5; lit=true; }
    else if(uKind<4.5){ float e=smoothstep(1.,.88,rough); vec2 q=vec2(N(w*.25+uTime*.03),M(w*.4-uTime*.04))-.5; vec3 v=normalize(uEye-vWorld), nn=normalize(vec3(q.x*.5,1.,q.y*.5)), rr=reflect(-v,nn); float f=.06+.94*pow(1.-max(0.,dot(nn,v)),4.); c=mix(vec3(.02,.09,.13),uFogColor*.8+vec3(.1,.2,.3),f)+uSunColor*pow(max(0.,dot(rr,uSunDir)),120.)*2.5; c+=vec3(.4,.7,.85)*smoothstep(.86,.97,rough)*.4; a=e*uFade*.8; lit=true; }
    else if(uKind<5.5){ float e=smoothstep(1.,.86,rough); float t=floor(uTime*22.); float z=abs(N(w*.3+t*.37)-.5), z2=abs(M(w*.55-t*.21)-.5); float arc=smoothstep(.028,.0,z)+smoothstep(.02,.0,z2)*.7; a=e*uFade*(.42+arc); c=vec3(.05,.08,.18)+vec3(1.5,1.,3.2)*arc; }
    else if(uKind<6.5){ float s=abs(sin(an*3.+(n-.5)*5.+uSeed*9.)); float ray=smoothstep(.13+.1*r,.0,s*r)*smoothstep(1.,.35,r), web=smoothstep(.03,.0,abs(N(w*.3)-.5))*smoothstep(1.,.5,r); a=(clamp(ray+web,0.,1.)*.85+smoothstep(1.,.2,rough)*.22)*uFade; c=mix(vec3(.10,.085,.07),vec3(.02,.016,.012),clamp(ray+web,0.,1.)); lit=true; }
    else if(uKind<7.5){ float e=smoothstep(1.,.8,rough); a=e*uFade*.94; float wet=pow(max(0.,dot(reflect(-normalize(uEye-vWorld),normalize(vec3((m-.5)*.8,1.,(n-.5)*.8))),uSunDir)),30.); c=vec3(.13,.085,.045)*(.5+.9*m)+uSunColor*wet*.6; lit=true; }
    else if(uKind<8.5){ if(r>1.) discard; float s=M(vec2(an*.3183+r*1.3-uTime*.5,r*.7+uTime*.35)); float line=smoothstep(.52,.72,s); a=(line*.55+smoothstep(.95,1.,r)*.3)*smoothstep(1.,.75,r)*smoothstep(0.,.25,r)*uFade; c=uColor*(.6+line); }
    else if(uKind<9.5){ float e=smoothstep(1.,.25,rough); a=e*.8*min(1.,uFade*2.); float em=smoothstep(.55,.7,M(w*.6))*smoothstep(.7,.1,r)*max(0.,uFade*2.-1.); c=vec3(.014,.011,.01)+vec3(2.2,.5,.05)*em; }
    else if(uKind<11.5){ if(r>1.) discard; float b=abs(r-uT); float band=smoothstep(.085,.0,b), back=smoothstep(uT-.4,uT,r)*step(r,uT); float cr=smoothstep(.05,.0,abs(N(w*.3)-.5)); a=(band+back*(.2+cr*.6))*uFade; c=uColor*(band*1.5+.3)+vec3(.8,.5,.2)*cr*back; }
    else { if(r>1.) discard; float g=fract(an*.6366+uTime*.12); float rim=smoothstep(.8,.84,r)*smoothstep(.96,.92,r)*step(.35,g); a=rim*.85*uFade; c=uColor*1.3; }
    gl_FragColor=vec4(lit?applyFog(c,vWorld):c,clamp(a,0.,1.));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
interface Mark { mesh: Mesh<PlaneGeometry, ShaderMaterial>; key: number; left: number; full: number }
/** Everything painted on the floor: warnings, burning and frozen ground, water, cracks and what they leave behind. */
export class Marks {
  readonly group = new Group(); private readonly plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2); private readonly pool: ObjectPool<Mark>; private readonly held = new Map<number, Mark>(); private layer = 0;
  constructor(size = 90) {
    this.pool = new ObjectPool<Mark>(() => { const m = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { ...fogUniforms(), uTime: world.uTime, uNoise: { value: cloudTexture() }, uKind: { value: 0 }, uFade: { value: 1 }, uT: { value: 0 }, uSeed: { value: 0 }, uFoe: { value: 0 }, uAspect: { value: 1 }, uColor: { value: [1, 1, 1] } }, vertexShader: 'varying vec2 vP; varying vec3 vWorld; void main(){ vP=uv*2.-1.; vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: FRAG }), mesh = new Mesh(this.plane, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; this.group.add(mesh); return { mesh, key: -1, left: 0, full: 1 }; }, size, (m) => { m.mesh.visible = false; if (this.held.get(m.key) === m) this.held.delete(m.key); m.key = -1; });
  }
  private put(m: Mark, kind: number, x: number, z: number, rx: number, rz: number, yaw: number, color: readonly number[], seed: number) { const u = m.mesh.material.uniforms; u.uKind.value = kind; u.uColor.value = color; u.uSeed.value = seed; u.uFade.value = 1; u.uT.value = 0; u.uAspect.value = rx / rz; m.mesh.position.set(x, 0.03 + (this.layer = (this.layer + 1) % 24) * 0.0012, z); m.mesh.scale.set(rx, 1, rz); m.mesh.rotation.y = yaw; m.mesh.visible = true; }
  /** A mark that fades by itself: 9 scorch, 10 frost, 6 cracks. */
  stamp(kind: 6 | 9 | 10, x: number, z: number, r: number, seconds: number) { const m = this.pool.acquire(); m.key = -1; m.left = m.full = seconds; this.put(m, kind, x, z, r, r, Math.random() * 6.28, [1, 1, 1], Math.random()); m.mesh.material.uniforms.uT.value = 1; }
  sync(zones: readonly Zone[], strikes: readonly Strike[], myTeam: number, color: (owner: number) => readonly number[]) {
    for (const z of zones) { if (z.owner === -1 && z.team === -5) continue; const kind = KIND[z.kind]; if (kind === undefined) continue; let m = this.held.get(z.id); if (!m) { m = this.pool.acquire(); m.key = z.id; this.held.set(z.id, m); this.put(m, kind, z.x, z.z, (z.half || z.r) * 1.08, z.r * (z.half ? 1.5 : 1.08), z.yaw, color(z.owner), (z.id * 0.137) % 1); } m.left = m.full = 0.35; const u = m.mesh.material.uniforms, age = z.age - z.delay; m.mesh.position.x = z.x; m.mesh.position.z = z.z; m.mesh.scale.set((z.half || z.r) * 1.08, 1, z.r * (z.half ? 1.5 : 1.08)); u.uT.value = Math.min(1, age / 24); u.uFade.value = Math.min(1, Math.max(0, age / 10), Math.max(0, (z.life - age) / 45)); }
    for (const s of strikes) { let m = this.held.get(s.id); const ring = s.kind === 'ring'; if (!m) { m = this.pool.acquire(); m.key = s.id; this.held.set(s.id, m); this.put(m, ring ? 11 : 0, s.x, s.z, s.r, s.r, 0, color(s.owner), 0); m.mesh.material.uniforms.uFoe.value = s.team !== myTeam ? 1 : 0; } m.left = m.full = ring ? 0.3 : 0.12; m.mesh.material.uniforms.uT.value = ring ? Math.min(1, (0.6 + (14 * s.age) / 60) / s.r) : Math.min(1, s.age / Math.max(1, s.delay)); }
  }
  update(dt: number) { this.pool.sweep((m) => { m.left -= dt; if (m.key < 0) m.mesh.material.uniforms.uFade.value = Math.max(0, Math.min(1, m.left / (m.full * 0.5))); else if (m.left < m.full - dt * 2) m.mesh.material.uniforms.uFade.value *= 0.86; return m.left > 0; }); }
  clear() { this.pool.clear(); }
  dispose() { this.group.children.forEach((c) => ((c as Mesh).material as ShaderMaterial).dispose()); this.plane.dispose(); this.group.clear(); }
}
