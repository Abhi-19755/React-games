import { Color, DoubleSide, ShaderMaterial, type Texture } from 'three';
import { cloudTexture } from './textures';
import { FOG_PARS, fogUniforms, NOISE, world } from './common';

const VERT = /* glsl */ `varying vec3 vWorld; varying vec2 vUv; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** River surface: two moving normal layers, sky reflection by angle, sun glitter and foam at the banks. Lava uses the same mesh. */
export function waterMaterial(color: string, deep: string, kind: 'water' | 'lava', heights: Texture, size: number, sky: { horizon: Color; zenith: Color }) {
  return new ShaderMaterial({
    transparent: kind === 'water', uniforms: { ...fogUniforms(), uTime: world.uTime, uNoise: { value: cloudTexture() }, uHeight: { value: heights }, uSize: { value: size }, cShallow: { value: new Color(color) }, cDeep: { value: new Color(deep) }, cHorizon: { value: sky.horizon }, cZenith: { value: sky.zenith } }, vertexShader: VERT,
    fragmentShader: /* glsl */ `varying vec3 vWorld; varying vec2 vUv; uniform float uTime,uSize; uniform sampler2D uNoise,uHeight; uniform vec3 cShallow,cDeep,cHorizon,cZenith; ${NOISE}${FOG_PARS}
      float ground(vec2 p){ return texture2D(uHeight,(p+uSize*.5)/uSize).r; }
      void main(){ vec2 p=vWorld.xz; float depth=vWorld.y-ground(p); if(depth<-.6) discard; float t=uTime;
      ${kind === 'water' ? /* glsl */ `
        vec2 a=texture2D(uNoise,p*.035+vec2(t*.012,t*.02)).rg-.5, b=texture2D(uNoise,p*.11-vec2(t*.03,t*.018)).gb-.5; vec3 n=normalize(vec3(a.x*.5+b.x*.35,1.,a.y*.5+b.y*.35)); vec3 v=normalize(uEye-vWorld);
        float fres=.03+.97*pow(1.-max(0.,dot(n,v)),5.); vec3 r=reflect(-v,n); vec3 sky=mix(cHorizon,cZenith,pow(clamp(r.y,0.,1.),.5)); float gl=pow(max(0.,dot(r,uSunDir)),220.)*3.+pow(max(0.,dot(r,uSunDir)),18.)*.25;
        vec3 body=mix(cShallow,cDeep,smoothstep(.0,4.,depth))*(.35+.65*max(.15,uSunDir.y)); vec3 col=mix(body,sky,fres*.85)+uSunColor*gl;
        float foam=smoothstep(.75,.0,depth+(texture2D(uNoise,p*.2+t*.02).b-.5)*1.1); col=mix(col,vec3(.85,.93,.95),foam*.6); float alpha=clamp(smoothstep(-.2,1.,depth)*.93+foam*.4,0.,1.);
        gl_FragColor=vec4(applyFog(col,vWorld),alpha);` : /* glsl */ `
        vec2 f=vec2(t*.012,-t*.02); float n1=texture2D(uNoise,p*.022+f).r, n2=texture2D(uNoise,p*.07-f*1.6+n1*.3).g; float crust=smoothstep(.42,.62,n1*.6+n2*.55); float vein=smoothstep(.1,.0,abs(n2-.5)); vec3 hot=mix(vec3(3.4,1.5,.24),vec3(2.2,.36,.04),smoothstep(.3,.6,n2)); vec3 col=mix(hot,vec3(.05,.022,.018),crust*(1.-vein)); col+=vec3(2.6,.9,.12)*smoothstep(1.2,0.,depth)*.8;
        gl_FragColor=vec4(applyFog(col,vWorld),1.);`}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** Falling water: stretched noise racing down the sheet, breaking up towards the bottom. */
export const fallsMaterial = (color: string, frozen = false) => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ...fogUniforms(), uTime: frozen ? { value: 3 } : world.uTime, uFrozen: { value: frozen ? 1 : 0 }, uNoise: { value: cloudTexture() }, cTint: { value: new Color(color) } }, vertexShader: VERT,
  fragmentShader: /* glsl */ `varying vec3 vWorld; varying vec2 vUv; uniform float uTime,uFrozen; uniform sampler2D uNoise; uniform vec3 cTint; ${FOG_PARS} void main(){ float d=1.-vUv.y; float s=pow(d,.7); float a=texture2D(uNoise,vec2(vUv.x*3.,vUv.y*.55+uTime*.55)).g, b=texture2D(uNoise,vec2(vUv.x*7.,vUv.y*1.1+uTime*.95)).b; float body=smoothstep(.2+.28*s,.75,a*.6+b*.55+.12); float rag=(texture2D(uNoise,vec2(vUv.y*1.3,.3)).r-.5)*.16; float edge=smoothstep(.02,.16,vUv.x+rag)*smoothstep(.98,.84,vUv.x+rag); vec3 c=mix(cTint,vec3(.9,.95,1.),body)*mix(vec3(1.),uSunColor,.45)*(.34+.4*max(.2,uSunDir.y)); gl_FragColor=vec4(applyFog(c,vWorld),mix(body*.8+.18,.93,uFrozen)*edge*smoothstep(0.,.16,vUv.y)*smoothstep(1.,.965,vUv.y)); 
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
});
