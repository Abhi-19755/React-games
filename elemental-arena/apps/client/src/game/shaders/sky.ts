import { BackSide, Color, ShaderMaterial } from 'three';
import type { Palette } from '../world/types';
import { cloudTexture } from './textures';
import { NOISE, world } from './common';

/** Sky dome: gradient, sun or moon, two drifting cloud layers lit from the sun's side, stars, and lightning inside the clouds. */
export function skyMaterial(p: Palette) {
  return new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { uTime: world.uTime, uSunDir: world.uSunDir, uSunColor: world.uSunColor, uFlash: world.uFlash, uNoise: { value: cloudTexture() }, cZenith: { value: new Color(p.zenith) }, cHorizon: { value: new Color(p.horizon) }, cCloud: { value: new Color(p.cloud) }, cShade: { value: new Color(p.cloudShade) }, cFog: world.uFogColor, uCover: { value: p.cloudCover }, uStars: { value: p.stars }, uMoon: { value: 0 }, uLight: { value: 1 }, uAurora: { value: p.aurora ?? 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: /* glsl */ `varying vec3 vDir; uniform float uTime,uFlash,uCover,uStars,uMoon,uLight,uAurora; uniform vec3 uSunDir,uSunColor,cZenith,cHorizon,cCloud,cShade,cFog; uniform sampler2D uNoise; ${NOISE}
      float cl(vec2 p){ float a=texture2D(uNoise,p).r, b=texture2D(uNoise,p*3.1+a*.12).g, c=texture2D(uNoise,p*9.).b; return a*.62+b*.28+c*.1; }
      void main(){ vec3 d=normalize(vDir); float h=max(d.y,0.); float mu=dot(d,uSunDir); vec3 col=mix(cHorizon,cZenith,pow(h,.52))*uLight;
        col+=uSunColor*(pow(max(mu,0.),6.)*.2+pow(max(mu,0.),64.)*.45)*(1.-uMoon*.6); vec2 sg=d.xz/(d.y+.35)*70.; float st=step(.9965,hash21(floor(sg)))*smoothstep(.5,.0,length(fract(sg)-.5)); col+=st*uStars*smoothstep(.05,.4,h)*(.6+.4*sin(uTime*2.+sg.x));
        float disc=smoothstep(.99955,.99975,mu); if(uMoon>.5){ disc=smoothstep(.9991,.9994,mu); col+=vec3(.85,.93,1.)*disc*(.8+.3*vnoise(d.xy*60.)); } else col+=uSunColor*disc*22.;
        /* Northern lights: folded curtains, green at the hem and violet above. */
        if(uAurora>0.&&d.y>.04){ vec3 au=vec3(0.); for(int i=0;i<14;i++){ float hh=.55+float(i)*.055; vec2 q=d.xz/d.y*hh; float w=texture2D(uNoise,q*.055+vec2(uTime*.0016,0.)).r; float band=smoothstep(.06,.0,abs(w-.52+.05*sin(q.x*.9+uTime*.12))); float ray=.45+.75*texture2D(uNoise,vec2(q.x*.35+w*2.,q.y*.02)).b; au+=mix(vec3(.12,1.,.5),vec3(.5,.18,.95),float(i)/13.)*band*ray*exp(-float(i)*.16); } col+=au*.34*uAurora*smoothstep(.04,.24,d.y)*smoothstep(1.,.55,d.y); }
        if(d.y>.005){ vec2 uv=d.xz/(d.y+.16)*.16+vec2(uTime*.0011,uTime*.0006); float n=cl(uv), n2=cl(uv+uSunDir.xz*.022); float th=mix(.78,.34,uCover), dens=smoothstep(th,th+.22,n); float lit=clamp(.55+(n-n2)*5.,0.,1.); vec3 c=mix(cShade,cCloud,lit)*uLight; c+=uSunColor*pow(max(mu,0.),10.)*(1.-dens)*.9; c+=vec3(.75,.85,1.)*uFlash*smoothstep(.45,.75,cl(uv*1.7+3.))*2.2; col=mix(col,c,dens*smoothstep(.0,.16,d.y)*.96); }
        /* Haze ties the sky to the fogged land beneath it. */
        col=mix(col,mix(cFog,uSunColor,pow(max(mu,0.),7.)*.45)*(1.+uFlash*.9),exp(-max(d.y,0.)*11.)*.9); if(d.y<0.) col=mix(cFog,uSunColor,pow(max(mu,0.),7.)*.45);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
