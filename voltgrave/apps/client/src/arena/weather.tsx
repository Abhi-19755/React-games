import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial } from 'three';
import { NOISE } from './glsl';
import { NO_REFLECT } from './WetDeck';
import { storm } from './skyline';

function instanced(w: number, h: number, count: number, size: number, fill: (a: Float32Array, i: number) => void) {
  const g = new InstancedBufferGeometry(), plane = new PlaneGeometry(w, h), a = new Float32Array(count * size);
  g.index = plane.index; g.setAttribute('position', plane.getAttribute('position')); g.setAttribute('uv', plane.getAttribute('uv'));
  for (let i = 0; i < count; i++) fill(a, i * size);
  g.setAttribute('aSeed', new InstancedBufferAttribute(a, size)); g.instanceCount = count;
  return g;
}

/** Streaks that wrap around the camera, so a few thousand look like a whole storm. */
export function Rain({ count }: { count: number }) {
  const geo = useMemo(() => instanced(1, 1, count, 4, (a, i) => { for (let k = 0; k < 4; k++) a[i + k] = Math.random(); }), [count]);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { uTime: { value: 0 }, uFlash: storm.flash },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; varying vec2 vUv; varying float vA;
      void main(){ vUv=uv; vec3 box=vec3(26.,15.,26.), w=vec3(-1.6,-21.-5.*aSeed.w,-.7);
        vec3 p=mod(aSeed.xyz*box+w*uTime-cameraPosition+box*.5,box)-box*.5+cameraPosition;
        vec3 d=normalize(w), s=normalize(cross(d,normalize(cameraPosition-p))); float dist=length(cameraPosition-p);
        vA=smoothstep(.7,2.5,dist)*smoothstep(13.,7.,dist)*(.4+.6*aSeed.w)*step(0.,p.y);
        p+=d*position.y*(.5+.35*aSeed.w)+s*position.x*.0085; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float uFlash; varying vec2 vUv; varying float vA; void main(){ float a=vA*smoothstep(0.,.5,vUv.y)*(1.-smoothstep(.8,1.,vUv.y))*.2; gl_FragColor=vec4(vec3(.62,.74,.8)*(1.+uFlash*3.),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }), []);
  useFrame(({ clock }) => { mat.uniforms.uTime.value = clock.elapsedTime; });
  return <mesh geometry={geo} material={mat} frustumCulled={false} layers={NO_REFLECT} />;
}

const VENTS: [number, number, number][] = [[13.9, 1.3, -10.9], [13.9, 1.3, -7.6], [-13.6, 2.6, -10.4]];
/** Steam lifting off the rooftop plant. */
export function Steam() {
  const geo = useMemo(() => instanced(1, 1, 42, 4, (a, i) => { a.set([...VENTS[(i / 4) % VENTS.length], Math.random()], i); }), []);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; varying vec2 vUv; varying float vT,vS;
      void main(){ vUv=uv; vS=aSeed.w; vT=fract(uTime*.16+aSeed.w*9.7); vec3 p=aSeed.xyz+vec3(sin(aSeed.w*40.)*.5-vT*1.9,vT*4.2,cos(aSeed.w*31.)*.5-vT*.7);
        vec4 v=viewMatrix*vec4(p,1.); v.xy+=position.xy*(.8+vT*3.4); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `${NOISE} uniform float uTime; varying vec2 vUv; varying float vT,vS;
      void main(){ vec2 c=vUv-.5; float a=smoothstep(.5,.05,length(c))*fbm(vUv*3.+vS*30.+vec2(0.,-uTime*.35)); a*=smoothstep(0.,.14,vT)*(1.-vT)*.3; gl_FragColor=vec4(mix(vec3(.34,.36,.37),vec3(.5,.31,.17),vS*.6),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }), []);
  useFrame(({ clock }) => { mat.uniforms.uTime.value = clock.elapsedTime; });
  return <mesh geometry={geo} material={mat} frustumCulled={false} layers={NO_REFLECT} />;
}
