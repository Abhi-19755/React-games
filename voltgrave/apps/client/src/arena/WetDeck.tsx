import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { HalfFloatType, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3, WebGLRenderTarget } from 'three';
import { ARENAS } from '@voltgrave/shared';
import type { Quality } from '../game/GameStateManager';
import { NOISE } from './glsl';

const { x: HX, z: HZ } = ARENAS.stormdeck.halfExtent;
const BIAS = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
/** Objects on this layer are skipped by the reflection pass: rain, steam and the deck itself. */
export const NO_REFLECT = 1;

/** The fighting surface: painted panels, standing water with rain ripples, and a true mirror pass in the puddles. */
export function WetDeck({ quality }: { quality: Quality }) {
  const mesh = useRef<Mesh>(null), mirror = quality !== 'low', { size, gl } = useThree();
  const target = useMemo(() => new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 0 }), []);
  const u = useMemo(() => ({ uTime: { value: 0 }, uMirror: { value: target.texture }, uMatrix: { value: new Matrix4() }, uOn: { value: 0 } }), [target]);
  const cam = useMemo(() => { const c = new PerspectiveCamera(); c.layers.set(0); return c; }, []);
  const tmp = useMemo(() => ({ pos: new Vector3(), dir: new Vector3(), up: new Vector3(), at: new Vector3() }), []);

  useEffect(() => {
    const k = (quality === 'high' ? 0.6 : 0.4) * Math.min(gl.getPixelRatio(), 1.5);
    target.setSize(Math.max(4, Math.round(size.width * k)), Math.max(4, Math.round(size.height * k)));
    u.uOn.value = mirror ? 1 : 0;
  }, [size, quality, mirror, target, u, gl]);
  useEffect(() => () => target.dispose(), [target]);

  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, metalness: 0.1 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vM; uniform mat4 uMatrix;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp=modelMatrix*vec4(transformed,1.); vW=wp.xyz; vM=uMatrix*wp;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec4 vM; uniform float uTime,uOn; uniform sampler2D uMirror; ${NOISE}
        float wet, pud; vec2 rip;
        vec2 ripple(vec2 p, float o){ vec2 c=floor(p),s=vec2(0.); for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=c+vec2(i,j),h=h22(g+o); float t=fract(uTime*.9+h.x*7.+h.y*3.); vec2 d=p-g-.15-.7*h22(g+o+floor(uTime*.9+h.x*7.+h.y*3.)); float r=length(d),w=r-t*.75; s+=normalize(d+1e-4)*sin(w*42.)*smoothstep(.12,0.,abs(w))*(1.-t)*(1.-t); } return s; }
        float band(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a,w+a,abs(d)); }`)
        .replace('#include <color_fragment>', `
        vec2 p=vW.xz; float fade=1.-smoothstep(10.,30.,length(vViewPosition));
        vec2 cell=p/vec2(2.4,2.4), id=floor(cell), e=abs(fract(cell)-.5)*2.4; float edge=1.2-max(e.x,e.y);
        float joint=smoothstep(.028,.006,edge), tone=h21(id), grime=fbm(p*1.3), fine=n2(p*38.)*.5+n2(p*90.)*.5;
        vec3 col=vec3(.052,.06,.066)*(.72+.5*tone)*(.6+.75*grime)*(.82+.36*fine);
        /* Corner bolts on each plate. */
        vec2 bq=abs(e-vec2(1.06)); col*=1.-.5*smoothstep(.042,.03,length(bq));
        /* Duelling circle, worn where boots have passed. */
        float r=length(p), an=atan(p.y,p.x), wear=smoothstep(.34,.62,fbm(p*2.2+4.)+.22*n2(p*26.));
        float ring=max(band(r-6.2,.075),band(r-5.85,.02));
        ring=max(ring,band(r-6.65,.17)*step(.5,fract(an*36./6.2832)));
        float cross_=max(band(p.x,.035),band(p.y,.035))*step(r,.6); ring=max(ring,max(cross_,band(r-1.1,.03)));
        float marks=band(abs(p.y)-3.,.04)*step(abs(p.x),.65);
        col=mix(col,vec3(.62,.3,.075)*(.6+.5*grime),max(ring,marks)*(1.-wear*.85)*.85);
        pud=smoothstep(.47,.6,fbm(p*.42+11.)+.07*n2(p*5.))*(1.-.4*joint); wet=clamp(pud+.32*grime,0.,1.);
        col*=mix(1.,.42,pud); col*=1.-.75*joint;
        rip=(ripple(p*1.9,0.)+ripple(p*3.1+4.,17.)*.6)*fade*(.25+.75*pud);
        diffuseColor.rgb=col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.62,.07,wet)+.5*joint*(1.-pud);')
        .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(rip.x*.11,0.,rip.y*.11,0.)).xyz);')
        .replace('#include <emissivemap_fragment>', `{
          vec3 V=normalize(cameraPosition-vW); float fr=.045+.955*pow(1.-clamp(V.y,0.,1.),4.5);
          vec2 uv=vM.xy/vM.w+rip*.016+(1.-pud)*(vec2(n2(p*60.),n2(p*60.+9.))-.5)*.035; vec3 mr=vec3(0.); float sp=mix(.011,.0015,pud);
          for(int i=0;i<5;i++) mr+=texture2D(uMirror,uv+vec2(0.,float(i-2))*sp).rgb; mr/=5.;
          totalEmissiveRadiance+=min(mr,vec3(6.))*fr*mix(.22,1.,pud)*uOn*(1.-.8*joint); }`);
    };
    return m;
  }, [u]);
  useEffect(() => () => material.dispose(), [material]);

  // Runs after the camera has moved and before the effect composer draws (priority 1).
  useFrame(({ gl, scene, camera, clock }) => {
    u.uTime.value = clock.elapsedTime;
    const deck = mesh.current;
    if (!mirror || !deck || !(camera instanceof PerspectiveCamera)) return;
    camera.updateMatrixWorld();
    tmp.pos.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(tmp.dir); tmp.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    if (tmp.pos.y < 0.02) return;
    const flip = (v: Vector3) => { v.y *= -1; return v; };
    tmp.at.copy(tmp.pos).add(tmp.dir);
    cam.position.copy(flip(tmp.pos)); cam.up.copy(flip(tmp.up)); cam.lookAt(flip(tmp.at)); cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    u.uMatrix.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    const auto = gl.shadowMap.autoUpdate, before = gl.getRenderTarget(); gl.shadowMap.autoUpdate = false; deck.visible = false;
    gl.setRenderTarget(target); gl.clear(); gl.render(scene, cam);
    gl.setRenderTarget(before); gl.shadowMap.autoUpdate = auto; deck.visible = true;
  }, 0.5);

  return (
    <mesh ref={mesh} material={material} rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[HX * 2, HZ * 2]} />
    </mesh>
  );
}
