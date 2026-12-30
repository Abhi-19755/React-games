import { Color, Vector3 } from 'three';
/** Uniforms shared by every world shader. Written once per frame by the lighting system. */
export const world = { uTime: { value: 0 }, uWind: { value: 1 }, uSunDir: { value: new Vector3(0, 1, 0) }, uSunColor: { value: new Color() }, uFogColor: { value: new Color() }, uFogDensity: { value: 0.003 }, uGroundFog: { value: 0 }, uFogBase: { value: 0 }, uFlash: { value: 0 }, uWet: { value: 0 }, uEye: { value: new Vector3() } };
export const NOISE = /* glsl */ `
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<4;i++){ v+=a*vnoise(p); p=p*2.03+17.; a*=.5; } return v; }
`;
/** Height fog: thicker in low ground, thinner towards the sun, tinted by it. Replaces three's own fog. */
export const FOG_PARS = /* glsl */ `
uniform vec3 uFogColor,uSunDir,uSunColor,uEye; uniform float uFogDensity,uGroundFog,uFogBase,uFlash;
vec3 applyFog(vec3 col, vec3 wpos){
  vec3 d=wpos-uEye; float dist=length(d); vec3 dir=d/max(dist,1e-4);
  float hAvg=max(0.,(uEye.y+wpos.y)*.5-uFogBase), low=exp(-max(0.,min(wpos.y,uEye.y+30.)-uFogBase)*.075)*uGroundFog;
  float amount=1.-exp(-dist*uFogDensity*(exp(-hAvg*.0085)+low*1.6)); float sun=pow(max(0.,dot(dir,uSunDir)),7.);
  vec3 f=mix(uFogColor,uSunColor,sun*.45)*(1.+uFlash*.9); return mix(col,f,clamp(amount,0.,.985)); }
`;
export const fogUniforms = () => ({ uFogColor: world.uFogColor, uSunDir: world.uSunDir, uSunColor: world.uSunColor, uEye: world.uEye, uFogDensity: world.uFogDensity, uGroundFog: world.uGroundFog, uFogBase: world.uFogBase, uFlash: world.uFlash });
