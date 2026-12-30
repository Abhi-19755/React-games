import { Color, DoubleSide, MeshStandardMaterial } from 'three';
import type { ArenaScene } from '../world/types';
import { inscriptionTexture, leafTexture, masonryTexture, rockTexture } from './textures';
import { withFog } from './material';
import { NOISE, world } from './common';

/** What part of a building a vertex belongs to. One material draws them all, so a realm's architecture is a handful of draw calls. */
export const PART = { stone: 0, trim: 1, glow: 2, cloth: 3, rock: 4, wood: 5, glyph: 6, dark: 7, bamboo: 8, veil: 9, ice: 10, carved: 11 } as const;

/** Carved stone, gilded trim, lit inscriptions, wind-blown banners and rough rock, chosen per vertex by `aPart`. */
export function architectureMaterial(r: ArenaScene): MeshStandardMaterial {
  const u = { uMason: { value: masonryTexture() }, uRock: { value: rockTexture() }, uGlyph: { value: inscriptionTexture() }, cStone: { value: new Color(r.stone) }, cTrim: { value: new Color(r.trim) }, cGlow: { value: new Color(r.accent) }, cMoss: { value: new Color(r.leaf) }, cRock: { value: new Color(r.ground.rock) }, uTime: world.uTime, uWind: world.uWind, uWet: world.uWet, uMoss: { value: r.moss }, uGild: { value: r.gild }, uSnowy: { value: r.snowy ?? 0 } };
  return withFog(new MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), 'ea-architecture', (sh) => {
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
      varying float vPart; varying vec3 vObj,vON; varying vec2 vPUv; uniform sampler2D uMason,uRock,uGlyph; uniform vec3 cStone,cTrim,cGlow,cMoss,cRock; uniform float uTime,uWet,uMoss,uGild,uSnowy; ${NOISE}
      vec4 tri(sampler2D t, vec3 p, vec3 w){ return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z; } float gR,gM; vec3 gE; vec2 gN; float gA;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { vec3 w=pow(abs(normalize(vON)),vec3(6.)); w/=w.x+w.y+w.z; float dist=length(vWorld-uEye); vec4 rk=tri(uRock,vObj*.42,w), rk2=tri(uRock,vObj*.09,w); float grime=vnoise(vWorld.xz*.35+vWorld.y*.5), up=clamp(normalize(vNormal).y,0.,1.);
        gE=vec3(0.); gM=0.; gA=1.; int p=int(vPart+.5); vec3 c;
        if(p==1){ c=mix(cTrim,cTrim*.45,rk.b*.5); gM=mix(.25,.95,uGild); gR=.38+.25*rk.b; gN=rk.rg*2.-1.; gN*=.35; c*=.75+.4*grime; }
        else if(p==2){ c=vec3(.02); gE=cGlow*(2.4+.6*sin(uTime*2.+vWorld.x)); gR=.4; gN=vec2(0.); }
        else if(p==3){ float st=smoothstep(.02,.04,vPUv.x)*smoothstep(.98,.96,vPUv.x)*smoothstep(1.,.95,vPUv.y); c=mix(cTrim*1.1,mix(vec3(.36,.02,.015),vec3(.02,.05,.16),step(.5,fract(vWorld.x*.071+vWorld.z*.053))),st)*(.7+.3*sin(vPUv.x*20.)); float em=smoothstep(.2,.18,abs(length((vPUv-vec2(.5,.45))*vec2(1.,3.6))-.24)); c=mix(c,cTrim*1.3,em*.8); gR=.85; gN=vec2(0.); }
        else if(p==4){ float b=rk2.b*.6+rk.b*.5; c=cRock*(.45+.85*b); gR=.92; gN=(rk.rg*2.-1.)*.9; gA=rk.a; c=mix(c,cMoss*(.5+.5*rk.b),smoothstep(.55,.95,up+(rk.b-.5)*.5)*uMoss*.75); }
        else if(p==5){ c=vec3(.16,.105,.07)*(.6+.8*rk.b); gR=.95; gN=(rk.rg*2.-1.)*.8; }
        else if(p==8){ c=mix(vec3(.13,.2,.05),vec3(.3,.34,.1),rk.b)*(.7+.5*grime); gR=.5; gN=vec2(0.); }
        else if(p==9){ vec2 q=vPUv-.5; float rr=length(q)*2.; if(rr>1.) discard; float an=atan(q.y,q.x); float sw=texture2D(uRock,vec2(an*.32+rr*.6-uTime*.05,rr*.5+uTime*.03)).b; gE=mix(cGlow,vec3(1.),.35)*(pow(sw,2.2)*2.2+smoothstep(.75,1.,rr)*1.3); c=vec3(.01,.03,.05); gR=.3; gN=vec2(0.); }
        else if(p==10){ c=mix(vec3(.28,.5,.66),vec3(.75,.9,.98),rk.b); gR=.08; gN=(rk.rg*2.-1.)*.4; gE=vec3(.02,.06,.09); }
        else if(p==11){ vec4 rf=tri(uRock,vObj*.9,w); c=cStone*(.62+.5*rk.b)*(.8+.35*grime); gN=(rk.rg*2.-1.)*.5+(rf.rg*2.-1.)*.35; gR=.78; gA=mix(.8,1.,rf.a); float st=smoothstep(.55,.9,vnoise(vec2(vWorld.x+vWorld.z,vWorld.y*.12)*1.4)); c*=1.-.35*st; c=mix(c,cMoss*(.45+.6*rk.b),smoothstep(.66,.98,up*.75+rk.b*.45)*uMoss*.7); }
        else if(p==7){ c=vec3(.012); gR=1.; gN=vec2(0.); }
        else { vec4 m=tri(uMason,vObj*.33,w); c=cStone*(.4+.72*m.b)*(.78+.45*rk.b)*(.75+.4*grime); gN=(m.rg*2.-1.)*.9+(rk.rg*2.-1.)*.3; gR=.8+.12*rk.b; gA=m.a*mix(.7,1.,rk.a);
          float streak=smoothstep(.55,.9,vnoise(vec2(vWorld.x+vWorld.z,vWorld.y*.12)*1.4)); c*=1.-.4*streak; c=mix(c,cMoss*(.45+.6*rk.b),smoothstep(.62,.98,up*.75+rk.b*.45)*uMoss*.8);
          if(p==6){ float gl=texture2D(uGlyph,vPUv).r; float beat=.65+.35*sin(uTime*1.6+vWorld.y*.8+vWorld.x); gE=cGlow*gl*beat*2.6; c*=1.-gl*.7; gR=mix(gR,.4,gl); } }
        if(uSnowy>0.&&p!=2&&p!=3){ float sn=smoothstep(.5,.8,up+(rk.b-.5)*.5)*uSnowy; c=mix(c,vec3(.8,.87,.95),sn); gM*=1.-sn; gR=mix(gR,.75,sn); }
        c*=1.-uWet*.3; gR=mix(gR,.25,uWet*.6*up); diffuseColor.rgb=c*mix(.5,1.,gA); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', '{ float amt=.8*(1.-smoothstep(30.,140.,length(vWorld-uEye))*.6); vec3 t=normalize(abs(normal.y)<.95?cross(vec3(0.,1.,0.),normal):vec3(1.,0.,0.)), b=cross(normal,t); normal=normalize(normal+(t*gN.x+b*gN.y)*amt); }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=gE;');
  });
}
/** Leaves and needles: alpha-cut cards that sway, with light coming through from behind. */
export function foliageMaterial(r: ArenaScene, kind: 'leaf' | 'needle'): MeshStandardMaterial {
  const u = { cLeaf: { value: new Color(r.leaf) }, cGlow: { value: new Color(r.accent) }, uTime: world.uTime, uWind: world.uWind };
  return withFog(new MeshStandardMaterial({ map: leafTexture(kind), alphaTest: 0.42, side: DoubleSide, roughness: 0.8 }), `ea-foliage-${kind}`, (sh) => {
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
