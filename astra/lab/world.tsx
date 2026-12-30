// Realm inspector. Open /lab/world.html?realm=temple&x=0&y=14&z=40&tx=0&ty=8&tz=0&q=high
import { Canvas, useFrame } from '@react-three/fiber';
import { createRoot } from 'react-dom/client';
import '@fontsource/tiro-devanagari-sanskrit';
import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { assets } from '../src/core/AssetManager';
import type { RealmId } from '../src/data/types';
import { buildRealm, REALMS } from '../src/realms';
import { World } from '../src/world/World';
import { WeatherSystem } from '../src/world/WeatherSystem';
import type { Quality } from '../src/store/settingsStore';
import { PostEffects } from '../src/effects/PostEffects';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d), id = (q.get('realm') ?? 'temple') as RealmId;
const land = buildRealm(id), weather = new WeatherSystem(REALMS[id], () => 0.5), base = REALMS[id].terrain.raise; if (q.has('hour')) weather.hour = num('hour', 12); if (q.has('rain')) { weather.kind = 'storm'; weather.intensity = 1; weather.wet = 1; }
const focus = { x: num('tx', 0), y: base, z: num('tz', 0) }; let frames = 0;
function Shot() { useFrame(({ camera, gl }) => { camera.position.set(num('x', 0), base + num('y', 9), num('z', 46)); camera.lookAt(num('tx', 0), base + num('ty', 5), num('tz', 0)); if (++frames === num('frames', 6)) { document.title = 'ready'; console.log('info', JSON.stringify(gl.info.render)); } }, -3); return null; }
await document.fonts.load('40px "Tiro Devanagari Sanskrit"', 'अग्नि'); await assets.preload(['guardian'], ['gadha']);
createRoot(document.getElementById('root')!).render(<Canvas shadows={{ type: PCFShadowMap }} dpr={1} gl={{ antialias: false, preserveDrawingBuffer: true }} onCreated={({ gl }) => { gl.toneMapping = ACESFilmicToneMapping; }} camera={{ fov: num('fov', 55), near: 0.1, far: 1600 }}><Shot /><World land={land} weather={weather} quality={(q.get('q') ?? 'high') as Quality} focus={focus} stagePulse={{ value: 0 }} paused={() => false} onFlash={() => undefined} /><PostEffects palette={REALMS[id].palette} quality={(q.get('q') ?? 'high') as Quality} /></Canvas>);
