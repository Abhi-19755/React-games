import { PerformanceMonitor, useGLTF } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { FIGHTER_ORDER, type FighterId } from '@voltgrave/shared';
import { ArenaManager } from '../arena/ArenaManager';
import { modelUrl } from '../fighters/FighterModel';
import { useGame, type Quality } from './GameStateManager';
import { input } from './InputController';
import { Match } from './Match';

const MAX_DPR: Record<Quality, number> = { low: 1, medium: 1.5, high: 2 };

/** Reports ready once real frames are on screen, then fetches the other fighters in the background. */
function FirstFrames({ onReady }: { onReady(): void }) {
  const n = useRef(0);
  useFrame(() => { if (++n.current === 4) { onReady(); ([...FIGHTER_ORDER, 'voltgrave'] as FighterId[]).forEach((id) => useGLTF.preload(modelUrl(id))); void import('../arena/Cinderway'); void import('../arena/Lanternwell'); } });
  return null;
}
/** Low quality skips the effect composer, so something has to draw the frame. */
function PlainRender() { useFrame(({ gl, scene, camera }) => gl.render(scene, camera), 1); return null; }
function Layers() { useFrame(({ camera }) => { camera.layers.enable(1); }); return null; }

export function Stage({ onReady }: { onReady(): void }) {
  const quality = useGame((s) => s.settings.quality), calm = useGame((s) => s.settings.steadyCamera), arena = useGame((s) => s.arena);
  const [scale, setScale] = useState(1), wrap = useRef<HTMLDivElement>(null);
  useEffect(() => setScale(1), [quality]);
  useEffect(() => (wrap.current ? input.attach(wrap.current) : undefined), []);
  return (
    <div ref={wrap} className="stage" aria-hidden="true">
      <Canvas shadows={{ type: PCFShadowMap }} dpr={Math.max(0.6, Math.min(devicePixelRatio, MAX_DPR[quality]) * scale)} camera={{ fov: 34, near: 0.08, far: 700, position: [0, 2, 9] }}
        gl={{ antialias: quality === 'low', powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.15 }}>
        <color attach="background" args={['#0a0d10']} />
        {/* Trade resolution for smoothness when a machine falls behind. */}
        <PerformanceMonitor bounds={() => [42, 58]} onDecline={() => setScale((s) => Math.max(0.5, s - 0.15))} onIncline={() => setScale((s) => Math.min(1, s + 0.1))} />
        <Layers />
        <Match />
        <Suspense fallback={null}>
          <ArenaManager id={arena} quality={quality} calm={calm} />
          <FirstFrames onReady={onReady} />
        </Suspense>
        {quality === 'low' ? <PlainRender /> : (
          <EffectComposer multisampling={0} enableNormalPass={false}>
            <Bloom mipmapBlur intensity={quality === 'high' ? 0.75 : 0.6} luminanceThreshold={0.95} luminanceSmoothing={0.25} radius={0.72} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            <Vignette offset={0.22} darkness={0.62} />
            <SMAA />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
