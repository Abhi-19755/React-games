import type { ArenaId, WarriorId } from '@ea/config';
import { WARRIORS } from '@ea/config';
import { damp } from '@ea/shared';
import { createWorld, type Fighter } from '@ea/simulation';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type PerspectiveCamera, PointLight, Vector3 } from 'three';
import { useSettings } from '../stores/settings';
import { ArenaAudio } from './audio/music';
import { FighterView } from './characters/FighterView';
import { surfaceTime } from './characters/surface';
import { ELEMENT_COLOR, ParticleSystem } from './effects/particles';
import { world as sky } from './shaders/common';
import { ArenaWorld } from './world/environment';

/** Dragging turns the warrior on the selection screen. */
export const turntable = { yaw: 0, spin: 0 };
export type Framing = 'title' | 'menu' | 'select' | 'arena';
const SHOT: Record<Framing, { r: number; h: number; look: number; side: number; fov: number }> = { title: { r: 5.4, h: 1.05, look: 2.35, side: 0, fov: 46 }, menu: { r: 3.7, h: 1.25, look: 1.22, side: 0.95, fov: 40 }, select: { r: 3.55, h: 1.18, look: 1.02, side: 0.05, fov: 40 }, arena: { r: 15, h: 4.4, look: 3.4, side: 0, fov: 54 } };
/** The menu is a place: the chosen warrior waits in the arena while the player decides. */
export function MenuScene({ arena, warrior, framing }: { arena: ArenaId; warrior: WarriorId; framing: Framing }) {
  const { gl, scene, camera } = useThree(), g = useSettings((s) => s.graphics), key = `${g.shadow}-${g.distance}-${g.grass}`;
  const land = useMemo(() => { const a = new ArenaWorld(arena, gl, scene, { shadow: g.shadow, grass: g.grass, props: Math.min(1.2, 0.4 + g.distance * 0.6), far: g.distance, weather: Math.min(1.2, g.particles / 5000), lod: 1, clouds: g.distance > 0.6, shafts: g.particles > 2500 }); a.syncProps(createWorld({ arena, mode: 'duel', seed: 1, fighters: [{ warrior: 'agni', name: '', team: 0 }] }).props); scene.add(a.group); return a; }, [arena, key, gl, scene]);
  useEffect(() => () => land.dispose(), [land]); useEffect(() => { const m = new ArenaAudio(land.land.realm); m.setIntensity(0.08); return () => m.dispose(); }, [land]);
  const actor = useMemo(() => { const w = createWorld({ arena, mode: 'duel', seed: 1, fighters: [{ warrior, name: '', team: 0 }] }), f = w.fighters[0] as Fighter; Object.assign(f, { x: 0, z: 0, yaw: 0 }); const v = new FighterView(warrior, 0); v.place(f); scene.add(v.root, v.loose); const c = ELEMENT_COLOR[WARRIORS[warrior].element], key = new PointLight('#fff', 26, 9, 1.8), rim = new PointLight(WARRIORS[warrior].colors.main, 30, 8, 1.7); key.position.set(1.5, 2.3, 2.6); rim.position.set(-1.7, 1.9, -1.8); const p = new ParticleSystem(900); scene.add(key, rim, p.group); return { v, f, c, key, rim, p, born: 0 }; }, [warrior, arena, scene]);
  useEffect(() => () => { actor.v.dispose(); actor.p.dispose(); scene.remove(actor.key, actor.rim, actor.p.group); }, [actor, scene]); const eye = useRef<{ at: Vector3; look: Vector3; on: boolean }>({ at: new Vector3(), look: new Vector3(), on: false });
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), t = sky.uTime.value, s = SHOT[framing], calm = useSettings.getState().reducedMotion; surfaceTime.value += dt; actor.born += dt; turntable.yaw += turntable.spin * dt; turntable.spin *= Math.exp(-dt * 3); if (framing !== 'select') turntable.yaw *= Math.exp(-dt * 4); const f = actor.f; f.yaw = turntable.yaw + (framing === 'menu' ? -0.3 : 0); actor.v.place(f);
    // A new choice arrives with a flourish, then settles into its stance.
    const pose = actor.born < 1.9 && framing === 'select'; actor.v.update(f, dt, 0, t, { phase: pose ? 'matchEnd' : 'fight', t: 0, roundWinner: -1, winner: pose ? 0 : -1 }, null, camera.position, land.land.realm.wind); actor.v.root.visible = actor.v.loose.visible = framing !== 'arena'; actor.key.visible = actor.rim.visible = framing !== 'arena';
    if (framing !== 'arena' && Math.random() < (actor.born < 0.5 ? 1 : 0.35)) { const a = Math.random() * 6.28, r = 0.5 + Math.random() * 0.8; actor.p.emit({ shape: 'spark', count: actor.born < 0.4 ? 6 : 1, at: { x: Math.sin(a) * r, y: Math.random() * (actor.born < 0.4 ? 1.8 : 0.4), z: Math.cos(a) * r }, dir: { x: 0, y: 1, z: 0 }, stray: 0.4, speed: [0.3, 1.4], life: [1, 2.4], size: [0.018, 0.045], color: actor.c[0], color2: actor.c[1], swirl: 0.7 }); } actor.p.update(dt);
    const drift = calm ? 0 : Math.sin(t * 0.11) * (framing === 'arena' ? 0.5 : 0.1), e = eye.current; const at = new Vector3(Math.sin(drift) * s.r + s.side, s.h, Math.cos(drift) * s.r), look = new Vector3(s.side, s.look, framing === 'arena' ? -4 : 0); if (!e.on || calm) { e.at.copy(at); e.look.copy(look); e.on = true; } const k = damp(2.6, dt); e.at.lerp(at, k); e.look.lerp(look, k); const c = camera as PerspectiveCamera; c.position.copy(e.at); c.up.set(0, 1, 0); c.lookAt(e.look); const wide = c.aspect < 1.5 ? 6 : 0; c.fov += (s.fov + wide - c.fov) * k; c.updateProjectionMatrix(); c.updateMatrixWorld(); land.update(dt, c, { x: 0, y: 0, z: 0 });
  }, -1);
  return null;
}
