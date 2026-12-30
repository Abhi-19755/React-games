import { Color, DoubleSide, MeshStandardMaterial } from 'three';
import type { RealmDefinition } from '../realms/types';
import { inscriptionTexture, leafTexture, masonryTexture, rockTexture, stageTexture, soilTexture } from '../utils/textures';
import { withFog } from '../utils/material';
import { NOISE, world } from './common';

/** What part of a building a vertex belongs to. One material draws them all, so a realm's architecture is a handful of draw calls. */
export const PART = { stone: 0, trim: 1, glow: 2, cloth: 3, rock: 4, wood: 5, glyph: 6, dark: 7 } as const;

/** Carved stone, gilded trim, lit inscriptions, wind-blown banners and rough rock, chosen per vertex by `aPart`. */
export function architectureMaterial(r: RealmDefinition): MeshStandardMaterial {
  const u = { uMason: { value: masonryTexture() }, uRock: { value: rockTexture() }, uGlyph: { value: inscriptionTexture() }, cStone: { value: new Color(r.stone) }, cTrim: { value: new Color(r.trim) }, cGlow: { value: new Color(r.accent) }, cMoss: { value: new Color(r.leaf) }, cRock: { value: new Color(r.ground.rock) }, uTime: world.uTime, uWind: world.uWind, uWet: world.uWet, uMoss: { value: r.id === 'destruction' ? 0 : r.id === 'kingdom' || r.id === 'arena' ? 0.35 : 1 }, uGild: { value: r.id === 'kingdom' ? 1 : r.id === 'arena' ? 0.6 : 0.25 } };
  return withFog(new MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), 'astra-architecture', (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aPart; attribute vec2 aUv; varying float vPart; varying vec3 vObj,vON; varying vec2 vPUv; uniform float uTime,uWind;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vPart=aPart; vPUv=aUv; vON=normal; float sc=1.;
      #ifdef USE_INSTANCING
        sc=length(instanceMatrix[0].xyz); vec3 ip=instanceMatrix[3].xyz;
      #else
        vec3 ip=vec3(0.);
      #endif
      vObj=position*sc+ip*.137;
      if(abs(aPart-3.)<.5){ float k=aUv.y; transformed.z+=k*(.34*sin(uTime*2.1+position.y*1.4+ip.x)+.16*sin(uTime*4.7+position.x*3.+ip.z))*uWind; transformed.x+=k*.12*sin(uTime*1.7+position.y+ip.x)*uWind; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying float vPart; varying vec3 vObj,vON; varying vec2 vPUv; uniform sampler2D uMason,uRock,uGlyph; uniform vec3 cStone,cTrim,cGlow,cMoss,cRock; uniform float uTime,uWet,uMoss,uGild; ${NOISE}
      vec4 tri(sampler2D t, vec3 p, vec3 w){ return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z; } float gR,gM; vec3 gE; vec2 gN; float gA;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { vec3 w=pow(abs(normalize(vON)),vec3(6.)); w/=w.x+w.y+w.z; float dist=length(vWorld-uEye); vec4 rk=tri(uRock,vObj*.42,w), rk2=tri(uRock,vObj*.09,w); float grime=vnoise(vWorld.xz*.35+vWorld.y*.5), up=clamp(normalize(vNormal).y,0.,1.);
        gE=vec3(0.); gM=0.; gA=1.; int p=int(vPart+.5); vec3 c;
        if(p==1){ c=mix(cTrim,cTrim*.45,rk.b*.5); gM=mix(.25,.95,uGild); gR=.38+.25*rk.b; gN=rk.rg*2.-1.; gN*=.35; c*=.75+.4*grime; }
        else if(p==2){ c=vec3(.02); gE=cGlow*(2.4+.6*sin(uTime*2.+vWorld.x)); gR=.4; gN=vec2(0.); }
        else if(p==3){ float st=smoothstep(.02,.04,vPUv.x)*smoothstep(.98,.96,vPUv.x)*smoothstep(1.,.95,vPUv.y); c=mix(cTrim*1.1,mix(vec3(.42,.03,.02),cGlow*.35,uMoss*.5),st)*(.7+.3*sin(vPUv.x*20.)); float em=smoothstep(.2,.18,abs(length((vPUv-vec2(.5,.45))*vec2(1.,3.6))-.24)); c=mix(c,cTrim*1.3,em*.8); gR=.85; gN=vec2(0.); }
        else if(p==4){ float b=rk2.b*.6+rk.b*.5; c=cRock*(.45+.85*b); gR=.92; gN=(rk.rg*2.-1.)*.9; gA=rk.a; c=mix(c,cMoss*(.5+.5*rk.b),smoothstep(.55,.95,up+(rk.b-.5)*.5)*uMoss*.75); }
        else if(p==5){ c=vec3(.16,.105,.07)*(.6+.8*rk.b); gR=.95; gN=(rk.rg*2.-1.)*.8; }
        else if(p==7){ c=vec3(.012); gR=1.; gN=vec2(0.); }
        else { vec4 m=tri(uMason,vObj*.33,w); c=cStone*(.4+.72*m.b)*(.78+.45*rk.b)*(.75+.4*grime); gN=(m.rg*2.-1.)*.9+(rk.rg*2.-1.)*.3; gR=.8+.12*rk.b; gA=m.a*mix(.7,1.,rk.a);
          float streak=smoothstep(.55,.9,vnoise(vec2(vWorld.x+vWorld.z,vWorld.y*.12)*1.4)); c*=1.-.4*streak; c=mix(c,cMoss*(.45+.6*rk.b),smoothstep(.62,.98,up*.75+rk.b*.45)*uMoss*.8);
          if(p==6){ float gl=texture2D(uGlyph,vPUv).r; float beat=.65+.35*sin(uTime*1.6+vWorld.y*.8+vWorld.x); gE=cGlow*gl*beat*2.6; c*=1.-gl*.7; gR=mix(gR,.4,gl); } }
        c*=1.-uWet*.3; gR=mix(gR,.25,uWet*.6*up); diffuseColor.rgb=c*mix(.5,1.,gA); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', '{ float amt=.8*(1.-smoothstep(30.,140.,length(vWorld-uEye))*.6); vec3 t=normalize(abs(normal.y)<.95?cross(vec3(0.,1.,0.),normal):vec3(1.,0.,0.)), b=cross(normal,t); normal=normalize(normal+(t*gN.x+b*gN.y)*amt); }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=gE;');
  });
}
/** Leaves and needles: alpha-cut cards that sway, with light coming through from behind. */
export function foliageMaterial(r: RealmDefinition, kind: 'leaf' | 'needle'): MeshStandardMaterial {
  const u = { cLeaf: { value: new Color(r.leaf) }, cGlow: { value: new Color(r.accent) }, uTime: world.uTime, uWind: world.uWind };
  return withFog(new MeshStandardMaterial({ map: leafTexture(kind), alphaTest: 0.42, side: DoubleSide, roughness: 0.8 }), `astra-foliage-${kind}`, (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind; varying float vHue;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip=vec3(0.);
      #ifdef USE_INSTANCING
        ip=instanceMatrix[3].xyz;
      #endif
      vHue=fract(sin(dot(ip.xz,vec2(12.9,78.2)))*43758.5); float sway=max(0.,position.y-.6)*.028*uWind; transformed.x+=sway*sin(uTime*1.1+ip.x*.1+position.y*.3); transformed.z+=sway*cos(uTime*.9+ip.z*.1); transformed+=normal*.05*uWind*sin(uTime*3.4+position.x*3.+position.z*4.+ip.x);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 cLeaf; varying float vHue;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb*=cLeaf*mix(vec3(.75,.85,.7),vec3(1.45,1.2,.85),vHue)*1.6;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', 'float back=pow(max(0.,dot(normalize(vWorld-uEye),uSunDir)),3.); totalEmissiveRadiance=diffuseColor.rgb*uSunColor*back*.55;');
  });
}
/** The stage: paving rings with a carved yantra that lights up when power is used near it. */
export function stageMaterial(r: RealmDefinition, radius: number, pulse: { value: number }): MeshStandardMaterial {
  const u = { uStage: { value: stageTexture() }, uRock: { value: soilTexture() }, cStone: { value: new Color(r.stone) }, cGlow: { value: new Color(r.accent) }, uRadius: { value: radius }, uPulse: pulse, uTime: world.uTime, uWet: world.uWet };
  return withFog(new MeshStandardMaterial({ roughness: 0.8 }), 'astra-stage', (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uStage,uRock; uniform vec3 cStone,cGlow; uniform float uRadius,uPulse,uTime,uWet; ${NOISE} float gR; vec3 gE; vec2 gN;
      float hgt(vec2 uv){ vec3 s=texture2D(uStage,uv).rgb; return smoothstep(.02,.3,s.r)*.8+s.r*.3-s.g*.55; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 uv=vec2(vWorld.x,-vWorld.z)/(uRadius*2.)+.5; vec3 s=texture2D(uStage,uv).rgb; vec4 d=texture2D(uRock,vWorld.xz*.4), d2=texture2D(uRock,vWorld.xz*.05); float r=length(vWorld.xz)/uRadius; if(r>.985) s=vec3(.5,0.,.4); float worn=vnoise(vWorld.xz*.22), joint=smoothstep(.02,.25,s.r);
        vec3 c=cStone*(.28+.95*s.r)*(.7+.5*d.b)*(.75+.5*d2.b); c*=mix(.32,1.,joint); float carve=s.g*smoothstep(.98,.9,r); c*=1.-carve*.55; float e=1.2/2048.; gN=vec2(hgt(uv-vec2(e,0.))-hgt(uv+vec2(e,0.)),hgt(uv-vec2(0.,e))-hgt(uv+vec2(0.,e)))*1.3+(d.rg*2.-1.)*.35; gN.y=-gN.y; gR=mix(.9,.72,joint)-.2*worn*joint; gR=mix(gR,.16,uWet*smoothstep(.55,.35,d2.b)); c*=1.-uWet*.3;
        float wave=.5+.5*sin(uTime*1.1-r*14.); gE=cGlow*carve*(.1+.24*wave*wave+uPulse*1.5)*(.6+.8*worn); diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <normal_fragment_maps>', 'if(abs(vWorld.y)>=0.){ vec3 wn=normalize(vec3(gN.x,1.,gN.y)); vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); if(dot(up,normal)>.8) normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=gE;');
  });
}
