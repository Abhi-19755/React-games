// Arena inspector: /lab/world.html?arena=temple&x=0&y=3&z=12&tx=0&ty=2&tz=0
import type { ArenaId } from '@ea/config';
import '@fontsource/tiro-devanagari-sanskrit';
import { createWorld } from '@ea/simulation';
import { ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { assets } from '../src/game/characters/assets';
import { ArenaWorld } from '../src/game/world/environment';
import { SCENES } from '../src/game/world/arenas';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d), id = (q.get('arena') ?? 'temple') as ArenaId;
await document.fonts.load('40px "Tiro Devanagari Sanskrit"', 'अग्नि'); await assets.loadAll();
const gl = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setSize(innerWidth, innerHeight); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = SCENES[id].palette.exposure; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; document.body.append(gl.domElement);
const scene = new Scene(), world = new ArenaWorld(id, gl, scene, { shadow: 2048, grass: 22000, props: 1, far: 1, weather: 1, lod: 1, clouds: true, shafts: true }); scene.add(world.group);
world.syncProps(createWorld({ arena: id, mode: 'duel', seed: 1, fighters: [{ warrior: 'agni', name: '', team: 0 }, { warrior: 'agni', name: '', team: 1 }] }).props);
const camera = new PerspectiveCamera(num('fov', 55), innerWidth / innerHeight, 0.1, 1600); camera.position.set(num('x', 0), num('y', 3), num('z', 12)); camera.lookAt(num('tx', 0), num('ty', 2.4), num('tz', 0)); camera.updateMatrixWorld();
await new Promise((r) => setTimeout(r, 600)); for (let i = 0; i < 6; i++) { world.update(i === 0 ? 8 : 0.03, camera, { x: 0, y: 0, z: 0 }); } gl.render(scene, camera); console.log(JSON.stringify(gl.info.render)); document.title = 'ready';
