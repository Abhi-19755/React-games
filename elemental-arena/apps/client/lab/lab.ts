// Model and animation inspector: /lab/?c=agni,varuna&clip=idle&t=0.2&yaw=30&zoom=1
import { WARRIOR_IDS, type WarriorId } from '@ea/config';
import { ACESFilmicToneMapping, AnimationMixer, Color, DirectionalLight, GridHelper, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assets } from '../src/game/characters/assets';
import { characterMaterial, newSurface } from '../src/game/characters/surface';

const q = new URLSearchParams(location.search), list = (k: string, d: string) => (q.get(k) ?? d).split(','), num = (k: string, d: number) => Number(q.get(k) ?? d);
const chars = (q.get('c') === 'all' ? [...WARRIOR_IDS] : list('c', 'agni')) as WarriorId[], clips = list('clip', 'idle'), times = list('t', '0').map(Number);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; document.body.append(renderer.domElement);
const scene = new Scene(); scene.background = new Color('#39404a'); scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.7;
const sun = new DirectionalLight('#fff0d8', 3.4); sun.position.set(-3, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -8; sun.shadow.camera.right = 8; scene.add(sun, new HemisphereLight('#bcd4ff', '#50402c', 0.6));
const floor = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#6a665c', roughness: 0.95 })); floor.receiveShadow = true; scene.add(floor, new GridHelper(20, 20, '#888', '#777'));
const n = Math.max(chars.length, clips.length, times.length), gap = num('gap', 1.7), rows = num('rows', 1), per = Math.ceil(n / rows);
await assets.load(chars);
for (let i = 0; i < n; i++) {
  const c = chars[i % chars.length], model = clone(assets.model(c).scene), state = newSurface();
  model.traverse((o) => { if (o.name === 'BodyFar' || o.parent?.name === 'BodyFar') o.visible = false; if (o instanceof Mesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.material = characterMaterial(o.material, state); } });
  model.position.set(((i % per) - (per - 1) / 2) * gap, 0, -Math.floor(i / per) * 3); model.rotation.y = (num('yaw', 0) * Math.PI) / 180;
  const mixer = new AnimationMixer(model), name = clips[i % clips.length], clip = assets.clips(c).find((k) => k.name === `${c}_${name}` || k.name === name); if (!clip) throw new Error(`No clip ${name}`);
  const t = times[i % times.length]; mixer.clipAction(clip).play(); mixer.setTime(Math.min(clip.duration - 1e-3, q.has('frac') ? t * clip.duration : t)); scene.add(model);
}
const camera = new PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 100), zoom = num('zoom', 1), cy = num('y', 1), width = Math.max(num('min', 2.2), per * gap), dist = (Math.max(width / camera.aspect, 2.5) / 2 / Math.tan((15 * Math.PI) / 180) + 0.8) / zoom;
camera.position.set(0, cy + dist * num('tilt', 0.1), dist); camera.lookAt(0, cy, -(rows - 1) * 1.5); renderer.render(scene, camera); document.title = 'ready';
