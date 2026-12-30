import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { type PerspectiveCamera, Vector3 } from 'three';
import { combatAudio, sfx } from '../audio/CombatAudio';
import { audio } from '../audio/AudioManager';
import { EnvironmentAudio } from '../audio/EnvironmentAudio';
import { CinematicCamera, Shake } from '../camera/CinematicCamera';
import { LockOnCamera } from '../camera/LockOnCamera';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { CharacterView } from '../characters/CharacterView';
import { surfaceTime } from '../characters/surface';
import { WARRIORS } from '../characters/CharacterStats';
import type { EnemyInfo } from '../data/enemies';
import { EffectsDirector } from '../effects/EffectsDirector';
import { PostEffects } from '../effects/PostEffects';
import type { RealmLand } from '../realms';
import { world } from '../shaders/common';
import { useGame, type Launch } from '../store/gameStore';
import { playerPower, playerStats, slotUnlocked, usePlayer } from '../store/playerStore';
import { QUALITY, useSettings } from '../store/settingsStore';
import { perf } from '../utils/perf';
import type { PropField } from '../world/Props';
import { type Flash, WeatherSystem } from '../world/WeatherSystem';
import { World } from '../world/World';
import { GameEngine, SCENE } from './GameEngine';
import { input, live } from './session';

/** One fight on screen: owns the simulation, the views of everyone in it, the cameras and the sound. */
export function GameStage({ land, launch }: { land: RealmLand; launch: Launch }) {
  const { scene, camera, gl } = useThree(), quality = useSettings((s) => s.quality), clock = useRef(0), field = useRef<PropField | null>(null), look = useMemo(() => new Vector3(), []);
  const s = useMemo(() => {
    const p = usePlayer.getState(), set = useSettings.getState();
    const game = new GameEngine({ mode: launch.mode, land, warrior: p.warrior, weapon: p.weapon ?? WARRIORS[p.warrior].weapon, stats: playerStats(p), weaponPower: (w) => playerPower(usePlayer.getState(), w), unlocked: (slot) => slotUnlocked(usePlayer.getState().level, slot), difficulty: set.difficulty, friendlyFire: set.friendlyFire, chapter: launch.chapter, boss: launch.boss, seed: Date.now() & 0xffff, onReward: (xp, essence) => { const ups = usePlayer.getState().reward(xp, essence); if (ups) { const now = usePlayer.getState(), pl = game.player, share = pl.health / pl.stats.health; pl.stats = playerStats(now); pl.health = pl.stats.health * share; } return ups; }, onWave: (n) => usePlayer.getState().recordWave(n), onClear: (b) => { if (launch.mode === 'story') usePlayer.getState().finishChapter(launch.chapter ?? 0, b); } });
    const views = new Map<number, CharacterView>(), shake = new Shake(), lock = new LockOnCamera(), orbit = new ThirdPersonCamera(game.combat.physics, lock), scenes = new CinematicCamera(game.combat.physics), weather = new WeatherSystem(land.realm), effects = new EffectsDirector(game, views, land.realm, QUALITY[set.quality].particles, shake); orbit.snap(land.realm.spawnYaw); return { game, views, shake, orbit, scenes, weather, effects, camera };
  }, [land, launch, camera]);
  useEffect(() => {
    const { game, scenes, effects } = s, sound = new EnvironmentAudio(land.realm), off = [combatAudio(game.combat, game.player.id)], bus = game.combat.bus, centre = { x: 0, y: land.realm.terrain.raise, z: 0 }; live.session = s; scene.add(effects.group); input.enabled = true; const subject = (id: number) => { const a = game.combat.actor(id); return a ? { position: a.position, yaw: a.yaw, height: a.height } : null; };
    if (launch.mode !== 'training') { const me = subject(game.player.id); if (me) scenes.play('realm', SCENE.intro / 60, me, centre); }
    off.push(bus.on('boss', (e) => { const b = subject(e.actor); if (b && e.kind === 'intro') scenes.play('boss', SCENE.bossIntro / 60, b, centre); }), bus.on('ability', (e) => { const a = subject(e.actor); if (a && e.ultimate && e.actor === game.player.id) scenes.play('ultimate', 1.45, a, centre); }), bus.on('execution', (e) => { const a = subject(e.attacker); if (a && e.attacker === game.player.id) scenes.play('execution', 1.05, a, centre); }), bus.on('break', (e) => { const i = game.breakables.get(e.id); if (i !== undefined && field.current) { field.current.hidden.add(i); field.current.update(camera, true); } }));
    const mood = window.setInterval(() => { const boss = game.enemies.boss; sound.setIntensity(game.phase === 'won' || game.phase === 'lost' ? 0 : boss ? 0.8 + boss.boss!.phase * 0.12 : game.phase === 'fight' && game.enemies.foes.some((f) => f.brain.alert) ? 0.6 : 0.05); sound.update(s.weather); }, 300);
    return () => { window.clearInterval(mood); off.forEach((f) => f()); sound.dispose(); scene.remove(effects.group); effects.dispose(); s.views.forEach((v) => v.dispose()); s.views.clear(); game.dispose(); input.enabled = false; input.release(); live.session = null; };
  }, [s, land, launch, scene, camera]);
  useEffect(() => { s.game.onTick = () => s.views.forEach((v) => v.tick()); }, [s]);
  const paused = useCallback(() => useGame.getState().paused, []), flash = useCallback((f: Flash) => { s.effects.distantBolt(f.yaw, f.distance); sfx.thunder(null, 1.5, f.distance / 340); }, [s]), onField = useCallback((f: PropField) => { field.current = f; }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1), { game, views, orbit, scenes, effects, shake } = s, set = useSettings.getState(), stopped = useGame.getState().paused; input.poll(dt); if (input.state.pausePressed) { input.state.pausePressed = false; if (scenes.shot && (game.phase === 'intro' || game.phase === 'bossIntro')) { scenes.stop(); game.skipScene(); } else if (game.phase !== 'won' && game.phase !== 'lost') useGame.getState().pause(!stopped); }
    const t0 = performance.now(); if (!stopped) { clock.current += dt; surfaceTime.value = clock.current; if (scenes.shot && ['intro', 'bossIntro'].includes(game.phase) && input.state.pressed.length && scenes.shot.age > 0.6) { scenes.stop(); game.skipScene(); } game.update(dt, input.state, orbit.yaw, orbit.pitch, () => input.consume()); } perf.simMs += (performance.now() - t0 - perf.simMs) * 0.05;
    const scale = game.loop.timeScale, step = stopped ? 0 : dt * scale, alpha = game.loop.alpha;
    for (const a of game.combat.actors) if (!views.has(a.id)) { const info: EnemyInfo | undefined = game.enemies.foes.find((f) => f.actor === a)?.info, v = new CharacterView(a, info?.tint, info?.ghost); views.set(a.id, v); scene.add(v.root); if (v.cape) scene.add(v.cape.mesh); }
    for (const [id, v] of views) if (!game.combat.actors.includes(v.actor)) { v.cape?.mesh.removeFromParent(); v.dispose(); views.delete(id); }
    for (const v of views.values()) v.update(step, alpha, world.uWind.value, clock.current); effects.update(step, alpha);
    const p = game.player, me = views.get(p.id), at = me ? me.root.position : p.position, locked = game.control.lock === null ? undefined : game.combat.actor(game.control.lock), foe = locked ? views.get(locked.id) : undefined;
    const view = orbit.update(stopped ? 0 : dt, { position: at, height: p.height, speed: p.speed, sprinting: p.sprinting, aiming: p.aiming, scale: p.scale }, { lookX: stopped ? 0 : input.state.lookX, lookY: stopped ? 0 : input.state.lookY, wheel: input.state.wheel, sensitivity: set.sensitivity, invertY: set.invertY }, locked && foe && !p.aiming ? { position: foe.root.position, height: locked.height } : null), shot = scenes.update(stopped ? 0 : dt, view), v = shot ?? view, cam = camera as PerspectiveCamera; input.endFrame();
    shake.strength = set.shake; const o = shake.offset(stopped ? 0 : dt, clock.current); cam.position.set(v.position.x + o.x, v.position.y + o.y, v.position.z); look.set(v.target.x + o.x, v.target.y + o.y, v.target.z); cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateZ(o.roll); if (Math.abs(cam.fov - v.fov) > 0.01) { cam.fov = v.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    if (me) { const hide = !shot && orbit.closeness > 0.55; me.root.visible = !hide; if (me.cape) me.cape.mesh.visible = !hide; } audio.ear.x = at.x; audio.ear.z = at.z; audio.ear.yaw = orbit.yaw;
    perf.calls = gl.info.render.calls; perf.triangles = gl.info.render.triangles; perf.memory = { ...gl.info.memory }; gl.info.reset(); perf.frameMs += (delta * 1000 - perf.frameMs) * 0.05; perf.fps = 1000 / Math.max(1, perf.frameMs); void state;
  }, -1.5);
  return <><World land={land} weather={s.weather} quality={quality} focus={s.game.player.position} stagePulse={s.effects.pulse} paused={paused} onFlash={flash} onField={onField} /><PostEffects palette={land.realm.palette} quality={quality} /><AdaptiveResolution /></>;
}
/** Lowers the internal resolution when frames run long, and raises it again when there is room. */
function AdaptiveResolution() {
  const setDpr = useThree((s) => s.setDpr), gl = useThree((s) => s.gl), quality = useSettings((s) => s.quality), adaptive = useSettings((s) => s.adaptive), t = useRef({ since: 0, frames: 0, scale: 1, calm: 0, before: 0, rest: 0 });
  const apply = (scale: number) => { const base = Math.min(window.devicePixelRatio, 2); t.current.scale = perf.scale = scale; setDpr((base * QUALITY[quality].dpr * scale) / Math.max(1, base * 0.8)); };
  useEffect(() => { gl.info.autoReset = false; t.current = { since: 0, frames: 0, scale: 1, calm: 0, before: 0, rest: 0 }; apply(1); }, [quality, adaptive, setDpr, gl]);
  useFrame((_, dt) => {
    const s = t.current; if (!adaptive || document.hidden || dt > 0.25) return;
    s.since += dt; s.frames++; if (s.since < 1.5) return;
    const ms = (s.since / s.frames) * 1000; s.since = s.frames = 0;
    // If fewer pixels did not make it faster, something else is the limit: give the sharpness back and leave it alone for a while.
    if (s.before) { const helped = ms < s.before * 0.96; s.before = 0; if (!helped) { s.rest = 20; apply(Math.min(1, s.scale + 0.15)); return; } }
    if (s.rest > 0) { s.rest--; return; }
    if (ms > 19.5 && s.scale > 0.6) { s.before = ms; s.calm = 0; apply(Math.max(0.6, s.scale - 0.15)); }
    else if (ms < 17.4 && s.scale < 1 && ++s.calm > 4) { s.calm = 0; apply(Math.min(1, s.scale + 0.05)); }
  });
  return null;
}
