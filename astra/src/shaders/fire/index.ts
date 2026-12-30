import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { cloudTexture } from '../../utils/textures';
import { world } from '../common';

/** Upright flames that face the camera, one draw call for every lamp and brazier in the realm. */
export function flames(list: { x: number; y: number; z: number; size: number }[]): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const plane = new PlaneGeometry(1, 1.5).translate(0, 0.45, 0), g = new InstancedBufferGeometry(); g.index = plane.index; g.setAttribute('position', plane.attributes.position); g.setAttribute('uv', plane.attributes.uv); g.setAttribute('iPos', new InstancedBufferAttribute(new Float32Array(list.flatMap((f) => [f.x, f.y, f.z, f.size])), 4)); g.instanceCount = list.length;
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: world.uTime, uNoise: { value: cloudTexture() }, uEye: world.uEye, uFogDensity: world.uFogDensity },
    vertexShader: 'attribute vec4 iPos; varying vec2 vUv; varying float vSeed,vFade; uniform vec3 uEye; uniform float uFogDensity; void main(){ vUv=uv; vSeed=fract(iPos.x*3.7+iPos.z*1.3); vec3 c=iPos.xyz; vec3 t=normalize(vec3(uEye.x-c.x,0.,uEye.z-c.z)); vec3 r=vec3(t.z,0.,-t.x); vec3 p=c+(r*position.x+vec3(0.,1.,0.)*position.y)*iPos.w; vFade=exp(-length(c-uEye)*uFogDensity*1.4); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: 'varying vec2 vUv; varying float vSeed,vFade; uniform float uTime; uniform sampler2D uNoise; void main(){ vec2 p=vec2(vUv.x-.5,vUv.y); float t=uTime*.9+vSeed*9.; float n=texture2D(uNoise,vec2(p.x*.7+vSeed,p.y*.45-t*.55)).g, n2=texture2D(uNoise,vec2(p.x*1.5-vSeed,p.y*.9-t*.95)).b; p.x+=(n-.5)*.34*p.y; float w=.3*pow(1.-p.y,.6)*smoothstep(.0,.14,p.y+.02); float f=smoothstep(w,w*.1,abs(p.x))*smoothstep(1.,.35,p.y+(n2-.5)*.9); vec3 c=mix(vec3(1.4,.2,.02),vec3(2.2,.95,.2),smoothstep(.15,.7,f)); c=mix(c,vec3(2.6,2.,1.1),smoothstep(.6,1.,f*(1.1-p.y))); gl_FragColor=vec4(c*f*vFade*1.3,f); }',
  });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; plane.dispose(); return mesh;
}
