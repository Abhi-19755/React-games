import { AdditiveBlending, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, ShaderMaterial, Vector3 } from 'three';
import type { Element, Vec3 } from '../data/types';
import { cloudTexture } from '../utils/textures';
import { fogUniforms, FOG_PARS, world } from '../shaders/common';

export type ParticleShape = 'glow' | 'spark' | 'smoke' | 'shard' | 'leaf';
const SHAPE: Record<ParticleShape, number> = { glow: 0, spark: 1, smoke: 2, shard: 3, leaf: 4 };
export interface Burst { shape: ParticleShape; count: number; at: Vec3; /** Random offset around `at`. */ spread?: number; /** Main direction, and how far from it particles stray (0 a beam, 1 every way). */ dir?: Vec3; stray?: number; speed: [number, number]; life: [number, number]; size: [number, number]; color: [number, number, number]; color2?: [number, number, number]; gravity?: number; drag?: number; /** Grows by this factor over its life. */ grow?: number; swirl?: number }

/**
 * Particles are written once, when they are born, and moved entirely by the vertex shader.
 * Each layer is a ring buffer: when it is full the oldest particle is replaced, so the count can never run away.
 */
class Layer {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; private readonly attrs: InstancedBufferAttribute[]; private next = 0; private from = -1; private count = 0; alive = 0;
  constructor(private readonly size: number, additive: boolean) {
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.attrs = ['aPos', 'aVel', 'aCol', 'aMisc', 'aEnd'].map((n) => { const a = new InstancedBufferAttribute(new Float32Array(size * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(n, a); return a; }); this.attrs[0].array.fill(-1e6); g.instanceCount = size;
    const m = new ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? AdditiveBlending : NormalBlending, uniforms: { ...fogUniforms(), uTime: { value: 0 }, uNoise: { value: cloudTexture() }, uLit: { value: 1 } },
      // aPos: xyz birth place, w birth time. aVel: xyz, w life. aCol: rgb, w size. aMisc: gravity, drag, shape, growth. aEnd: rgb, w swirl.
      vertexShader: /* glsl */ `attribute vec4 aPos,aVel,aCol,aMisc,aEnd; uniform float uTime; uniform vec3 uEye; varying vec2 vP; varying vec4 vC; varying float vShape,vSeed,vAge; varying vec3 vWorld;
        void main(){ float age=uTime-aPos.w, t=age/aVel.w; if(t<0.||t>1.){ gl_Position=vec4(2.,2.,2.,1.); return; } float d=aMisc.y, k=d>.001?(1.-exp(-d*age))/d:age; vec3 c=aPos.xyz+aVel.xyz*k+vec3(0.,-.5*aMisc.x*age*age,0.); float sw=aEnd.w; if(abs(sw)>.001){ float a=sw*age; vec2 o=aVel.xz*k; c.xz=aPos.xz+vec2(o.x*cos(a)-o.y*sin(a),o.x*sin(a)+o.y*cos(a)); }
          vShape=aMisc.z; vSeed=fract(aPos.x*13.7+aPos.z*7.1+aPos.w*3.3); vAge=t; vP=position.xy; float s=aCol.w*(1.+aMisc.w*t); if(vShape<1.5) s*=1.-t*t; vec3 f=normalize(uEye-c), r, u; if(vShape>.5&&vShape<1.5){ vec3 v=aVel.xyz*exp(-d*age)-vec3(0.,aMisc.x*age,0.); float l=length(v); u=l>.02?v/l:vec3(0.,1.,0.); if(abs(dot(u,f))>.998) u=normalize(u+vec3(.05,.03,.04)); r=normalize(cross(u,f)); c+=r*position.x*s*.22+u*position.y*(s+l*.028); } else { r=normalize(cross(vec3(0.,1.,0.),f)); u=cross(f,r); float a=vSeed*6.28+(vShape>2.5?age*(vSeed-.5)*14.:age*(vSeed-.5)*1.2); vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy; c+=(r*q.x+u*q.y)*s; }
          vC=vec4(mix(aCol.rgb,aEnd.rgb,t),1.); vWorld=c; gl_Position=projectionMatrix*viewMatrix*vec4(c,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec4 vC; varying float vShape,vSeed,vAge; varying vec3 vWorld; uniform sampler2D uNoise; uniform float uLit; ${FOG_PARS}
        void main(){ float r=length(vP), a; vec3 c=vC.rgb; if(vShape<.5) a=pow(max(0.,1.-r),2.3)*(1.-vAge*vAge); else if(vShape<1.5) a=(1.-abs(vP.x))*smoothstep(1.,.2,abs(vP.y)); else if(vShape<2.5){ float n=texture2D(uNoise,vP*.22+vSeed+vAge*.06).r; a=smoothstep(1.,.15,r+(n-.5)*1.1)*smoothstep(0.,.1,vAge)*pow(1.-vAge,1.4)*.62; c*=.6+.8*n; } else if(vShape<3.5){ float e=max(abs(vP.x)*(.8+vSeed*.5),abs(vP.y+vP.x*.3)*1.1); a=step(e,.72)*smoothstep(1.,.8,vAge); c*=.6+.55*step(vP.x+vP.y,.1); } else { a=step(length(vP*vec2(1.,2.2)),.8)*smoothstep(1.,.75,vAge); c*=.7+.4*step(0.,vP.x); }
          a*=smoothstep(.5,1.9,length(vWorld-uEye)); ${additive ? 'gl_FragColor=vec4(c*a,a);' : 'gl_FragColor=vec4(applyFog(c*uLit,vWorld),a);'}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.mesh = new Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 11 : 10;
  }
  write(p: number[][]) { const i = this.next; for (let k = 0; k < 5; k++) (this.attrs[k].array as Float32Array).set(p[k], i * 4); if (this.from < 0) this.from = i; this.count++; this.next = (i + 1) % this.size; }
  /** Sends only the particles born since the last frame. */
  flush(time: number) { this.mesh.material.uniforms.uTime.value = time; if (this.from < 0) return; const n = Math.min(this.count, this.size); for (const a of this.attrs) { a.clearUpdateRanges(); if (this.from + n <= this.size) a.addUpdateRange(this.from * 4, n * 4); else { a.addUpdateRange(this.from * 4, (this.size - this.from) * 4); a.addUpdateRange(0, (this.from + n - this.size) * 4); } a.needsUpdate = true; } this.from = -1; this.count = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
/** Bright and faded colours for each element. Values above 1 bloom. */
export const ELEMENT_COLOR: Record<Element, [[number, number, number], [number, number, number]]> = { fire: [[3.6, 1.05, 0.12], [1.6, 0.1, 0.01]], earth: [[1.1, 0.75, 0.42], [0.35, 0.24, 0.15]], thunder: [[3, 2.4, 0.9], [1.2, 0.7, 0.1]], wind: [[0.6, 2.2, 1.3], [0.1, 0.7, 0.45]], celestial: [[2.4, 2.5, 2.9], [0.5, 1.3, 1.4]], poison: [[0.8, 2, 0.2], [0.15, 0.5, 0.05]], ice: [[1.2, 2.1, 3], [0.2, 0.6, 1.3]], lightning: [[1.6, 2.1, 3.4], [0.25, 0.4, 1.6]], physical: [[2.6, 2.1, 1.4], [1, 0.45, 0.12]], spirit: [[1.1, 2.6, 0.9], [0.1, 0.7, 0.4]] };

export class ParticleSystem {
  readonly group = new Group(); private readonly glow: Layer; private readonly matter: Layer; time = 0; private readonly v = new Vector3(); /** Scales every burst, by graphics quality. */ density = 1;
  constructor(size: number) { this.glow = new Layer(size, true); this.matter = new Layer(Math.round(size * 0.6), false); this.group.add(this.matter.mesh, this.glow.mesh); this.density = Math.min(1.3, size / 5000 + 0.25); }
  emit(b: Burst) {
    const layer = b.shape === 'glow' || b.shape === 'spark' ? this.glow : this.matter, n = b.count < 1 ? (Math.random() < b.count ? 1 : 0) : Math.max(1, Math.round(b.count * this.density)), r = (a: [number, number]) => a[0] + (a[1] - a[0]) * Math.random(), s = b.spread ?? 0, c2 = b.color2 ?? b.color, stray = b.stray ?? 1;
    for (let i = 0; i < n; i++) { const v = this.v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize(); if (b.dir) v.multiplyScalar(stray).add(b.dir as Vector3).normalize(); v.multiplyScalar(r(b.speed)); layer.write([[b.at.x + (Math.random() - 0.5) * s * 2, b.at.y + (Math.random() - 0.5) * s * 2, b.at.z + (Math.random() - 0.5) * s * 2, this.time - Math.random() * 0.016], [v.x, v.y, v.z, r(b.life)], [b.color[0], b.color[1], b.color[2], r(b.size)], [b.gravity ?? 0, b.drag ?? 0, SHAPE[b.shape], b.grow ?? 0], [c2[0], c2[1], c2[2], b.swirl ?? 0]]); }
  }
  update(dt: number) { this.time += dt; this.matter.mesh.material.uniforms.uLit.value = 0.35 + 0.65 * Math.min(1.2, world.uSunColor.value.g + 0.2); this.glow.flush(this.time); this.matter.flush(this.time); }
  dispose() { this.glow.dispose(); this.matter.dispose(); this.group.clear(); }
}
