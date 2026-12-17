import { Color, MeshPhysicalMaterial, Vector4, type MeshStandardMaterial } from 'three';

export type Finish = 'weave' | 'porcelain' | 'metal' | 'stone' | 'cloth' | 'feather' | 'glow' | 'lacquer';
const FINISH: Finish[] = ['weave', 'porcelain', 'metal', 'stone', 'cloth', 'feather', 'glow', 'lacquer'];

/** Shared by every fighter material, so one write per frame animates them all. */
export const surfaceTime = { value: 0 };

const COMMON = /* glsl */ `
varying vec3 vBind; uniform float uTime; uniform vec3 uSeam; uniform vec4 uGlow;
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
/* Distance to the nearest Voronoi wall: the line where two shards were rejoined. */
float seam(vec3 p){ p+=.35*vec3(vn(p*2.),vn(p*2.+7.),vn(p*2.+13.)); vec3 n=floor(p),f=fract(p),mr; float md=8.;
  for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec3 g=vec3(i,j,k),r=g+h33(n+g)-f; float d=dot(r,r); if(d<md){md=d;mr=r;} }
  md=8.;
  for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec3 g=vec3(i,j,k),r=g+h33(n+g)-f,q=r-mr; if(dot(q,q)>1e-4) md=min(md,dot(.5*(mr+r),normalize(q))); }
  return md; }
vec3 bump(vec3 n, vec3 vp, float h){ vec3 sx=dFdx(vp),sy=dFdy(vp),r1=cross(sy,n),r2=cross(n,sx); float det=dot(sx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-g); }
`;

/** Height in metres, plus edits to colour, roughness and glow. `f` fades detail that would shimmer at distance. */
const BODY: Record<Finish, string> = {
  weave: `float tw=sin((vBind.x+vBind.y)*1500.)*sin((vBind.y-vBind.x+vBind.z)*1500.); H=tw*.00022*f; diffuseColor.rgb*=.9+.18*vn(vBind*30.)+.12*tw*f; R+=.12*(vn(vBind*60.)-.5);`,
  porcelain: `float s=seam(vBind*4.6), w=fwidth(s), line=1.-smoothstep(.015-w,.015+w,s);
    H=-.0012*smoothstep(.035,.0,s)*uSeamOn;
    /* Cobalt brushwork under the glaze. */
    float br=vn(vBind*19.+3.)*.62+vn(vBind*47.)*.26+vn(vBind*110.)*.12; br=smoothstep(.585,.62,br)*(.55+.45*vn(vBind*70.))*uBrush;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.045,.3),br); diffuseColor.rgb=mix(diffuseColor.rgb*(.96+.06*vn(vBind*14.)),vec3(.85,.5,.16),line*uSeamOn); R=mix(R,.3,line*uSeamOn); M=mix(M,1.,line*uSeamOn);
    E+=uSeam*line*uSeamOn*(.9+.5*sin(uTime*1.7+vBind.y*9.+vn(vBind*6.)*6.));`,
  metal: `float b=vn(vBind*vec3(60.,900.,60.)); R+=.16*(b-.4)*f+.14*(vn(vBind*24.)-.5); diffuseColor.rgb*=.86+.2*vn(vBind*40.);`,
  stone: `float a=vn(vBind*38.),b=vn(vBind*130.),c=vn(vBind*420.); H=(a*.003+b*.0016+c*.0006*f); diffuseColor.rgb*=.62+.42*a+.3*b*b+.12*c; R+=.18*(b-.5);`,
  cloth: `float u=sin(vBind.y*1700.)*.5+.5,v=sin((vBind.x+vBind.z)*1700.)*.5+.5; H=(u*v*.0004)*f+vn(vBind*vec3(26.,9.,26.))*.0022; diffuseColor.rgb*=.78+.22*vn(vBind*22.)+.16*(u*v-.25)*f;`,
  feather: `float sd=fract((abs(vBind.x)+abs(vBind.z))*3.); float ba=sin((vBind.y*1.4+abs(sd-.5)*.22)*620.); H=ba*.0005*f; diffuseColor.rgb*=.82+.2*ba*f+.2*vn(vBind*vec3(40.,12.,40.)); R+=.12*ba*f;`,
  glow: `E*=1.+.14*sin(uTime*2.3)+.1*vn(vec3(vBind.xy*30.,uTime*2.));`,
  lacquer: `R+=.14*(vn(vBind*34.)-.5); diffuseColor.rgb*=.9+.16*vn(vBind*18.);`,
};

/** `glow` is a shared rim light: rgb is its colour, alpha floods the whole body for an impact flash.
 * Rebuilds a GLB material as a physical one with procedural detail, so the models ship without textures. */
export function surfaceMaterial(src: MeshStandardMaterial, glow: { value: Vector4 } = { value: new Vector4() }): MeshPhysicalMaterial {
  const finish = (src.userData.finish ?? 'lacquer') as Finish;
  const glazed = finish === 'porcelain' || finish === 'lacquer';
  const mat = new MeshPhysicalMaterial({
    name: src.name, color: src.color, metalness: src.metalness, roughness: src.roughness, vertexColors: true,
    emissive: src.emissive, emissiveIntensity: finish === 'glow' ? 2.2 : 1,
    clearcoat: glazed ? 0.85 : 0, clearcoatRoughness: 0.12, envMapIntensity: 1.15,
    sheen: finish === 'cloth' || finish === 'weave' ? 0.35 : 0, sheenRoughness: 0.6, sheenColor: new Color(0.35, 0.4, 0.5),
    iridescence: finish === 'feather' ? 0.7 : 0, iridescenceIOR: 1.45, side: src.side,
  });
  // Kiln's glaze is cracked and mended. Other fighters use the same glaze whole.
  const seams = finish === 'porcelain' && src.name !== 'casque';
  const brush = seams && src.name !== 'mask';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = surfaceTime; sh.uniforms.uGlow = glow;
    sh.uniforms.uSeam = { value: new Color(1.0, 0.5, 0.12).multiplyScalar(1.1) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\nconst float uSeamOn = ${seams ? '1.' : '0.'}, uBrush = ${brush ? '1.' : '0.'};\nfloat H=0.,R=0.,M=0.; vec3 E=vec3(0.);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float f = 1.-smoothstep(.0009,.0026,length(fwidth(vBind))); R=roughness; M=metalness; E=emissive; ${BODY[finish]} }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(R,.05,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = M;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bump(normal, -vViewPosition, H);')
      .replace('#include <emissivemap_fragment>', `{ float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.2); totalEmissiveRadiance = E + uGlow.rgb*(rim*1.4+uGlow.a); }`);
  };
  mat.customProgramCacheKey = () => `voltgrave-${FINISH.indexOf(finish)}-${seams}-${brush}`;
  return mat;
}
