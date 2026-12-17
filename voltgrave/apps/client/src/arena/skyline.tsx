import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BackSide, BoxGeometry, CanvasTexture, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, RepeatWrapping, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three';
import { HAZE, NOISE } from './glsl';

/** Storm state shared by the sky, rain and lightning light. */
export const storm = { flash: { value: 0 }, bearing: { value: 0 }, time: { value: 0 } };

/** Seeded, so the city is the same every visit and for every player. */
function random(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function Sky() {
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { uTime: storm.time, uFlash: storm.flash, uBear: storm.bearing },
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `${NOISE}${HAZE} varying vec3 vD; uniform float uTime,uFlash,uBear;
      void main(){ vec3 d=normalize(vD); float up=max(d.y,.0); vec2 q=d.xz/(up+.16)*.85; float t=uTime*.012;
        float c=fbm(q+vec2(t,t*.4)+fbm(q*1.7-t)*1.1), k=smoothstep(.28,.78,c);
        vec3 col=mix(vec3(.006,.011,.016),vec3(.045,.06,.068),k); col+=vec3(.16,.075,.026)*k*exp(-up*4.2);
        float near=pow(max(0.,dot(normalize(d.xz+1e-4),vec2(sin(uBear),cos(uBear)))),3.);
        col+=vec3(.5,.66,.95)*uFlash*(.12+near)*pow(c,2.)*1.7; col=mix(hazeColor(d.y),col,smoothstep(-.02,.26,d.y)); gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }), []);
  useFrame(({ clock }) => { storm.time.value = clock.elapsedTime; });
  return <mesh material={mat} frustumCulled={false} renderOrder={-10}><sphereGeometry args={[1, 32, 20]} /></mesh>;
}

/** Hundreds of towers in one draw call. Windows are drawn in the shader, sized in real metres. */
export function Skyline({ count }: { count: number }) {
  const mesh = useMemo(() => {
    const r = random(90417), m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), geo = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mat = new ShaderMaterial({
      uniforms: { uFlash: storm.flash, uTime: storm.time },
      vertexShader: `attribute vec4 aInfo; varying vec3 vP,vW; flat varying vec3 vN; flat varying vec4 vI;
        void main(){ vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vP=position*s; vN=normal; vI=aInfo; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${NOISE}${HAZE} varying vec3 vP,vW; flat varying vec3 vN; flat varying vec4 vI; uniform float uFlash,uTime;
        void main(){ vec3 col=vec3(.011,.015,.018); float top=vI.y-vP.y; vec3 to=vW-cameraPosition; float dist=length(to);
          if(abs(vN.y)<.5){ float u=abs(vN.x)>.5?vP.z:vP.x; vec2 g=vec2(mix(1.5,3.4,vI.z),3.3), c=vec2(u,vP.y)/g, id=floor(c), f=fract(c); float face=vN.x*3.+vN.z*7.;
            float rnd=h21(id+vI.x*91.+face), strip=h21(vec2(id.y,vI.x*37.+face)); float lit=step(mix(.83,.5,step(.86,strip)),rnd);
            float far=smoothstep(90.,300.,dist); vec2 m=smoothstep(vec2(.16,.22),vec2(.24,.3),f)*smoothstep(vec2(.16,.2),vec2(.24,.28),1.-f);
            vec3 warm=mix(vec3(1.,.55,.22),vec3(.62,.85,.95),step(.72,h21(id*1.7+vI.x*13.))); col+=warm*lit*mix(m.x*m.y,.32,far)*(.22+.75*h21(id+5.))*step(2.,top);
            col+=vec3(.02,.026,.03)*(1.-m.x*m.y)*.5; if(vI.w>.86) col+=mix(vec3(1.,.36,.1),vec3(.16,.75,.8),step(.93,vI.w))*smoothstep(.9,.2,abs(top-1.4))*1.5; }
          col+=vec3(.2,.28,.4)*uFlash*.22; float fog=1.-exp(-dist*.0052); fog=mix(fog,1.,smoothstep(-8.,-75.,vW.y)*.85); gl_FragColor=vec4(mix(col,hazeColor(to.y/dist),fog),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    const im = new InstancedMesh(geo, mat, count), info = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2, d = 88 + r() ** 1.25 * 330, w = 12 + r() * 20, l = 12 + r() * 20;
      // A few towers rise above the roof; most stay near or below eye level so the sky stays open.
      const rise = r() < 0.3 ? 4 + r() ** 2 * 78 : -44 + r() * 38, h = 130 + rise;
      m.compose(new Vector3(Math.sin(a) * d, -130, Math.cos(a) * d), q.setFromAxisAngle(up, Math.round(r() * 3) * 0.26 + r() * 0.06), new Vector3(w, h, l));
      im.setMatrixAt(i, m); info.set([r(), h, r(), r()], i * 4);
    }
    geo.setAttribute('aInfo', new InstancedBufferAttribute(info, 4)); im.frustumCulled = false;
    return im;
  }, [count]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose(); mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}

/** Air traffic on stacked lanes. Motion lives in the vertex shader, so it costs nothing per frame. */
export function Traffic({ count }: { count: number }) {
  const mesh = useMemo(() => {
    const r = random(5521), geo = new BoxGeometry(1, 1, 1), a = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) a.set([Math.floor(r() * 7), r(), r(), r()], i * 4);
    geo.setAttribute('aCar', new InstancedBufferAttribute(a, 4));
    const im = new InstancedMesh(geo, new ShaderMaterial({
      uniforms: { uTime: storm.time },
      vertexShader: `attribute vec4 aCar; uniform float uTime; varying vec3 vC; varying float vF;
        void main(){ float L=aCar.x, way=mod(L,2.)*2.-1., ang=L*.9+.3, span=560.; float s=(fract(aCar.y+uTime*(.026+.008*aCar.z)*way)-.5)*span;
          vec2 dir=vec2(cos(ang),sin(ang)), nrm=vec2(-dir.y,dir.x); float off=34.+mod(L*17.,40.), y=-20.+L*5.2+aCar.w*2.4;
          vec3 c=vec3(dir.x*s+nrm.x*off,y,dir.y*s+nrm.y*off); vec3 p=position*vec3(1.9,.26,.6); p=vec3(dir.x*p.x+nrm.x*p.z,p.y,dir.y*p.x+nrm.y*p.z);
          vec4 w=vec4(c+p,1.); bool head=dot(cameraPosition-c,vec3(dir.x,0.,dir.y))*way>0.; vC=head?vec3(1.9,1.65,1.25):vec3(2.4,.22,.1); vF=exp(-length(w.xyz-cameraPosition)*.0065); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${HAZE} varying vec3 vC; varying float vF; void main(){ gl_FragColor=vec4(mix(hazeColor(0.),vC,vF),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }), count);
    for (let i = 0; i < count; i++) im.setMatrixAt(i, new Matrix4());
    im.frustumCulled = false; return im;
  }, [count]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose(); mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}

/** Businesses that exist only in this city. */
const ADS = [
  { text: 'MERROW TEA', sub: 'poured hot until dawn', bg: '#2a0d04', fg: '#ff8a3c', at: [-39, 11, -33], size: [26, 10], yaw: 0.86, scroll: 0 },
  { text: 'OHMLINE', sub: 'last car 04:40', bg: '#03191d', fg: '#5fe0ea', at: [41, 8, -30], size: [22, 8.5], yaw: -0.92, scroll: 0 },
  { text: 'STORM WARNING  /  ROOFS CLOSED TO NON-COMBATANTS  /  ', sub: '', bg: '#170503', fg: '#ff4a2a', at: [2, 15.5, -52], size: [46, 3.4], yaw: 0, scroll: 0.03 },
  { text: 'PELL & DAUGHTERS', sub: 'lightning rods since 2091', bg: '#171103', fg: '#ffd27a', at: [20, 9, 50], size: [26, 8], yaw: Math.PI + 0.3, scroll: 0 },
] as const;

export function Signs() {
  const signs = useMemo(() => ADS.map((ad) => {
    const c = document.createElement('canvas'), x = c.getContext('2d')!, aspect = ad.size[0] / ad.size[1];
    c.width = ad.scroll ? 2048 : 1024; c.height = Math.round(1024 / aspect) || 1; if (ad.scroll) c.height = 150;
    x.fillStyle = ad.bg; x.fillRect(0, 0, c.width, c.height); x.fillStyle = ad.fg; x.textBaseline = 'middle'; x.textAlign = ad.scroll ? 'left' : 'center';
    const family = '"Big Shoulders Display", Impact, sans-serif';
    const fit = (t: string, max: number, px: number) => { x.font = `800 ${px}px ${family}`; const w = x.measureText(t).width; return Math.min(px, (px * max) / w); };
    if (ad.scroll) { x.font = `800 ${fit(ad.text, c.width, 118)}px ${family}`; x.fillText(ad.text, 0, c.height / 2); }
    else {
      x.font = `800 ${fit(ad.text, c.width * 0.86, c.height * 0.5)}px ${family}`; x.fillText(ad.text, c.width / 2, c.height * 0.42);
      x.globalAlpha = 0.75; x.font = `500 ${c.height * 0.12}px Barlow, sans-serif`; x.fillText(ad.sub, c.width / 2, c.height * 0.78);
      x.globalAlpha = 1; x.strokeStyle = ad.fg; x.lineWidth = 8; x.strokeRect(22, 22, c.width - 44, c.height - 44);
    }
    // LED rows, so it reads as a screen up close.
    x.fillStyle = 'rgba(0,0,0,.34)'; for (let y = 0; y < c.height; y += 4) x.fillRect(0, y, c.width, 1.6);
    const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.wrapS = RepeatWrapping; map.anisotropy = 4;
    const mat = new MeshBasicMaterial({ map, side: DoubleSide, fog: false }); mat.color.setScalar(1.5);
    return { ad, map, mat };
  }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    signs.forEach(({ ad, map, mat }, i) => { if (ad.scroll) map.offset.x = (t * ad.scroll) % 1; mat.color.setScalar(1.45 + 0.08 * Math.sin(t * 13 + i * 4) * Math.sin(t * 2.7 + i)); });
  });
  useEffect(() => () => signs.forEach((s) => { s.map.dispose(); s.mat.dispose(); }), [signs]);
  return <>{signs.map(({ ad, mat }) => (
    <group key={ad.text} position={ad.at as unknown as [number, number, number]} rotation-y={ad.yaw}>
      <mesh material={mat}><planeGeometry args={[ad.size[0], ad.size[1]]} /></mesh>
      <mesh position={[0, -70, -3]}><boxGeometry args={[ad.size[0] * 0.8, 150, 5]} /><meshStandardMaterial color="#0b0f11" roughness={0.9} /></mesh>
    </group>))}</>;
}
