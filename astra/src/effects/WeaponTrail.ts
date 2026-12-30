import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, type Vector3 } from 'three';
import { cloudTexture } from '../utils/textures';
import { world } from '../shaders/common';

const N = 22;
/** Ribbon swept out by a blade. Fades from hot at the edge to nothing at the tail. */
export class WeaponTrail {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>; private readonly pos = new Float32Array(N * 6); private readonly age = new Float32Array(N * 2).fill(1); private filled = 0; private power = 0;
  constructor(color: string, hot: string) {
    const g = new BufferGeometry(), idx: number[] = [], uv = new Float32Array(N * 4); for (let i = 0; i < N; i++) { uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4); if (i < N - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage)); g.setAttribute('aAge', new BufferAttribute(this.age, 1).setUsage(DynamicDrawUsage)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { cA: { value: new Color(hot) }, cB: { value: new Color(color) }, uPower: { value: 0 }, uTime: world.uTime, uNoise: { value: cloudTexture() } }, vertexShader: 'attribute float aAge; varying vec2 vUv; varying float vAge; void main(){ vUv=uv; vAge=aAge; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vUv; varying float vAge; uniform vec3 cA,cB; uniform float uPower,uTime; uniform sampler2D uNoise; void main(){ float n=texture2D(uNoise,vec2(vUv.x*1.2-uTime*1.4,vUv.y*.6)).g; float a=pow(1.-vAge,1.5)*smoothstep(0.,.5,vUv.y+(n-.5)*.7)*uPower; float edge=smoothstep(.72,1.,vUv.y); vec3 c=mix(cB,cA,edge+(1.-vAge)*.25)*(1.1+edge*2.6); gl_FragColor=vec4(c*a*(.55+.75*n),a); }' })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 12;
  }
  tint(color: string, hot: string) { (this.mesh.material.uniforms.cB.value as Color).set(color); (this.mesh.material.uniforms.cA.value as Color).set(hot); }
  update(dt: number, base: Vector3, tip: Vector3, power: number) {
    if (power <= 0 && this.power <= 0.01) { this.mesh.visible = false; this.filled = 0; return; } const jump = this.filled && Math.hypot(this.pos[3] - tip.x, this.pos[4] - tip.y, this.pos[5] - tip.z) > 4; if (!this.filled || jump) { for (let i = 0; i < N; i++) { base.toArray(this.pos, i * 6); tip.toArray(this.pos, i * 6 + 3); } this.age.fill(1); this.filled = 1; }
    this.power += (power - this.power) * Math.min(1, dt * (power > this.power ? 40 : 9)); this.pos.copyWithin(6, 0, (N - 1) * 6); this.age.copyWithin(2, 0, (N - 1) * 2); base.toArray(this.pos, 0); tip.toArray(this.pos, 3); this.age[0] = this.age[1] = 0; for (let i = 2; i < this.age.length; i++) this.age[i] = Math.min(1, this.age[i] + dt * 4.6);
    this.mesh.visible = true; this.mesh.material.uniforms.uPower.value = this.power; this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.aAge.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
