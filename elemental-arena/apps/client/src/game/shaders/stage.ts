import { WARRIOR_IDS, WARRIORS } from '@ea/config';
import { seeded } from '@ea/shared';
import { CanvasTexture, Color, LinearMipmapLinearFilter, MeshStandardMaterial } from 'three';
import type { ArenaScene } from '../world/types';
import { NOISE, world } from './common';
import { withFog } from './material';
import { DEVANAGARI, rockTexture, soilTexture } from './textures';

const FACE = { stone: 0, ice: 1, ash: 2, marble: 3, moss: 4 } as const, TAU = Math.PI * 2;
/** One simple sign for each element, drawn in a unit box. */
const SIGN: ((g: CanvasRenderingContext2D) => void)[] = [
  (g) => { g.moveTo(0, -1); g.bezierCurveTo(0.9, -0.1, 0.8, 0.9, 0, 0.95); g.bezierCurveTo(-0.8, 0.9, -0.7, 0.1, -0.25, -0.2); g.bezierCurveTo(-0.2, 0.2, 0.05, 0.1, 0, -1); g.moveTo(0, 0.7); g.bezierCurveTo(0.4, 0.5, 0.3, 0.1, 0.05, 0); g.bezierCurveTo(0.1, 0.3, -0.3, 0.3, 0, 0.7); },
  (g) => { for (const y of [-0.5, 0, 0.5]) { g.moveTo(-1, y); g.bezierCurveTo(-0.6, y - 0.5, -0.35, y - 0.5, 0, y); g.bezierCurveTo(0.35, y + 0.5, 0.6, y + 0.5, 1, y); } },
  (g) => { g.moveTo(-1, 0.75); g.lineTo(-0.25, -0.65); g.lineTo(0.12, 0); g.lineTo(0.42, -0.35); g.lineTo(1, 0.75); g.closePath(); g.moveTo(-0.52, -0.12); g.lineTo(-0.2, 0.12); g.lineTo(0.02, -0.18); },
  (g) => { g.moveTo(-1, -0.25); g.bezierCurveTo(0, -0.25, 0.75, -0.2, 0.62, -0.68); g.bezierCurveTo(0.5, -1.05, 0.05, -0.85, 0.2, -0.58); g.moveTo(-0.8, 0.12); g.bezierCurveTo(0.2, 0.12, 1.05, 0.05, 0.98, 0.52); g.bezierCurveTo(0.9, 0.95, 0.45, 0.85, 0.55, 0.52); g.moveTo(-0.6, 0.5); g.lineTo(0.2, 0.5); },
  (g) => { g.moveTo(0.3, -1); g.lineTo(-0.5, 0.12); g.lineTo(0.02, 0.12); g.lineTo(-0.3, 1); g.lineTo(0.55, -0.22); g.lineTo(0.05, -0.22); g.closePath(); },
];
let cached: CanvasTexture | null = null;
/** Red: slab height and tone. Green: carved lines that glow. Blue: gold inlay. */
function stageTexture() {
  if (cached) return cached; const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, r = seeded(12), R = S / 2; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.translate(R, R);
  // Courses of cut stone, wider towards the edge, each slab a little different.
  const courses = [0, 74, 150, 236, 330, 430, 536, 640, 742, 850, 940, 1024];
  for (let i = 0; i < courses.length - 1; i++) { const a = courses[i], b = courses[i + 1], n = i === 0 ? 5 : Math.max(10, Math.round(((a + b) * Math.PI) / 150 / 5) * 5), off = (i % 2) * (Math.PI / n); for (let k = 0; k < n; k++) { const t0 = off + (k / n) * TAU, t1 = off + ((k + 1) / n) * TAU, gap = 2.4 / Math.max(a, 40), tone = Math.floor(118 + r() * 88); g.fillStyle = `rgb(${tone},0,0)`; g.beginPath(); g.arc(0, 0, b - 3, t0 + gap, t1 - gap); if (a) g.arc(0, 0, a, t1 - gap, t0 + gap, true); else g.lineTo(0, 0); g.fill(); } }
  g.globalCompositeOperation = 'lighter'; const green = 'rgb(0,255,0)', blue = 'rgb(0,0,255)', line = (w: number, col: string) => { g.lineWidth = w; g.strokeStyle = col; g.stroke(); }, circle = (rad: number, w: number, col: string) => { g.beginPath(); g.arc(0, 0, rad, 0, TAU); line(w, col); };
  circle(946, 5, blue); circle(858, 5, blue); circle(536, 7, blue); circle(508, 3, blue); circle(232, 5, blue); circle(836, 3, green); circle(222, 4, green);
  // Five great petals, one to an element, meeting in a star.
  for (let k = 0; k < 5; k++) { const a = Math.PI + (k - 2) * (TAU / 5); g.save(); g.rotate(-a + Math.PI); g.translate(0, 0); const up = -1; g.beginPath(); g.moveTo(0, up * 240); g.bezierCurveTo(300, up * 380, 250, up * 640, 0, up * 826); g.bezierCurveTo(-250, up * 640, -300, up * 380, 0, up * 240); line(7, blue); g.beginPath(); g.moveTo(0, up * 292); g.bezierCurveTo(238, up * 410, 200, up * 620, 0, up * 770); g.bezierCurveTo(-200, up * 620, -238, up * 410, 0, up * 292); line(4, green); g.save(); g.translate(0, up * 640); g.scale(60, 60); g.beginPath(); SIGN[k](g); g.restore(); line(8, green); g.beginPath(); g.moveTo(0, up * 222); g.lineTo(Math.sin(TAU * 0.4) * 222, up * Math.cos(TAU * 0.4) * 222); line(4, green); g.beginPath(); g.arc(0, up * 430, 34, 0, TAU); line(4, blue);
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 60, up * 850); g.quadraticCurveTo(s * 190, up * 700, s * 330, up * 772); line(3, blue); } g.restore(); }
  // Names of the five, cut round the rim.
  g.fillStyle = green; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `62px ${DEVANAGARI}`; const words = WARRIOR_IDS.map((id) => WARRIORS[id].native), total = 25; for (let i = 0; i < total; i++) { g.save(); g.rotate((i / total) * TAU); g.translate(0, -902); if (i % 5 === 2) g.fillText(words[Math.floor(i / 5)], 0, 6); else { g.beginPath(); g.moveTo(0, -22); g.lineTo(14, 0); g.lineTo(0, 22); g.lineTo(-14, 0); g.closePath(); g.fill(); } g.restore(); }
  cached = new CanvasTexture(c); cached.minFilter = LinearMipmapLinearFilter; cached.anisotropy = 16; return cached;
}
/** The fighting floor: cut stone with gold inlay and carved signs. `pulse` lights the carving when power is used. */
export function stageMaterial(r: ArenaScene, pulse: { value: number }): MeshStandardMaterial {
  const colors = WARRIOR_IDS.map((id) => new Color(WARRIORS[id].colors.main)), u = { uStage: { value: stageTexture() }, uSoil: { value: soilTexture() }, uRock: { value: rockTexture() }, cStone: { value: new Color(r.stone) }, cGold: { value: new Color(r.trim) }, cGlow: { value: new Color(r.accent) }, uFive: { value: colors }, uIsFive: { value: r.stage.five ? 1 : 0 }, uRadius: { value: r.stage.radius }, uPulse: pulse, uTime: world.uTime, uFace: { value: FACE[r.stage.face] } };
  return withFog(new MeshStandardMaterial({ roughness: 0.8, metalness: 0 }), 'ea-stage', (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      uniform sampler2D uStage,uSoil,uRock; uniform vec3 cStone,cGold,cGlow,uFive[5]; uniform float uRadius,uPulse,uTime,uFace,uIsFive; ${NOISE} float gR,gM; vec3 gE; vec2 gN;
      float hgt(vec2 uv){ vec3 s=texture2D(uStage,uv).rgb; return smoothstep(.02,.3,s.r)*.8+s.r*.3-s.g*.5-s.b*.2; }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { vec2 p=vWorld.xz, uv=vec2(p.x,-p.y)/(uRadius*2.)+.5; float r=length(p)/uRadius; vec3 s=texture2D(uStage,uv).rgb; if(r>.995||vWorld.y<-.06) s=vec3(.55,0.,0.); vec4 d=texture2D(uSoil,p*.42), d2=texture2D(uSoil,p*.06), k=texture2D(uRock,p*.13); float joint=smoothstep(.02,.25,s.r), worn=vnoise(p*.24), big=fbm(p*.16);
        vec3 c=cStone*(.34+.8*s.r)*(.72+.5*d.b)*(.72+.5*d2.b); float gold=s.b*smoothstep(.12,.5,worn+d.b*.5); float carve=s.g; gR=mix(.95,.8,joint)-.16*worn*joint; gM=0.;
        if(uFace>.5&&uFace<1.5){ float ice=smoothstep(.3,.62,big+(k.b-.5)*.3); vec3 ic=mix(vec3(.16,.3,.42),vec3(.62,.8,.92),k.b*.7+.2*worn); float crk=smoothstep(.045,.0,abs(k.b-.52)); ic+=crk*.25; c=mix(c*.8,ic,ice*.85); gR=mix(gR,.1+.25*crk,ice); float sn=smoothstep(.62,.86,fbm(p*.35+7.)+(1.-joint)*.2); c=mix(c,vec3(.82,.89,.97),sn); gR=mix(gR,.85,sn); gold*=1.-ice*.6; carve*=1.-sn; }
        else if(uFace>1.5&&uFace<2.5){ c*=.62; float cr=abs(vnoise(p*.42+3.)+.5*vnoise(p*.95)-.78), vein=smoothstep(.035,.0,cr)*smoothstep(.35,.6,big); gE+=vec3(2.6,.62,.08)*vein*(.7+.3*sin(uTime*1.4+p.x)); c*=1.-vein*.8; float ash=smoothstep(.6,.8,fbm(p*.5)); c=mix(c,vec3(.085,.075,.075),ash*.7); }
        else if(uFace>2.5&&uFace<3.5){ float vein=smoothstep(.05,.0,abs(fbm(p*.7+big*2.)-.5)); c=mix(c*1.06,vec3(.42,.42,.47),vein*.35*joint); gR-=.22*joint; }
        else if(uFace>3.5){ float m=smoothstep(.42,.66,big*.7+(1.-joint)*.42+k.b*.18); c=mix(c,vec3(.13,.2,.055)*(.55+1.1*d.b),m*.92); gR=mix(gR,.95,m); gold*=1.-m*.8; carve*=1.-m*.5; }
        c*=mix(.34,1.,joint); c*=1.-carve*.5; c=mix(c,cGold*(.7+.5*d.b),gold); gM=max(gM,gold*.95); gR=mix(gR,.32,gold);
        float e=1./2048.; gN=vec2(hgt(uv-vec2(e,0.))-hgt(uv+vec2(e,0.)),hgt(uv-vec2(0.,e))-hgt(uv+vec2(0.,e)))*1.2+(d.rg*2.-1.)*.4; gN.y=-gN.y;
        float a=atan(p.x,p.y)/6.28318+.5; int sec=int(mod(floor(fract(a+.1)*5.),5.)); vec3 five=uFive[0]; int idx=int(mod(float(sec)+2.,5.)); if(idx==1) five=uFive[1]; else if(idx==2) five=uFive[2]; else if(idx==3) five=uFive[3]; else if(idx==4) five=uFive[4];
        vec3 glow=mix(cGlow,five,uIsFive*smoothstep(.08,.2,r)); float wave=.5+.5*sin(uTime*1.1-r*13.); gE+=glow*carve*(.5+.55*wave*wave+uPulse*2.6)*(.55+.7*worn); diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', '{ vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); if(dot(up,normal)>.8) normal=normalize((viewMatrix*vec4(normalize(vec3(gN.x,1.,gN.y)),0.)).xyz); }').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=gE;');
  });
}
