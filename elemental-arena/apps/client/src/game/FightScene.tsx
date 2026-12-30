import { type Fighter, foes, type GameEvent } from '@ea/simulation';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { type PerspectiveCamera, Vector3 } from 'three';
import { useSettings } from '../stores/settings';
import { hud } from '../ui/hudLink';
import { playEvents, Steps } from './audio/combat';
import { audio } from './audio/engine';
import { ArenaAudio } from './audio/music';
import { FightCamera } from './camera/camera';
import { FighterView } from './characters/FighterView';
import { Effects } from './effects/Effects';
import { DamageNumbers } from './effects/numbers';
import type { InputDevice } from './input/input';
import { perf } from './perf';
import { hurt } from './PostEffects';
import type { Session } from './session';
import { world as sky } from './shaders/common';
import { surfaceTime } from './characters/surface';
import { ArenaWorld } from './world/environment';

const PI2 = Math.PI * 2;
/** Joins the simulation to the picture: reads the world after each step and draws the moment between two steps. */
export function FightScene({ session, input, onEnd }: { session: Session; input: InputDevice; onEnd(): void }) {
  const { gl, scene, camera, size } = useThree(), g = useSettings((s) => s.graphics), key = `${g.shadow}-${g.particles}-${g.distance}-${g.grass}`;
  const stage = useMemo(() => {
    const s = useSettings.getState(), arena = new ArenaWorld(session.world.arena, gl, scene, { shadow: g.shadow, grass: g.grass, props: Math.min(1.2, 0.4 + g.distance * 0.6), far: g.distance, weather: Math.min(1.3, g.particles / 5000), lod: Math.min(1.3, 0.5 + g.distance * 0.5), clouds: g.distance > 0.6, shafts: g.particles > 2500 }), views = new Map<number, FighterView>(), cam = new FightCamera(camera as PerspectiveCamera, session.world.arena), numbers = new DamageNumbers(document.getElementById('numbers') ?? document.body);
    const effects = new Effects(views, { shake: (v, x, z) => cam.shake(v, x, z), flash: (v) => arena.flash(useSettings.getState().reducedFlash ? v * 0.15 : v), pulse: (v) => { arena.pulse.value = Math.max(arena.pulse.value, v); }, kick: (v) => cam.kick(v) }, numbers, g.particles, session.me); effects.debris.limit = Math.round(24 + g.particles / 90); void effects.debris.start(); numbers.enabled = s.damageNumbers;
    scene.add(arena.group, effects.group); const music = new ArenaAudio(arena.land.realm), me = session.world.fighters.find((f) => f.id === session.me); if (me) cam.yaw = Math.atan2(-me.x, -me.z);
    return { arena, views, cam, numbers, effects, music, steps: new Steps(), lock: -2, locked: true, target: new Vector3(), mine: new Vector3(), foe: new Vector3(), ended: false, focus: { x: 0, y: 0, z: 0 }, sprint: 0, warm: 0, spect: -1 };
    // A change of quality rebuilds the stage; nothing in the fight itself is touched.
  }, [session, key, gl, scene, camera]);
  useEffect(() => { input.onLock = (dir) => { const w = session.world, me = w.fighters.find((f) => f.id === session.me); if (!me) return; const list = foes(w, me.team); if (dir === 0) { stage.locked = !stage.locked; stage.lock = stage.locked ? nearest(list, me) : -1; return; } if (!stage.locked || list.length < 2) return; const now = list.find((f) => f.id === stage.lock), at = (f: Fighter) => Math.atan2(f.x - me.x, f.z - me.z), from = now ? at(now) : stage.cam.yaw, next = list.filter((f) => f.id !== stage.lock).map((f) => ({ f, a: (((at(f) - from) * dir) % PI2 + PI2) % PI2 })).sort((a, b) => a.a - b.a)[0]; if (next) stage.lock = next.f.id; }; return () => { input.onLock = () => undefined; }; }, [input, session, stage]);
  useEffect(() => () => { stage.music.dispose(); stage.effects.dispose(); stage.numbers.dispose(); stage.views.forEach((v) => v.dispose()); stage.arena.dispose(); hurt.value = 0; (camera as PerspectiveCamera).clearViewOffset(); }, [stage, camera]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), s = useSettings.getState(), { views, cam, arena, effects } = stage, started = performance.now(); let w = session.world;
    // A view for everyone in the ring. Survival changes who that is halfway through.
    for (const f of w.fighters) { let v = views.get(f.id); if (v && v.warrior !== f.warrior) { v.dispose(); views.delete(f.id); v = undefined; } if (!v) { const twin = w.fighters.some((o) => o.id !== f.id && o.warrior === f.warrior && o.id < f.id); v = new FighterView(f.warrior, f.id, twin); v.place(f); views.set(f.id, v); scene.add(v.root, v.loose); } }
    const me = w.fighters.find((f) => f.id === session.me), alive = me && me.state !== 'DEAD';
    if (me && alive) { const list = foes(w, me.team); if (stage.lock === -2) stage.locked = s.autoLock; if (stage.locked && !list.some((f) => f.id === stage.lock)) stage.lock = nearest(list, me); }
    session.advance(dt, () => { const i = input.read(), yaw = cam.heading, sin = Math.sin(yaw), cos = Math.cos(yaw), r = (v: number) => Math.round(v * 1000) / 1000; return { mx: r(i.mx * cos + i.mz * sin), mz: r(-i.mx * sin + i.mz * cos), yaw: r(yaw), buttons: i.buttons, lock: stage.locked ? stage.lock : -1 }; }, (events: readonly GameEvent[]) => {
      w = session.world; for (const f of w.fighters) views.get(f.id)?.tick(f); effects.handle(events, w); playEvents(events, w, session.me); hud.events(events, w, session.me); if (events.some((e) => e.type === 'hit' && e.to === session.me)) hurt.value = Math.min(1, hurt.value + 0.45);
    }); w = session.world; perf.sim = performance.now() - started;
    if (!session.paused) { surfaceTime.value += dt; } const time = sky.uTime.value, a = session.alpha, step = session.paused ? 0 : dt; const mineView = views.get(session.me);
    const lockedFoe = w.fighters.find((f) => f.id === stage.lock && f.state !== 'DEAD'), mate = !alive ? w.fighters.find((f) => f.state !== 'DEAD' && f.team === me?.team) ?? w.fighters.find((f) => f.state !== 'DEAD') : me; const center = mate ? views.get(mate.id)?.root.position : mineView?.root.position; if (center) stage.mine.copy(center); const lookAt = stage.locked && alive && lockedFoe ? views.get(lockedFoe.id)?.root.position : null; if (lookAt) stage.foe.copy(lookAt);
    for (const f of w.fighters) { const v = views.get(f.id)!, mark = f.id === session.me ? lockedFoe : w.fighters.filter((o) => o.team !== f.team && o.state !== 'DEAD').sort((p, q) => Math.hypot(p.x - f.x, p.z - f.z) - Math.hypot(q.x - f.x, q.z - f.z))[0]; const t = mark ? views.get(mark.id) : undefined; v.update(f, step, a, time, w.match, t ? stage.target.copy(t.root.position) : null, camera.position, arena.land.realm.wind); }
    cam.turn(input.lookX, input.lookY, s.invertY); input.lookX = input.lookY = 0; if (input.wheel) { cam.zoom = Math.min(1.6, Math.max(0.7, cam.zoom + input.wheel * 0.08)); input.wheel = 0; }
    stage.sprint += ((me?.state === 'SPRINT' ? 1 : 0) - stage.sprint) * Math.min(1, dt * 6); const over = w.match.phase === 'matchEnd' || (w.match.phase === 'roundEnd' && w.match.t > 60);
    if (!session.paused || over) { if ((over || (me && !alive && w.match.mode !== 'brawl')) && !s.reducedMotion) { const winner = w.fighters.find((f) => f.team === (w.match.phase === 'matchEnd' ? w.match.winner : w.match.roundWinner) && f.state !== 'DEAD'), v = winner ? views.get(winner.id) : undefined; cam.circle(dt, v ? v.root.position : stage.mine, v ? 3.1 : 5, v ? 1.5 : 2.2, 0.22); } else if (w.match.phase === 'intro' && w.match.t < 105 && !s.reducedMotion && w.match.round === 1 && w.match.mode !== 'training') intro(camera as PerspectiveCamera, views, session.me, w.match.t + a, stage.foe); else cam.update(dt, stage.mine, lookAt ? stage.foe : null, stage.sprint, { distance: s.cameraDistance, shake: s.shake, calm: s.reducedMotion, ultimate: me?.state === 'ULTIMATE' }, w, time); }
    cam.slide(w.match.phase === 'matchEnd' && w.match.mode !== 'brawl' && w.match.t > 60, dt, size.width, size.height);
    // Never let a fighter fill the screen between the camera and the fight.
    for (const [id, v] of views) { const d = camera.position.distanceTo(v.head); v.opacity = d < 1.1 && id !== stage.lock ? Math.max(0.15, (d - 0.3) / 0.8) : 1; }
    const fx = lookAt ? (stage.mine.x + stage.foe.x) / 2 : stage.mine.x, fz = lookAt ? (stage.mine.z + stage.foe.z) / 2 : stage.mine.z; stage.focus.x = fx; stage.focus.z = fz; camera.updateMatrixWorld(); arena.syncProps(w.props); arena.update(step, camera, stage.focus); stage.numbers.enabled = s.damageNumbers; effects.update(w, step, a, time, camera, me?.team ?? 0, size.width, size.height); if (!session.paused) stage.steps.update(w, step);
    audio.ear.x = stage.mine.x; audio.ear.z = stage.mine.z; audio.ear.yaw = cam.yaw; const low = me ? me.hp / 200 : 1; stage.music.setIntensity(w.match.phase === 'fight' ? (w.match.mode === 'training' ? 0.35 : 0.62 + (low < 0.35 ? 0.2 : 0) + (w.match.clock < 900 || w.match.sudden ? 0.2 : 0)) : 0.2); hurt.value = Math.max(low < 0.25 && alive ? 0.22 + 0.1 * Math.sin(time * 5) : 0, hurt.value - dt * 1.6);
    hud.frame(w, session.me, stage.locked ? stage.lock : -1, camera, size.width, size.height, views, input.usingPad); perf.bodies = effects.count; perf.ping = session.ping;
    if (w.match.phase === 'matchEnd' && w.match.t > 130 && !stage.ended) { stage.ended = true; onEnd(); }
  }, -1);
  return null;
}
const nearest = (list: Fighter[], me: Fighter) => [...list].sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0]?.id ?? -1;
/** The opening of a match: one slow move past each fighter, then behind the player. */
function intro(c: PerspectiveCamera, views: ReadonlyMap<number, FighterView>, me: number, t: number, tmp: Vector3) { const other = [...views.values()].find((v) => v.id !== me), v = t < 52 && other ? other : views.get(me); if (!v) return; const k = t < 52 ? t / 52 : (t - 52) / 53, y = v.root.rotation.y, side = t < 52 ? 1 : -1, a = y + side * (0.75 - k * 0.5), r = 2.5 - k * 0.45; tmp.copy(v.root.position); c.position.set(tmp.x + Math.sin(a) * r, 1.15 + k * 0.35, tmp.z + Math.cos(a) * r); c.up.set(0, 1, 0); c.lookAt(tmp.x + Math.cos(y) * 0.25 * side, 1.28, tmp.z - Math.sin(y) * 0.25 * side); c.fov = 42; c.updateProjectionMatrix(); }
