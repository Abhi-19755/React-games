import { Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import './styles.css';
import { QUALITY, live, useGame } from './store.js';
import { world, heightAt } from './world/data.js';
import { Terrain, FarMountains } from './world/Terrain.jsx';
import { Forest } from './world/Forest.jsx';
import { Places } from './world/Places.jsx';
import { Characters } from './world/Characters.jsx';
import { Effects } from './world/Effects.jsx';
import { Atmosphere } from './world/Atmosphere.jsx';
import { Player } from './game/Player.jsx';
import { send } from './game/net.js';
import { Hud } from './ui/Hud.jsx';
import { Lobby, Loading, Title } from './ui/Menu.jsx';

let frames = 0;
function Ready() { // tell the match once this player can really see the world
  const three = useThree(); useEffect(() => { frames = 0; if (new URLSearchParams(location.search).has('test')) window.__trek = { three, live, useGame, world, heightAt, send }; }, [three]);
  useFrame(() => { if (++frames === 3) send({ t: 'ready' }); }); return null;
}
function App() {
  const { screen, quality, you } = useGame(), Q = QUALITY[quality];
  if (screen === 'title') return <Title />; if (screen === 'room') return <Lobby />; if (screen === 'loading') return <Loading />;
  return (
    <>
      <div className="stage" key={`${world.map.km}-${world.map.seed}-${you}`}><Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[0.5, Math.min(Q.dpr, window.devicePixelRatio || 1)]} camera={{ fov: 66, near: 0.2, far: 42000, position: [world.map.camp.x, heightAt(world.map.camp.x, world.map.camp.z) + 3, world.map.camp.z] }} gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}>
        <Suspense fallback={null}>
          <Player /><Atmosphere /><Terrain /><FarMountains /><Forest /><Places /><Characters /><Effects /><Ready />
          {Q.post && <EffectComposer multisampling={0}><Bloom mipmapBlur intensity={0.45} luminanceThreshold={1.6} luminanceSmoothing={0.6} /><ToneMapping mode={ToneMappingMode.ACES_FILMIC} /><Vignette offset={0.25} darkness={0.42} /><SMAA /></EffectComposer>}
        </Suspense>
      </Canvas></div>
      <Hud />
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
