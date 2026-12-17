import { Environment, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DirectionalLight, MeshStandardMaterial, PointLight } from 'three';
import { audio } from '../audio/AudioManager';
import type { Quality } from '../game/GameStateManager';
import { Rain, Steam } from './weather';
import { RooftopProps } from './RooftopProps';
import { Signs, Skyline, Sky, storm, Traffic } from './skyline';
import { WetDeck } from './WetDeck';

/** Lightning: rare double flashes. `calm` removes them for people who prefer less motion. */
function Lightning({ calm }: { calm: boolean }) {
  const light = useRef<DirectionalLight>(null), next = useRef(6), at = useRef(-9);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!calm && t > next.current) { at.current = t; next.current = t + 9 + Math.random() * 14; storm.bearing.value = Math.random() * 6.28; const far = 0.5 + Math.random(); setTimeout(() => audio.play('thunder', { gain: 0.7 / far }), far * 1300); }
    const d = t - at.current, f = calm || d > 1 ? 0 : Math.exp(-d * 9) + 0.7 * Math.exp(-Math.max(0, d - 0.16) * 11) * +(d > 0.16);
    storm.flash.value = f;
    if (light.current) light.current.intensity = f * 2.4;
  });
  return <directionalLight ref={light} position={[-20, 30, -30]} color="#bcd8ff" intensity={0} />;
}

function Beacon() {
  const light = useRef<PointLight>(null), mat = useMemo(() => new MeshStandardMaterial({ color: '#200', emissive: '#ff2a1a' }), []);
  useFrame(({ clock }) => {
    const on = Math.max(0, Math.sin(clock.elapsedTime * 2.1)) ** 6;
    mat.emissiveIntensity = 0.4 + on * 9; if (light.current) light.current.intensity = on * 26;
  });
  return <group position={[-14.2, 6.25, 10.8]}><mesh material={mat}><sphereGeometry args={[0.16, 16, 12]} /></mesh><pointLight ref={light} color="#ff3a22" distance={16} /></group>;
}

export function Stormdeck({ quality, calm }: { quality: Quality; calm: boolean }) {
  const shadow = quality === 'high' ? 2048 : 1024;
  return (
    <>
      <fogExp2 attach="fog" args={['#141a1c', 0.0085]} />
      <Environment resolution={128} frames={1} environmentIntensity={0.55}>
        <color attach="background" args={['#0a1013']} />
        <Lightformer form="rect" intensity={2.2} color="#9fc6d8" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[14, 9, 1]} />
        <Lightformer form="rect" intensity={5} color="#ff9a4a" position={[-9, 1.2, -5]} rotation-y={Math.PI / 2.6} scale={[9, 2.2, 1]} />
        <Lightformer form="rect" intensity={4} color="#4fb8c9" position={[9, 2.5, -4]} rotation-y={-Math.PI / 2.4} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#ffe2c0" position={[1, 3, 10]} rotation-y={Math.PI} scale={[8, 1.2, 1]} />
      </Environment>
      <hemisphereLight args={['#7f9fae', '#4a2c18', 0.5]} />
      <directionalLight
        key={shadow} position={[7, 13, 8]} intensity={2.5} color="#d9e8f2" castShadow={quality !== 'low'}
        shadow-mapSize={[shadow, shadow]} shadow-bias={-0.0004} shadow-normalBias={0.025}
        shadow-camera-left={-19} shadow-camera-right={19} shadow-camera-top={17} shadow-camera-bottom={-17} shadow-camera-far={42} />
      {/* Sign spill: warm from the west, teal from the east, both behind the fighter to cut a rim. */}
      <spotLight position={[-15, 7, -11]} angle={0.9} penumbra={1} intensity={420} color="#ff8a3c" distance={44} />
      <spotLight position={[16, 6, -9]} angle={0.9} penumbra={1} intensity={300} color="#45c3d6" distance={42} />
      <Lightning calm={calm} />
      <Sky />
      <Skyline count={quality === 'low' ? 260 : 520} />
      <Signs />
      <Traffic count={quality === 'low' ? 160 : 420} />
      <WetDeck quality={quality} />
      <RooftopProps />
      <Beacon />
      <Steam />
      <Rain count={quality === 'low' ? 900 : quality === 'medium' ? 2600 : 4600} />
    </>
  );
}
