// Model and animation inspector. Open /lab/?c=swordsman,archer&w=sword,bow&clip=l1&t=0.2&yaw=30&zoom=1
import { ACESFilmicToneMapping, AnimationMixer, Color, DirectionalLight, GridHelper, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, WebGLRenderer, type Object3D } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assets } from '../src/core/AssetManager';
import { characterMaterial, newSurface } from '../src/characters/surface';
import { weaponModel } from '../src/weapons/WeaponModels';
import { attachWeapon } from '../src/weapons/attach';
import { CHARACTER_IDS, type CharacterId } from '../src/data/assets';
import type { WeaponId } from '../src/data/types';

const q = new URLSearchParams(location.search), list = (k: string, d: string) => (q.get(k) ?? d).split(','), num = (k: string, d: number) => Number(q.get(k) ?? d);
const chars = (q.get('c') === 'all' ? [...CHARACTER_IDS] : list('c', 'swordsman')) as CharacterId[], weapons = list('w', 'sword') as WeaponId[], clips = list('clip', 'idle'), times = list('t', '0').map(Number);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; document.body.append(renderer.domElement);
const scene = new Scene(); scene.background = new Color('#39404a'); scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.7;
const sun = new DirectionalLight('#fff0d8', 3.4); sun.position.set(-3, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -8; sun.shadow.camera.right = 8; scene.add(sun, new HemisphereLight('#bcd4ff', '#50402c', 0.6));
const floor = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#6a665c', roughness: 0.95 })); floor.receiveShadow = true; scene.add(floor, new GridHelper(20, 20, '#888', '#777'));
const n = Math.max(chars.length, clips.length, times.length, weapons.length), gap = num('gap', 1.7);
const camera = new PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 100);
await assets.preload(chars, weapons);
if (q.has('weapons')) weapons.forEach((w, i) => { const m = weaponModel(w); m.root.rotation.x = -Math.PI / 2; m.root.position.set((i - (weapons.length - 1) / 2) * 0.8, 1, 0); const g = m.root; g.rotation.y = 0; scene.add(g); });
else for (let i = 0; i < n; i++) {
  const c = chars[i % chars.length], w = weapons[i % weapons.length], model: Object3D = clone(assets.character(c).scene), state = newSurface();
  model.traverse((o) => { if (o instanceof Mesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.material = characterMaterial(o.material, state); } });
  const weapon = weaponModel(w); attachWeapon(model, w, weapon);
  model.position.x = (i - (n - 1) / 2) * gap; model.rotation.y = (num('yaw', 0) * Math.PI) / 180;
  const mixer = new AnimationMixer(model), name = clips[i % clips.length], clip = assets.clips(w).find((k) => k.name === `${w}_${name}` || k.name === name);
  if (!clip) throw new Error(`No clip ${name}`);
  const a = mixer.clipAction(clip); a.play(); mixer.setTime(Math.min(clip.duration - 1e-3, times[i % times.length])); scene.add(model);
}
const zoom = num('zoom', 1), cy = num('y', 1), width = Math.max(2.2, n * gap); const dist = (Math.max(width / camera.aspect, 2.5) / 2 / Math.tan((15 * Math.PI) / 180) + 0.8) / zoom;
camera.position.set(0, cy + dist * 0.1, dist); camera.lookAt(0, cy, 0);
renderer.render(scene, camera); document.title = 'ready';
