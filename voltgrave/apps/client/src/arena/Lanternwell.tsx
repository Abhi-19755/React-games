import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BoxGeometry, Color, DoubleSide, Euler, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { ARENAS, type Collider } from '@voltgrave/shared';
import { NOISE } from './glsl';
import { Flicker, Lights, Motes, Plumes, seededRandom, SkyDome, surfaced, type ArenaProps, type V3 } from './kit';
import { storm } from './skyline';

const MOON: V3 = [30, 46, -60], KEY: V3 = [9, 16, 6], DRIFT: V3 = [0.1, 0.14, 0.08], MIST: V3[] = [[-22, -2, -14], [22, -2, -14], [0, -3, -26], [-20, -3, 16], [20, -3, 16]];
const CARVED = `float f=fbm(p*1.5),g=n2(p*40.)*.5+n2(p*95.)*.5; col*=(.62+.6*f)*(.84+.3*g); float moss=smoothstep(.5,.68,fbm(p*1.2+4.)+n.y*.16); col=mix(col,vec3(.05,.105,.045)*(.6+.8*g),moss*.8);`;
type Mats = Record<'stone' | 'gold' | 'glow' , MeshStandardMaterial>;
const Box = ({ at, size, m, rot = [0, 0, 0] }: { at: V3; size: V3; m: MeshStandardMaterial; rot?: V3 }) => <mesh position={at} rotation={rot} material={m} castShadow receiveShadow><boxGeometry args={size} /></mesh>;
const Drum = ({ at, r, r2 = r, h, m, seg = 24 }: { at: V3; r: number; r2?: number; h: number; m: MeshStandardMaterial; seg?: number }) => <mesh position={at} material={m} castShadow receiveShadow><cylinderGeometry args={[r2, r, h, seg]} /></mesh>;

/** The flame that has no fuel: a slow knot of light above the altar. */
function Flame() {
  const g = useRef<Group>(null), core = useRef<Mesh>(null);
  useFrame(({ clock }) => { const t = clock.elapsedTime; if (g.current) { g.current.rotation.y = t * 0.5; g.current.position.y = 2.9 + Math.sin(t * 0.9) * 0.09; g.current.children.forEach((c, i) => { if (i) c.rotation.set(t * (0.4 + i * 0.2), t * 0.3 * i, 0); }); } core.current?.scale.setScalar(1 + 0.08 * Math.sin(t * 3.1)); });
  return <group ref={g} position={[0, 2.9, -12]}><mesh ref={core}><icosahedronGeometry args={[0.24, 1]} /><meshBasicMaterial color={new Color('#bff6e4').multiplyScalar(3.2)} /></mesh>{[0.46, 0.62, 0.78].map((r) => <mesh key={r}><torusGeometry args={[r, 0.018, 8, 60]} /><meshBasicMaterial color={new Color('#f5c469').multiplyScalar(2)} /></mesh>)}</group>;
}

function Prop({ c, m }: { c: Collider; m: Mats }) {
  const at: V3 = [c.position.x, c.position.y, c.position.z];
  if (c.tag === 'barrier' || c.tag === 'deck') return null;
  if (c.kind === 'ramp') return <>{[0, 1].map((i) => <Box key={i} at={[at[0], c.half.y * (i + 1) / 2, at[2] + c.half.z * (0.5 - i)]} size={[c.half.x * 2, c.half.y * (i + 1), c.half.z]} m={m.stone} />)}</>;
  if (c.kind === 'box') {
    const [hx, hy, hz] = [c.half.x, c.half.y, c.half.z];
    if (c.tag === 'statue') return <group position={[at[0], 0, at[2]]}>
      {/* A seated keeper with no face, only a lamp where one would be. */}
      <Box at={[0, 0.35, 0]} size={[hx * 2, 0.7, hz * 2]} m={m.stone} /><mesh position={[0, 1.45, -0.05]} material={m.stone} castShadow><cylinderGeometry args={[0.42, 0.82, 1.6, 7]} /></mesh><Box at={[0, 0.95, 0.45]} size={[1.35, 0.42, 0.75]} m={m.stone} /><mesh position={[0, 2.55, 0]} material={m.stone} castShadow><sphereGeometry args={[0.4, 14, 10]} /></mesh><mesh position={[0, 2.55, 0.34]} material={m.glow}><circleGeometry args={[0.13, 20]} /></mesh><mesh position={[0, 2.62, -0.22]} material={m.gold} castShadow><torusGeometry args={[0.68, 0.045, 8, 36]} /></mesh>
    </group>;
    return <group position={at}><Box at={[0, 0, 0]} size={[hx * 2, hy * 2, hz * 2]} m={m.stone} /><Box at={[0, hy - 0.06, hz + 0.01]} size={[hx * 2, 0.05, 0.03]} m={m.gold} /></group>;
  }
  const h = c.halfHeight * 2;
  if (c.tag === 'altar') return <group position={at}><Drum at={[0, 0, 0]} r={c.radius} r2={c.radius * 0.8} h={h} m={m.stone} seg={9} /><Drum at={[0, h / 2 + 0.04, 0]} r={c.radius * 0.92} h={0.1} m={m.gold} seg={9} /></group>;
  if (c.tag === 'lamp') return <group position={at}><Drum at={[0, -0.14, 0]} r={c.radius} r2={c.radius * 0.6} h={h - 0.3} m={m.stone} seg={6} /><mesh position={[0, h / 2 - 0.12, 0]} material={m.glow}><sphereGeometry args={[0.2, 14, 10]} /></mesh><Drum at={[0, h / 2 + 0.16, 0]} r={c.radius * 1.15} r2={0.08} h={0.26} m={m.stone} seg={6} /></group>;
  return <group position={[at[0], 0, at[2]]}>
    <Drum at={[0, 0.2, 0]} r={c.radius * 1.35} h={0.4} m={m.stone} seg={8} />{Array.from({ length: 5 }, (_, i) => <Drum key={i} at={[0, 0.9 + i * 0.95, 0]} r={c.radius * (1 - i * 0.03)} r2={c.radius * (0.97 - i * 0.03)} h={0.92} m={m.stone} seg={12} />)}
    <mesh position={[0, 2.35, 0]} rotation-x={Math.PI / 2} material={m.gold}><torusGeometry args={[c.radius * 0.97, 0.045, 8, 40]} /></mesh><Drum at={[0, h + 0.18, 0]} r={c.radius * 0.95} r2={c.radius * 1.35} h={0.5} m={m.stone} seg={8} />
  </group>;
}

/** Hundreds of paper lamps let go over the years and never quite gone. */
function Lanterns({ count }: { count: number }) {
  const mesh = useMemo(() => {
    const r = seededRandom(733), geo = new SphereGeometry(0.5, 10, 8).scale(0.72, 1, 0.72), a = new Float32Array(count * 2), im = new InstancedMesh(geo, new ShaderMaterial({ uniforms: { uTime: storm.time },
      vertexShader: 'attribute vec2 aL; uniform float uTime; varying float vY,vS,vF; void main(){ vY=position.y; vS=aL.y; vec4 w=instanceMatrix*vec4(position,1.); w.y+=sin(uTime*.35+aL.x*40.)*1.1; w.x+=sin(uTime*.22+aL.x*70.)*.8; vF=exp(-length(w.xyz-cameraPosition)*.013); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform float uTime; varying float vY,vS,vF; void main(){ vec3 c=mix(vec3(1.,.5,.16),vec3(1.,.74,.36),vS)*(1.35+.9*smoothstep(.35,-.4,vY))*(.88+.12*sin(uTime*2.+vS*50.)); c*=.55+.45*step(.06,abs(fract(vY*4.)-.5)); gl_FragColor=vec4(mix(vec3(.012,.035,.045),c,vF),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), count), t = new Matrix4(), q = new Quaternion();
    for (let i = 0; i < count; i++) { const an = r() * 6.283, d = 20 + r() ** 1.4 * 80, s = 0.55 + r() * 0.8; im.setMatrixAt(i, t.compose(new Vector3(Math.sin(an) * d, 1 + r() * 26, Math.cos(an) * d), q, new Vector3(s, s, s))); a.set([r(), r()], i * 2); }
    geo.setAttribute('aL', new InstancedBufferAttribute(a, 2)); im.frustumCulled = false; return im;
  }, [count]);
  return <primitive object={mesh} />;
}

/** The well itself: stepped terraces round a drop nobody has measured, with water falling into it. */
function Well({ count }: { count: number }) {
  const { rock, falls } = useMemo(() => {
    const r = seededRandom(1207), mat = surfaced('well-rock', `float f=fbm(p*.3); col=vec3(.036,.052,.052)*(.5+f); float step_=band(fract(p.y*.42)-.5,.06); col*=1.-.45*step_; col=mix(col,vec3(.03,.085,.045),smoothstep(.45,.65,fbm(p*.7+2.)+n.y*.25)); vec2 w=p/vec2(1.5,1.9),id=floor(w),fr=fract(w); float door=step(.3,fr.x)*step(fr.x,.7)*step(.1,fr.y)*step(fr.y,.75)*step(an.y,.4); col*=1.-.6*door; glow=vec3(1.,.55,.18)*door*step(.965,h21(id+floor(vW.z*.2)))*.45;`), im = new InstancedMesh(new BoxGeometry(1, 1, 1), mat, count), t = new Matrix4(), q = new Quaternion();
    for (let i = 0; i < count; i++) { const a = r() * 6.283, d = 36 + r() * 62, h = 12 + r() * 10 + (d - 36) * 0.55, w = 7 + r() * 12; im.setMatrixAt(i, t.compose(new Vector3(Math.sin(a) * d, h / 2 - 16, Math.cos(a) * d), q.setFromEuler(new Euler(0, a + (r() - 0.5) * 0.4, 0)), new Vector3(w, h, 8 + r() * 9))); }
    im.frustumCulled = false;
    return { rock: im, falls: new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uTime: storm.time }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `${NOISE} varying vec2 vUv; uniform float uTime; void main(){ float s=fbm(vec2(vUv.x*16.,vUv.y*3.+uTime*1.5))*fbm(vec2(vUv.x*44.,vUv.y*6.+uTime*2.6)); float e=smoothstep(0.,.16,vUv.x)*smoothstep(1.,.84,vUv.x)*smoothstep(0.,.25,vUv.y); gl_FragColor=vec4(vec3(.36,.68,.72)*s*2.1,e*.75);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }) };
  }, [count]);
  return <><primitive object={rock} />{([[-19, -33, 6, 0.5], [23, -35, 5, -0.5], [-37, 4, 7, 1.5]] as const).map(([x, z, w, y]) => <mesh key={x} position={[x, 2, z]} rotation-y={y} material={falls}><planeGeometry args={[w, 30]} /></mesh>)}</>;
}

export default function Lanternwell({ quality }: ArenaProps) {
  const low = quality === 'low', m = useMemo<Mats>(() => ({ stone: surfaced('well-stone', CARVED, { color: '#7f8a80' }), gold: new MeshStandardMaterial({ color: '#d39a44', metalness: 0.95, roughness: 0.34 }), glow: new MeshStandardMaterial({ color: '#201004', emissive: '#ffb257', emissiveIntensity: 4 }) }), []);
  const floor = useMemo(() => surfaced('well-floor', `
    float r=length(p),a=atan(p.y,p.x),f=fbm(p*1.3),g=n2(p*38.)*.5+n2(p*92.)*.5,fade=1.-smoothstep(12.,34.,length(vViewPosition));
    /* Flagstones laid in rings, each course offset from the last. */
    float course=floor(r/1.15),cuts=max(6.,floor(course*6.2832)); float an2=a/6.2832*cuts+course*.5; vec2 cell=vec2(fract(r/1.15),fract(an2)); float jr=min(cell.x,1.-cell.x)*1.15,ja=min(cell.y,1.-cell.y)*6.2832*max(r,.6)/cuts; float joint=smoothstep(.035,.008,min(jr,ja)); float tone=h21(vec2(course,floor(an2)));
    col=vec3(.135,.15,.14)*(.7+.5*tone)*(.6+.75*f)*(.86+.28*g*fade); float moss=smoothstep(.5,.7,fbm(p*.9+6.)+joint*.22); col=mix(col,vec3(.035,.075,.03)*(.7+.7*g),moss*.85); col*=1.-.65*joint; rough=mix(.82,.5,tone*.5)+moss*.1;
    /* Inlaid circle: old brass, and marks that wake in turn. */
    float brass=max(band(r-6.2,.055),max(band(r-5.4,.03),band(r-1.15,.035))); col=mix(col,vec3(.5,.31,.1),brass*.85); rough=mix(rough,.35,brass);
    float seg=a/6.2832*18.,k=floor(seg); vec2 q=vec2((fract(seg)-.5)*2.1,(r-5.8)/.26); float h=h21(vec2(k,3.)); float mark=max(band(length(q-vec2(0.,.1))-.42,.07),max(band(q.x*(h>.5?1.:-1.)+q.y*(.4+h),.07)*step(abs(q.y),.8),band(q.y-(.9-h),.06)*step(abs(q.x),.5)))*step(abs(q.x),.72)*step(abs(q.y),1.); float wake=pow(max(0.,sin(uTime*.6-k*.349)),6.); col*=1.-.4*mark; glow=vec3(.25,.95,.72)*mark*(.16+1.5*wake);`), []);
  const { x, z } = ARENAS.lanternwell.halfExtent;
  return <>
    <Lights quality={quality} fog="#0d2226" density={0.013} sun={KEY} sunColor="#bfe0e6" sunPower={2.3} sky="#6f9d9c" ground="#3a2a14" fill={0.7} panels={[['#ffbd6e', 3.6, [-8, 2, -6], [7, 3, 1]], ['#8fd8d2', 2.2, [7, 7, 2], [8, 6, 1]], ['#ffd79c', 2.4, [3, 1, 9], [8, 1.4, 1]]]} />
    <SkyDome low="#12343a" high="#04090f" cloud="#0c2226" glow="#9fd6d0" sun={MOON} cover={0.35} stars={1} />
    <spotLight position={[-15, 8, -13]} angle={0.95} penumbra={1} intensity={430} color="#ffa64d" distance={46} /><spotLight position={[16, 8, -10]} angle={0.9} penumbra={1} intensity={300} color="#57d8c4" distance={44} />
    <pointLight position={[0, 3, -11.2]} color="#b6f5e0" intensity={34} distance={14} /><Flicker at={[-8.6, 1.5, 11.6]} color="#ffa950" power={14} distance={9} /><Flicker at={[8.6, 1.5, 11.6]} color="#ffa950" power={14} distance={9} />
    <mesh rotation-x={-Math.PI / 2} material={floor} receiveShadow><planeGeometry args={[x * 2 + 1.2, z * 2 + 1.2]} /></mesh><Box at={[0, -8.02, 0]} size={[x * 2 + 1.2, 16, z * 2 + 1.2]} m={m.stone} />
    {/* A kerb at the edge. Beyond it, the drop. */}
    {([[0, z + 0.3, x * 2 + 1.2, 0.6], [0, -z - 0.3, x * 2 + 1.2, 0.6], [x + 0.3, 0, 0.6, z * 2], [-x - 0.3, 0, 0.6, z * 2]] as const).map(([px, pz, w, d], i) => <group key={i}><Box at={[px, 0.2, pz]} size={[w, 0.4, d]} m={m.stone} /><Box at={[px, 0.42, pz]} size={[w === 0.6 ? 0.1 : w, 0.04, d === 0.6 ? 0.1 : d]} m={m.gold} /></group>)}
    {ARENAS.lanternwell.colliders.map((c, i) => <Prop key={i} c={c} m={m} />)}
    <Flame /><Lanterns count={low ? 110 : 280} /><Well count={low ? 70 : 150} />
    <Motes count={low ? 70 : 200} color="#d9ff9a" size={0.06} drift={DRIFT} sway={1.4} /><Plumes at={MIST} color="#2c5256" rise={6} spread={12} opacity={0.5} />
  </>;
}
