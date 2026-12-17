// Dev-only contact sheet. `?moves=p1,hk` shows each move at the tick it connects. Open /lab/?f=kiln&clip=walk&yaw=30 while `npm run dev` is running.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FIGHTERS, type FighterId, type MoveId } from '@voltgrave/shared';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { AnimationController } from '../src/fighters/AnimationController';
import { surfaceMaterial } from '../src/fighters/surface';

const q = new URLSearchParams(location.search), W = 1500, H = 820, sheet = q.get('moves')?.split(','), n = sheet?.length ?? Number(q.get('n') ?? 5);
const canvas = document.querySelector('canvas')!, gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
gl.setSize(W, H); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.setScissorTest(true);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a2f36');
scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.5;
const key = new THREE.DirectionalLight('#fff3e0', 3); key.position.set(2, 4, 3); const rim = new THREE.DirectionalLight('#7fc8ff', 3); rim.position.set(-3, 2, -3);
scene.add(key, rim, new THREE.GridHelper(4, 16, '#666', '#444'));
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/models/${q.get('f') ?? 'kiln'}.glb`);
gltf.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = surfaceMaterial(o.material); o.frustumCulled = false; } });
const turn = new THREE.Group(); turn.add(gltf.scene); scene.add(turn);
const anim = new AnimationController(gltf.scene, gltf.animations, gltf.scene.getObjectByName('Armature')!.userData.clips);
const clip = q.get('clip') as string | null, head = q.has('head');
const cam = new THREE.PerspectiveCamera(head ? 16 : 28, W / n / H, 0.1, 50);
for (let i = 0; i < n; i++) {
  if (clip && clip !== 'bind') anim.pose(clip, Number(q.get('t0') ?? 0) + i / n);
  if (sheet) {
    const [name, at] = sheet[i].split('@'), m = FIGHTERS[(q.get('f') ?? 'kiln') as FighterId].moves[name as MoveId];
    anim.pose(name, at ? Number(at) : m ? (m.hits[0]?.from ?? m.projectiles![0].at) / m.total : 0.4);
  }
  turn.rotation.y = THREE.MathUtils.degToRad(q.has('yaw') ? Number(q.get('yaw')) : (i * 360) / n);
  cam.position.set(0, head ? 1.75 : 1.15, head ? 3.6 : 5.6); cam.lookAt(0, head ? 1.6 : 1.05, 0);
  gl.setViewport((i * W) / n, 0, W / n, H); gl.setScissor((i * W) / n, 0, W / n, H); gl.render(scene, cam);
}
document.title = 'ready';
