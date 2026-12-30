import { AdditiveBlending, DoubleSide, ShaderMaterial } from 'three';
import { NOISE } from '../common';
/** A bolt between two points. The ribbon is bent into a new jagged shape about 24 times a second. */
export const boltMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uA: { value: [0, 0, 0] }, uB: { value: [0, 1, 0] }, uAge: { value: 1 }, uSeed: { value: 0 }, uWidth: { value: 0.2 }, uColor: { value: [1, 1, 1] }, uJag: { value: 1 } },
  vertexShader: `uniform vec3 uA,uB; uniform float uSeed,uWidth,uAge,uJag; varying float vS,vT; ${NOISE} vec3 path(float t){ vec3 d=uB-uA; float l=length(d); vec3 n=d/l, s=normalize(cross(n,vec3(.31,.1,.95))), u=cross(n,s); float f=floor(uSeed*24.), e=sin(3.1416*clamp(t,0.,1.)); float a=(vnoise(vec2(t*9.,f))-.5)+(vnoise(vec2(t*23.,f+7.))-.5)*.5, b=(vnoise(vec2(t*9.+40.,f))-.5)+(vnoise(vec2(t*23.+40.,f))-.5)*.5; return uA+d*t+(s*a+u*b)*e*min(l*.22,2.6)*uJag; }
    void main(){ float t=position.y; vec3 p=path(t), q=path(t+.02); vec3 dir=normalize(q-p), side=normalize(cross(dir,normalize(cameraPosition-p))); vS=position.x; vT=t; gl_Position=projectionMatrix*viewMatrix*vec4(p+side*position.x*uWidth*(1.-uAge*.6),1.); }`,
  fragmentShader: 'varying float vS,vT; uniform vec3 uColor; uniform float uAge; void main(){ float c=abs(vS); float core=smoothstep(.16,.02,c), halo=pow(max(0.,1.-c),2.5); float a=pow(1.-uAge,1.4); gl_FragColor=vec4((vec3(1.6)*core*2.4+uColor*halo*1.5)*a,a*(core+halo)); }',
});
