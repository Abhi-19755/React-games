import { Color, DoubleSide, MeshStandardMaterial, type Material } from 'three';

/** Shared by every character and weapon material, so one write per frame animates them all. */
export const surfaceTime = { value: 0 };
/** Per-character controls: rgb rim light with alpha as a full-body flash, then dissolve and frost amounts. */
export interface SurfaceState { glow: { value: { x: number; y: number; z: number; w: number } }; dissolve: { value: number }; frost: { value: number }; /** Light inside cracked stone. */ vein: { value: [number, number, number] } }

const COMMON = /* glsl */ `
varying vec3 vBind; uniform float uTime, uDissolve, uFrost; uniform vec4 uGlow; uniform vec3 uVein;
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
/* Curling vine engraving: contour lines of a warped lattice, which close into scrolls and buds. */
float engrave(vec3 p){ p+=.32*vec3(sin(p.y*1.7+p.z),sin(p.z*1.3+p.x*1.9),sin(p.x*1.6+p.y)); float v=sin(p.x*2.1)*sin(p.y*2.3)*1.2+sin(p.z*2.2+p.y*1.1)*.6; return abs(fract(v*1.35)-.5)*2.; }
vec3 bump(vec3 n, vec3 vp, float h){ vec3 sx=dFdx(vp),sy=dFdy(vp),r1=cross(sy,n),r2=cross(n,sx); float det=dot(sx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-g); }
`;
/** H is height in metres; R, M and E adjust roughness, metalness and glow. `f` fades detail that would shimmer far away. */
const BODY: Record<string, string> = {
  /* Colour and fine relief come from the painted texture; its alpha holds the height. */
  painted: `float hgt=texture2D(map,vMapUv).a; diffuseColor.a=opacity; H=(hgt-.5)*.0021*f; R=.6-.2*hgt+.05*(1.-f); E+=diffuseColor.rgb*vec3(.05,.018,.01);`,
  skin: `float p1=vn(vBind*420.),p2=vn(vBind*46.),p3=vn(vBind*11.); H=(p1*.00016)*f+p2*.0004; diffuseColor.rgb*=.86+.16*p3+.1*p2; diffuseColor.r*=1.04; R+=.14*(p2-.5)-.06*p1; E+=diffuseColor.rgb*vec3(.055,.02,.012);`,
  demon: `float s1=vn(vBind*70.),s2=vn(vBind*190.),s3=vn(vBind*9.); H=s1*.0016+s2*.0007*f; diffuseColor.rgb*=.55+.45*s1+.25*s3; R+=.2*(s1-.5);`,
  gold: `float e=engrave(vBind*34.), cut=smoothstep(.62,.12,e), w=vn(vBind*26.), g=vn(vBind*150.); H=-.0007*cut*f+g*.00012*f; float dirt=cut*.62*f+smoothstep(.55,.95,w)*.22;
    diffuseColor.rgb=mix(diffuseColor.rgb*(.88+.2*w),vec3(.09,.045,.02),dirt*.8); R=mix(R+.12*(g-.5),.62,dirt*.7);`,
  metal: `float b=vn(vBind*vec3(60.,900.,60.)),s=vn(vBind*30.); R+=.16*(b-.4)*f+.14*(s-.5); diffuseColor.rgb*=.86+.2*s;`,
  steel: `float b=vn(vBind*vec3(300.,16.,300.)),s=vn(vBind*22.); H=b*.00008*f; R+=.12*(b-.5)*f+.18*(s-.5); diffuseColor.rgb*=.84+.24*s;`,
  cloth: `float u=sin(vBind.y*1500.)*.5+.5,v=sin((vBind.x+vBind.z)*1500.)*.5+.5; H=(u*v*.0004)*f+vn(vBind*vec3(30.,9.,30.))*.0024; vec3 q=vBind*vec3(22.,22.,22.); float mo=smoothstep(.36,.3,length(fract(q.xy+vec2(floor(q.y)*.5,0.))-.5)); diffuseColor.rgb*=.76+.24*vn(vBind*20.)+.16*(u*v-.25)*f; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.55,1.25,.9),mo*.35*f);`,
  capecloth: `H=0.; diffuseColor.rgb*=.92; R=.86;`,
  leather: `float a=vn(vBind*90.),b=vn(vBind*260.); H=a*.0009+b*.0004*f; diffuseColor.rgb*=.6+.6*a; R+=.16*(b-.5);`,
  hair: `float s=vn(vec3(atan(vBind.x,vBind.z+.02)*95.,vBind.y*7.,3.)); H=s*.0016*f; diffuseColor.rgb*=.5+.95*s; R+=.2*(s-.5);`,
  eye: `R=.08; E+=diffuseColor.rgb*.06;`,
  bone: `float a=vn(vBind*vec3(40.,90.,40.)); H=a*.001; diffuseColor.rgb*=.6+.6*a;`,
  stone: `float a=vn(vBind*34.),b=vn(vBind*120.),c=vn(vBind*400.); H=(a*.003+b*.0016+c*.0005*f); float cr=abs(vn(vBind*8.)-.5)+abs(vn(vBind*19.+3.)-.5)*.45, vein=smoothstep(.075,.012,cr); H-=vein*.003; E+=uVein*vein*(.75+.35*sin(uTime*2.+vBind.y*8.)); diffuseColor.rgb*=.62+.42*a+.3*b*b; R+=.18*(b-.5);`,
  glow: `E*=1.+.16*sin(uTime*2.6)+.14*vn(vec3(vBind.xy*30.,uTime*2.));`,
};
const NONE: SurfaceState = { glow: { value: { x: 0, y: 0, z: 0, w: 0 } }, dissolve: { value: 0 }, frost: { value: 0 }, vein: { value: [0, 0, 0] } };
export const newSurface = (): SurfaceState => ({ glow: { value: { x: 0, y: 0, z: 0, w: 0 } }, dissolve: { value: 0 }, frost: { value: 0 }, vein: { value: [0, 0, 0] } });

/** Adds procedural detail to a plain material, so models ship without textures. */
export function surface(mat: MeshStandardMaterial, finish: string, state: SurfaceState = NONE): MeshStandardMaterial {
  const body = BODY[finish] ?? BODY.leather;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: surfaceTime, uGlow: state.glow, uDissolve: state.dissolve, uFrost: state.frost, uVein: state.vein });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    // Loose cloth is drawn a few centimetres nearer than it is, so a raised thigh does not cut through it.
    if (mat.name === 'sash') sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z-=.017/gl_Position.w;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\nfloat H=0.,R=0.,M=0.; vec3 E=vec3(0.);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float burnEdge=0.; if(uDissolve>0.){ float d=vn(vBind*14.)*.7+vn(vBind*42.)*.3; if(d<uDissolve) discard; burnEdge=smoothstep(uDissolve+.09,uDissolve,d); }
        { float f=1.-smoothstep(.0011,.0034,length(fwidth(vBind))); R=roughness; M=metalness; E=emissive; ${body} }
        if(uFrost>0.){ float ic=vn(vBind*26.)*.6+vn(vBind*90.)*.4, k=smoothstep(1.-uFrost,1.-uFrost+.25,ic+.15); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.84,1.),k*.85); R=mix(R,.12,k); M*=1.-k; E+=vec3(.05,.16,.28)*k; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(R,.05,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=M;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(normal,-vViewPosition,H);')
      .replace('#include <emissivemap_fragment>', 'float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.4); float fill=.5+.5*dot(normalize(vViewPosition),normal); totalEmissiveRadiance=E+diffuseColor.rgb*mix(.24,.18,metalnessFactor)*fill*fill+uGlow.rgb*(rim*1.6+uGlow.a)+vec3(3.,1.3,.3)*burnEdge;');
  };
  mat.customProgramCacheKey = () => `ea-${finish}-${mat.name === 'sash'}`;
  return mat;
}
/** Rebuilds a forged GLB material with its procedural finish. */
export function characterMaterial(src: Material, state: SurfaceState): MeshStandardMaterial {
  const s = src as MeshStandardMaterial, finish = (s.userData.finish ?? 'leather') as string;
  const m = new MeshStandardMaterial({ name: s.name, color: s.color, metalness: s.metalness, roughness: s.roughness, emissive: s.emissive, emissiveIntensity: finish === 'glow' ? 1.6 : 1, vertexColors: true, envMapIntensity: 1.1, side: finish === 'cloth' ? DoubleSide : s.side, map: s.map });
  return surface(m, s.map ? 'painted' : finish, state);
}
export const plain = (color: string, metalness: number, roughness: number, emissive = '#000000', intensity = 1) =>
  new MeshStandardMaterial({ color: new Color(color), metalness, roughness, emissive: new Color(emissive), emissiveIntensity: intensity });
