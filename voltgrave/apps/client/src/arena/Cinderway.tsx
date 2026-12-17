import { useMemo } from 'react';
import { InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, BoxGeometry, Euler } from 'three';
import { ARENAS, type Collider } from '@voltgrave/shared';
import { Flicker, Lights, Motes, Plumes, seededRandom, SkyDome, surfaced, type ArenaProps, type V3 } from './kit';

const SUN: V3 = [-60, 13, -70], KEY: V3 = [-11, 15, 7], UP: V3 = [0.5, 1.2, 0], DOWN: V3 = [-0.7, -0.5, 0.2], SMOKE: V3[] = [[-11, 2, -13], [17, 1, -16], [-24, 0, -30], [30, 0, -34]];
const GRIT = `float f=fbm(p*1.7),g=n2(p*31.)*.6+n2(p*83.)*.4; col*=(.55+.7*f)*(.78+.44*g); col=mix(col,vec3(.03,.026,.024),smoothstep(.55,.72,fbm(p*.7+9.))*.75); if(n.y>.6) col=mix(col,vec3(.2,.185,.17),smoothstep(.48,.66,fbm(p*1.1+3.))*.5);`;

function Box({ at, size, m, rot = [0, 0, 0] }: { at: V3; size: V3; m: MeshStandardMaterial; rot?: V3 }) { return <mesh position={at} rotation={rot} material={m} castShadow receiveShadow><boxGeometry args={size} /></mesh>; }
type Mats = Record<'stone' | 'steel' | 'paint' | 'char' | 'ember', MeshStandardMaterial>;

/** Loose masonry heaped over a collider, so its hard edges disappear. Purely for show. */
function Heap({ at, half, n, seed, m }: { at: V3; half: V3; n: number; seed: number; m: MeshStandardMaterial }) {
  const mesh = useMemo(() => {
    const r = seededRandom(seed), im = new InstancedMesh(new BoxGeometry(1, 1, 1), m, n), t = new Matrix4(), q = new Quaternion();
    for (let i = 0; i < n; i++) { const s = 0.16 + r() ** 2 * 0.7, edge = r() < 0.65; im.setMatrixAt(i, t.compose(new Vector3(at[0] + (r() * 2 - 1) * (half[0] + (edge ? 0.35 : 0)), edge ? s * 0.22 : at[1] + half[1] * (r() * 0.5 + 0.35), at[2] + (r() * 2 - 1) * (half[2] + (edge ? 0.35 : 0))), q.setFromEuler(new Euler(r() * 3, r() * 3, r() * 3)), new Vector3(s * (0.7 + r()), s * 0.6, s * (0.7 + r() * 0.8)))); }
    im.castShadow = im.receiveShadow = true; return im;
  }, [at, half, n, seed, m]);
  return <primitive object={mesh} />;
}

function Prop({ c, m, i }: { c: Collider; m: Mats; i: number }) {
  const at: V3 = [c.position.x, c.position.y, c.position.z];
  if (c.kind === 'cylinder' || c.tag === 'barrier' || c.tag === 'deck') return null;
  const s: V3 = [c.half.x * 2, c.half.y * 2, c.half.z * 2], [hx, hy, hz] = [c.half.x, c.half.y, c.half.z];
  if (c.kind === 'ramp') { const run = hz * 2, len = Math.hypot(run, s[1]), a = Math.atan2(s[1], run); return <><mesh position={[at[0], s[1] / 2 - 0.17 * Math.cos(a), at[2] + 0.17 * Math.sin(a) - 0.17 * Math.sin(a)]} rotation={[a, 0, 0]} material={m.stone} castShadow receiveShadow><boxGeometry args={[s[0], 0.34, len]} /></mesh>{[-0.8, 0, 0.8].map((x) => <Box key={x} at={[at[0] + x * hx, s[1] + 0.1, at[2] - hz - 0.1]} rot={[a, 0, x * 0.2]} size={[0.035, 0.035, 1]} m={m.steel} />)}</>; }
  if (c.tag === 'wreck') return <group position={at}>
    {/* A street tram lying on its side: roof towards you, wheels to the back. */}
    <Box at={[0, 0, 0]} size={s} m={m.paint} /><Box at={[0, 0, hz + 0.04]} size={[s[0] - 0.5, 0.16, 0.1]} m={m.steel} /><Box at={[0, hy - 0.22, hz + 0.03]} size={[s[0], 0.1, 0.08]} m={m.steel} /><Box at={[0, -hy + 0.22, hz + 0.03]} size={[s[0], 0.1, 0.08]} m={m.steel} />
    {Array.from({ length: 7 }, (_, k) => <Box key={k} at={[-hx + 1.1 + k * 1.7, hy + 0.012, 0.1]} size={[1.2, 0.03, s[2] - 0.9]} m={m.char} />)}
    {[-hx + 1.6, hx - 1.6].map((x) => <group key={x}>{[-0.75, 0.75].map((y) => <mesh key={y} position={[x, y, -hz - 0.15]} rotation={[Math.PI / 2, 0, 0]} material={m.steel} castShadow><cylinderGeometry args={[0.46, 0.46, 0.18, 24]} /></mesh>)}</group>)}
    <Box at={[hx - 0.5, 0.25, hz + 0.25]} rot={[0.4, 0.5, 0.9]} size={[1.5, 0.05, 0.9]} m={m.paint} /><Box at={[-1.5, hy + 0.6, -0.4]} rot={[0, 0, 0.35]} size={[2.7, 0.05, 0.05]} m={m.steel} /><Box at={[-0.4, hy + 0.95, -0.4]} rot={[0, 0, -0.5]} size={[1.9, 0.05, 0.05]} m={m.steel} />
    <Box at={[-3, -hy + 0.05, hz + 0.15]} size={[1.4, 0.07, 0.1]} m={m.ember} />
  </group>;
  if (c.tag === 'wall') {
    const r = seededRandom(i * 97 + 5), n = Math.round(hz * 2 / 0.8);
    return <group position={[at[0], 0, at[2]]}>{Array.from({ length: n }, (_, k) => { const h = s[1] * (0.82 + 0.5 * r()), z = -hz + (k + 0.5) * (s[2] / n); return <Box key={k} at={[(r() - 0.5) * 0.06, h / 2, z]} size={[s[0], h, s[2] / n + 0.01]} m={m.stone} />; })}<Box at={[-Math.sign(at[0]) * (hx + 0.02), 1.35, -0.4]} size={[0.06, 0.9, 1.1]} m={m.char} />{[0.2, 1.2].map((z) => <Box key={z} at={[0, s[1] + 0.5, z]} rot={[0.3 - z * 0.4, 0, 0.1]} size={[0.035, 1.2, 0.035]} m={m.steel} />)}</group>;
  }
  return <><mesh position={at} rotation-y={c.yaw ?? 0} material={m.stone} castShadow receiveShadow><boxGeometry args={[s[0] * 0.96, s[1] * 0.96, s[2] * 0.96]} /></mesh><Heap at={at} half={[hx, hy, hz]} n={22} seed={i * 31 + 7} m={m.stone} /></>;
}

/** A machine the size of a tower block lost here. Its hand is all that cleared the rubble. */
function Colossus({ m }: { m: MeshStandardMaterial }) {
  return <group position={[12, -7, -50]} rotation={[0.2, -0.35, -0.12]}>
    <mesh position={[0, 4, 0]} material={m} castShadow><cylinderGeometry args={[4.6, 5.6, 16, 10]} /></mesh><mesh position={[0, 12.6, 0]} material={m}><torusGeometry args={[4.7, 0.9, 8, 18]} /></mesh><Box at={[0, 18, 0]} size={[12.5, 9, 4.6]} m={m} />
    {[-4.8, -1.6, 1.6, 4.8].map((x, i) => { const bend = [0.5, 0.18, 0.32, 0.95][i]; return <group key={x} position={[x, 22.8, 0]} rotation={[bend * 0.6, 0, -x * 0.02]}><Box at={[0, 3, 0]} size={[2.5, 5.6, 2.9]} m={m} /><group position={[0, 6.1, 0]} rotation={[bend, 0, 0]}><Box at={[0, 2.5, 0]} size={[2.2, 4.8, 2.5]} m={m} /><group position={[0, 5.2, 0]} rotation={[bend, 0, 0]}><Box at={[0, 1.7, 0]} size={[1.9, 3.4, 2.1]} m={m} /></group></group></group>; })}
    <group position={[-7, 16, 0.6]} rotation={[0.3, 0, 0.85]}><Box at={[0, 2.6, 0]} size={[2.8, 5.4, 3]} m={m} /><group position={[0, 5.5, 0]} rotation={[0.5, 0, -0.5]}><Box at={[0, 2.2, 0]} size={[2.4, 4.2, 2.5]} m={m} /></group></group>
  </group>;
}

/** Gutted blocks fading into the smoke. */
function Ruins({ count }: { count: number }) {
  const mesh = useMemo(() => {
    const r = seededRandom(4211), mat = surfaced('ruin', `vec2 w=p/vec2(2.6,3.2),f=fract(w); vec2 id=floor(w); float hole=step(.22,f.x)*step(f.x,.78)*step(.25,f.y)*step(f.y,.8)*step(an.y,.5); col=vec3(.085,.07,.06)*(.6+.8*fbm(p*.5)); col=mix(col,vec3(.012),hole*.9); glow=vec3(.95,.3,.07)*hole*step(.955,h21(id+floor(vW.x)))*1.3*(.7+.3*sin(uTime*6.+id.x*9.));`, {}), im = new InstancedMesh(new BoxGeometry(1, 1, 1), mat, count), t = new Matrix4(), q = new Quaternion();
    for (let i = 0; i < count; i++) {
      // Leave a gap to the north-east, where the machine fell.
      const a = 2.95 + 0.62 + r() * (6.283 - 1.1) - 1.0, d = 38 + r() * 95, h = 5 + r() ** 1.6 * 34, w = 4 + r() * 10; im.setMatrixAt(i, t.compose(new Vector3(Math.sin(a) * d, h / 2 - 3, Math.cos(a) * d), q.setFromEuler(new Euler((r() - 0.5) * 0.12, r() * 3, (r() - 0.5) * 0.2)), new Vector3(w, h, 3 + r() * 9))); }
    im.frustumCulled = false; return im;
  }, [count]);
  return <primitive object={mesh} />;
}

export default function Cinderway({ quality }: ArenaProps) {
  const low = quality === 'low', m = useMemo<Mats>(() => ({
    stone: surfaced('cinder-stone', GRIT, { color: '#8b7b6c' }), steel: surfaced('cinder-steel', `float f=fbm(p*3.); col=mix(col,vec3(.2,.075,.03),smoothstep(.4,.65,f)); rough=.45+.4*f;`, { color: '#6d6761', metalness: 0.7, roughness: 0.5 }),
    paint: surfaced('cinder-paint', `float f=fbm(p*1.4),w=fbm(p*5.+3.); col*=.6+.6*f; col=mix(col,vec3(.13,.055,.03),smoothstep(.52,.7,w)*.8); col=mix(col,vec3(.015),smoothstep(.52,.75,fbm(p*.6+7.))); rough=.42+.5*w;`, { color: '#b08a4a', metalness: 0.2, roughness: 0.5 }),
    char: new MeshStandardMaterial({ color: '#0b0908', roughness: 0.95 }), ember: new MeshStandardMaterial({ color: '#100', emissive: '#ff5a1c', emissiveIntensity: 3.4 }),
  }), []);
  const giant = useMemo(() => surfaced('colossus', `float f=fbm(p*.35); col*=.5+.8*f; col=mix(col,vec3(.12,.055,.03),smoothstep(.45,.65,fbm(p*.8+5.))); col*=1.-.5*band(fract(p.y*.31)-.5,.02); rough=.6;`, { color: '#4b4a50', metalness: 0.5 }), []);
  const ground = useMemo(() => surfaced('cinder-ground', `
    float big=fbm(p*.22+2.),f=fbm(p*1.4),g=n2(p*34.)*.5+n2(p*90.)*.5,fade=1.-smoothstep(14.,40.,length(vViewPosition)); col=vec3(.1,.088,.08)*(.5+.85*f)*(.8+.4*g*fade);
    /* Old tram rails, set in the road and torn where the blast went through. */
    float rail=max(band(abs(p.y-.2)-.72,.05),band(abs(p.y-.2)-.86,.025)),torn=smoothstep(3.4,4.6,length(p-vec2(5.,1.))); col=mix(col,vec3(.24,.21,.19),rail*torn*step(.2,f)); rough=mix(.92,.4,rail*torn);
    float ash=smoothstep(.46,.7,fbm(p*.6+8.)+.12*g); col=mix(col,vec3(.25,.235,.22)*(.8+.3*g),ash*.7);
    /* Heat still glowing in the cracks. */
    vec2 q=p*.75; q+=.5*vec2(n2(q*2.),n2(q*2.+9.)); vec2 ic=floor(q),fc=fract(q); float m1=8.,m2=8.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 o=vec2(i,j),r=o+h22(ic+o)-fc; float d=dot(r,r); if(d<m1){m2=m1;m1=d;}else if(d<m2)m2=d; } float crack=sqrt(m2)-sqrt(m1),cw=fwidth(crack);
    float hot=smoothstep(.56,.74,big); float line=1.-smoothstep(.02-cw,.045+cw,crack); col*=1.-.75*line; glow=vec3(1.,.27,.05)*line*hot*(1.5+.9*sin(uTime*1.3+p.x*.8+p.y*.5))*1.1;
    /* The duelling ring, scratched in with something sharp. */
    float r=length(p); float ring=max(band(r-6.2,.05),band(r-5.95,.02))*smoothstep(.35,.55,fbm(p*2.3+1.)); col=mix(col,vec3(.46,.4,.34),ring*.75);`), []);
  const { x, z } = ARENAS.cinderway.halfExtent;
  return <>
    <Lights quality={quality} fog="#2c1d17" density={0.0125} sun={KEY} sunColor="#ffc08a" sunPower={2.7} sky="#a58a7c" ground="#3a1d10" fill={0.75} panels={[['#ffb072', 3.4, [-8, 4, -6], [8, 5, 1]], ['#7d93a8', 1.6, [8, 6, 5], [9, 5, 1]], ['#ff6a2c', 3, [4, 0.6, -9], [9, 1, 1]]]} />
    <SkyDome low="#6b3018" high="#15100f" cloud="#34221c" glow="#ff7b35" sun={SUN} cover={0.8} />
    <spotLight position={[-16, 7, -15]} angle={0.95} penumbra={1} intensity={460} color="#ff7a36" distance={46} /><spotLight position={[17, 8, 4]} angle={0.9} penumbra={1} intensity={170} color="#86a9c9" distance={42} />
    <Flicker at={[-9, 1.4, -9.8]} color="#ff6a24" power={26} distance={13} /><Flicker at={[13.4, 1.1, -10]} color="#ff7a30" power={20} distance={12} />
    <mesh rotation-x={-Math.PI / 2} material={ground} receiveShadow><planeGeometry args={[x * 2 + 90, z * 2 + 90]} /></mesh>
    {ARENAS.cinderway.colliders.map((c, i) => <Prop key={i} c={c} m={m} i={i} />)}
    {/* A low tide of debris marks the edge you cannot cross. */}
    {([[0, z + 0.6, x, 0.8], [0, -z - 0.6, x, 0.8], [x + 0.6, 0, 0.8, z], [-x - 0.6, 0, 0.8, z]] as const).map(([px, pz, hx, hz], i) => <Heap key={i} at={[px, 0.35, pz]} half={[hx, 0.5, hz]} n={low ? 60 : 120} seed={900 + i * 13} m={m.stone} />)}
    <Colossus m={giant} /><Ruins count={low ? 60 : 130} />
    <Motes count={low ? 120 : 420} color="#ff7a2e" size={0.055} drift={UP} /><Motes count={low ? 100 : 320} color="#8d8078" size={0.05} drift={DOWN} glow={false} twinkle={0} />
    <Plumes at={SMOKE} color="#2a211d" rise={13} spread={7} opacity={0.75} />
  </>;
}
