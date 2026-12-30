import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Group, type PerspectiveCamera, PointLight, Vector3 } from 'three';
import { CharacterView } from '../characters/CharacterView';
import { surfaceTime } from '../characters/surface';
import { WARRIORS } from '../characters/CharacterStats';
import { CombatEngine } from '../combat/CombatEngine';
import { WEAPON_IDS } from '../data/types';
import { PostEffects } from '../effects/PostEffects';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import type { RealmLand } from '../realms';
import { world } from '../shaders/common';
import { useGame } from '../store/gameStore';
import { usePlayer } from '../store/playerStore';
import { useSettings } from '../store/settingsStore';
import { weaponModel } from '../weapons/WeaponModels';
import { platformTop } from '../world/propLayout';
import { flatTerrain } from '../world/TerrainGenerator';
import { WeatherSystem } from '../world/WeatherSystem';
import { World } from '../world/World';
import { damp } from '../shared/math';
import { fogOver } from '../utils/material';
import { Mesh, type MeshStandardMaterial } from 'three';

const LENGTH = { sword: 1.36, gadha: 1.5, bow: 1.76, spear: 2.72 }, MIDDLE = { sword: 0.45, gadha: 0.36, bow: 0, spear: 0.35 };
/** The living backdrop of every menu: the current realm, your warrior standing on its stage, and the weapons in their cards. */
export function MenuStage({ land }: { land: RealmLand }) {
  const { scene, camera, gl } = useThree(), quality = useSettings((s) => s.quality), warrior = usePlayer((s) => s.warrior), weapon = usePlayer((s) => s.weapon), top = platformTop(land.realm.platforms[0]), focus = useMemo(() => ({ x: 0, y: top, z: 12 }), [top]), weather = useMemo(() => new WeatherSystem(land.realm), [land]), pulse = useMemo(() => ({ value: 0 }), []), time = useRef(0);
  const view = useMemo(() => { const e = new CombatEngine(new PhysicsWorld(flatTerrain(), [], 1 / 60)), a = e.add({ name: '', role: 'player', team: 1, model: warrior, weapon, stats: WARRIORS[warrior].stats, position: { x: 0, y: top, z: 12 }, yaw: 0.35 }); return { e, v: new CharacterView(a) }; }, [warrior, weapon, top]);
  useEffect(() => { scene.add(view.v.root); if (view.v.cape) scene.add(view.v.cape.mesh); return () => { view.v.cape?.mesh.removeFromParent(); view.v.dispose(); view.e.dispose(); }; }, [view, scene]);
  const key = useMemo(() => new PointLight('#ffd9a8', 34, 11, 1.5), []); useEffect(() => { scene.add(key); return () => { scene.remove(key); }; }, [key, scene]);
  const rack = useMemo(() => { const group = new Group(), light = new PointLight('#ffe2b8', 60, 14, 1.4), spin = WEAPON_IDS.map(() => 0.3); const items = WEAPON_IDS.map((id) => { const m = weaponModel(id), holder = new Group(); m.root.rotation.x = -Math.PI / 2; m.root.position.y = -MIDDLE[id]; m.root.traverse((o) => { if (o instanceof Mesh) { fogOver(o.material as MeshStandardMaterial); o.castShadow = false; } }); holder.add(m.root); group.add(holder); return { id, holder, m }; }); group.add(light); return { group, items, light, spin }; }, []);
  useEffect(() => { scene.add(rack.group); let held = -1, x = 0; const down = (e: PointerEvent) => { held = [...document.querySelectorAll('.card')].findIndex((c) => c.contains(e.target as Node)); x = e.clientX; }, move = (e: PointerEvent) => { if (held >= 0 && e.buttons) { rack.spin[held] += (e.clientX - x) * 0.012; x = e.clientX; } }, up = () => { held = -1; }; addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); return () => { scene.remove(rack.group); removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); }; }, [rack, scene]);
  const at = useMemo(() => ({ pos: new Vector3(), look: new Vector3(), want: new Vector3(), wantLook: new Vector3(), p: new Vector3(), first: true }), [land]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1), t = (time.current += dt), screen = useGame.getState().screen, cam = camera as PerspectiveCamera; surfaceTime.value = t; const sway = Math.sin(t * 0.17) * 0.18, wide = Math.min(1, cam.aspect / 1.6);
    if (screen === 'intro') { const a = 0.9 - t * 0.022; at.want.set(Math.sin(a) * 66, top + 17 - Math.min(9, t * 0.45), Math.cos(a) * 66); at.wantLook.set(0, top + 9, -20); } else if (screen === 'character') { at.want.set(1.1 + sway, top + 1.35, 12 + 4.1); at.wantLook.set(1.0 * wide, top + 1.12, 12); } else if (screen === 'menu') { at.want.set(-1.5 + sway, top + 1.5, 12 + 4.9); at.wantLook.set(-1.55 * wide, top + 1.45, 12); } else { at.want.set(-7 + sway * 4, top + 4.2, 27); at.wantLook.set(-2, top + 6, -30); }
    const k = at.first ? 1 : damp(screen === 'intro' ? 1.2 : 2.6, dt); at.first = false; at.pos.lerp(at.want, k); at.look.lerp(at.wantLook, k); cam.position.copy(at.pos); cam.lookAt(at.look); if (cam.fov !== 46) { cam.fov = 46; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    view.v.root.visible = screen !== 'weapon' && screen !== 'intro'; if (view.v.cape) view.v.cape.mesh.visible = view.v.root.visible; view.v.update(dt, 0, world.uWind.value, t);
    // Each weapon is placed behind the opening in its card, wherever the layout has put it.
    const cards = screen === 'weapon' ? document.querySelectorAll('.card .window') : null, chosen = usePlayer.getState().weapon; rack.group.visible = !!cards?.length; key.visible = view.v.root.visible; key.position.set(-1.6, top + 2.6, 15.2);
    if (cards?.length) { const D = 4, h = 2 * D * Math.tan((cam.fov * Math.PI) / 360); rack.items.forEach((it, i) => { const r = cards[i]?.getBoundingClientRect(); if (!r) return; it.holder.position.set((((r.left + r.width / 2) / innerWidth) * 2 - 1) * (h * cam.aspect) / 2, (-((r.top + r.height / 2) / innerHeight) * 2 + 1) * h / 2, -D); const s = ((r.height / innerHeight) * h * 1.02) / LENGTH[it.id]; it.holder.scale.setScalar(s * (it.id === chosen ? 1.05 : 0.96)); if (it.id === chosen) rack.spin[i] += dt * 0.35; it.holder.rotation.set(0, rack.spin[i] + (it.id === 'bow' ? Math.PI / 2 : 0), it.id === 'bow' ? 0 : -0.32); it.m.glow.emissiveIntensity = it.id === chosen ? 4.5 + Math.sin(t * 3) : 1.2; }); rack.light.position.set(0, 1.2, -1.2); rack.group.position.copy(cam.position); rack.group.quaternion.copy(cam.quaternion); }
    gl.info.reset();
  }, -1.5);
  return <><World land={land} weather={weather} quality={quality} focus={focus} stagePulse={pulse} paused={() => false} onFlash={() => undefined} /><PostEffects palette={land.realm.palette} quality={quality} /></>;
}
