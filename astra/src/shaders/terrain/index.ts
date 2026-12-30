import { Color, MeshStandardMaterial, type Texture } from 'three';
import type { RealmDefinition } from '../../realms/types';
import { masonryTexture, rockTexture, soilTexture } from '../../utils/textures';
import { withFog } from '../../utils/material';
import { NOISE, world } from '../common';

/** Ground: turf, soil, layered rock on steep faces, snow on the peaks and paving around the stage, all triplanar. */
export function terrainMaterial(r: RealmDefinition): MeshStandardMaterial {
  const g = r.ground, u = { uRock: { value: rockTexture() as Texture }, uSoil: { value: soilTexture() as Texture }, uMason: { value: masonryTexture() as Texture }, cGrass: { value: new Color(g.grass) }, cDry: { value: new Color(g.dry) }, cSoil: { value: new Color(g.soil) }, cRock: { value: new Color(g.rock) }, cDark: { value: new Color(g.rockDark) }, cStone: { value: new Color(r.stone) }, cAccent: { value: new Color(g.accent) }, uSnow: { value: g.snowLine }, uPaved: { value: g.paved }, uLava: { value: g.lava ? 1 : 0 }, uWater: { value: r.water?.level ?? -9999 }, uTime: world.uTime, uWet: world.uWet };
  return withFog(new MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), 'astra-terrain', (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGN;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvGN=normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec3 vGN; uniform sampler2D uRock,uSoil,uMason; uniform vec3 cGrass,cDry,cSoil,cRock,cDark,cStone,cAccent; uniform float uSnow,uPaved,uLava,uWater,uTime,uWet; ${NOISE}
      vec4 tri(sampler2D t, vec3 p, vec3 w){ return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z; }
      float gRough,gCav; vec3 gGlow; vec2 gN;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { vec3 N=normalize(vGN), w=pow(abs(N),vec3(5.)); w/=w.x+w.y+w.z; vec2 p=vWorld.xz; float dist=length(vWorld-uEye), near=1.-smoothstep(18.,70.,dist), r=length(p);
        float big=fbm(p*.011), mid=vnoise(p*.075), slope=1.-N.y;
        vec4 soil=mix(texture2D(uSoil,p*.045),texture2D(uSoil,p*.32),near*.75), rockA=tri(uRock,vWorld*.028,w), rockB=tri(uRock,vWorld*.17,w), rock=mix(rockA,rockB,near*.6+.15);
        float steep=smoothstep(.13,.3,slope+(rock.b-.5)*.16+(big-.5)*.1);
        /* Sediment shows as bands across cliffs. */
        float band=sin(vWorld.y*.42+big*9.+rockA.b*3.)*.5+.5; vec3 cR=mix(cDark,cRock,smoothstep(.2,.95,rock.b*.95+band*.16)); cR*=.75+.5*mid;
        vec3 cG=mix(cGrass,cDry,smoothstep(.35,.7,big+(soil.b-.5)*.5)); cG=mix(cG,cSoil,smoothstep(.55,.72,mid*.6+soil.b*.5)); cG*=.62+.75*soil.b;
        vec3 col=mix(cG,cR,steep); gRough=mix(.96,.86,steep); gN=mix(soil.rg,rock.rg,steep)*2.-1.; gCav=mix(soil.a,rock.a,steep);
        float shore=1.-smoothstep(.4,3.2,vWorld.y-uWater); col=mix(col,cSoil*.55,shore*(1.-uLava)); gRough=mix(gRough,.35,shore*.8*(1.-uLava));
        float snow=smoothstep(uSnow-18.,uSnow+26.,vWorld.y+(big-.5)*60.)*smoothstep(.52,.24,slope+(rock.b-.5)*.2); col=mix(col,vec3(.86,.91,.97)*(.86+.2*soil.b),snow); gRough=mix(gRough,.55,snow);
        float wear=smoothstep(uPaved,uPaved-20.,r+(big-.5)*46.+(soil.b-.5)*16.); if(wear>.001){ vec4 m=texture2D(uMason,p*.115); vec3 cP=cStone*(.34+.72*m.b)*(.8+.4*mid); float k=wear*smoothstep(.02,.4,wear+m.b-.35); col=mix(col,cP,k); gN=mix(gN,(m.rg*2.-1.)*1.2,k); gRough=mix(gRough,.8,k); gCav=mix(gCav,m.a,k); }
        gGlow=vec3(0.);
        /* Light wells up through cracks: molten in the last realm, a faint divine glow elsewhere. */
        float cr=abs(vnoise(p*.13+3.)+.5*vnoise(p*.31)-.78); float vein=smoothstep(.028-.008*uLava,.0,cr)*(1.-steep*(1.-uLava*.6)); float field=uLava>.5?smoothstep(24.,40.,r):smoothstep(uPaved+18.,uPaved-30.,r)*smoothstep(30.,42.,r)*smoothstep(.5,.66,big);
        float pulse=.7+.3*sin(uTime*1.3+p.x*.07+p.y*.05); gGlow+=cAccent*vein*field*pulse*(uLava>.5?4.:1.7)*smoothstep(260.,60.,dist); col*=1.-vein*field*.6;
        float puddle=uWet*smoothstep(.45,.3,soil.b+slope*4.); gRough=mix(gRough,.12,puddle*.85); col*=1.-uWet*.32; diffuseColor.rgb=col*mix(.55,1.,gCav); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <normal_fragment_maps>', '{ vec3 n=normalize(vGN), t=normalize(vec3(n.y,-n.x,0.)), b=cross(n,t); float amt=mix(.95,.4,smoothstep(20.,160.,length(vWorld-uEye))); vec3 wn=normalize(n+(t*gN.x-b*gN.y)*amt); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=gGlow;');
  });
}
