import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Vector3, type PerspectiveCamera } from 'three';
import { ARENAS, ArenaSimulation, clamp, damp, EnemyAI, FIGHTERS, IDLE_INPUT, lerp, lerpAngle, MatchDirector, MAX_ENERGY, newCombatState, SURVIVAL_HEAL, TICK, TrainingDummy, type CombatEvent, type FighterDefinition, type FighterState } from '@voltgrave/shared';
import { audio } from '../audio/AudioManager';
import { CameraController } from '../camera/CameraController';
import { Effects } from '../effects/Effects';
import { fx } from '../effects/fx';
import { FighterModel } from '../fighters/FighterModel';
import { surfaceTime } from '../fighters/surface';
import { useGame } from './GameStateManager';
import { net, useNet } from '../net/MultiplayerManager';
import { input } from './InputController';
import { live } from './live';

const copy = (s: FighterState): FighterState => ({ ...s, position: { ...s.position }, velocity: { ...s.velocity }, combat: { ...s.combat } });
const blank = (f: FighterDefinition, spawn: { position: FighterState['position']; yaw: number }): FighterState =>
  ({ position: { ...spawn.position }, velocity: { x: 0, y: 0, z: 0 }, yaw: spawn.yaw, grounded: true, move: 'idle', moveTime: 0, impactSpeed: 0, combat: newCombatState(f) });
/** Real seconds a training knockout is held before both fighters reset. */
const KO_HOLD = 3.4;
const probe = new Vector3();
interface Bout { sim: ArenaSimulation; director: MatchDirector | null; ai: EnemyAI | null; dummy: TrainingDummy; online: boolean; told: boolean }

/** Runs the shared simulation at a fixed 60 ticks and draws it, interpolated, at whatever rate the screen allows. */
export function Match() {
  const fighter = useGame((s) => s.fighter), encounter = useGame((s) => s.encounter), arena = useGame((s) => s.arena);
  const online = useGame((s) => s.mode === 'online' && s.screen !== 'menu' && s.screen !== 'lobby'), seat = useNet((s) => s.seat), matchNo = useNet((s) => s.match);
  /** Which of the simulation's two fighters is the person at this keyboard. */
  const mine = online ? seat : 0, theirs = 1 - mine;
  const you = FIGHTERS[fighter], foe = encounter.foe, camera = useThree((s) => s.camera) as PerspectiveCamera;
  const rig = useMemo(() => new CameraController(camera), [camera]);
  const bout = useRef<Bout>(null), sim = useRef<ArenaSimulation>(null), before = useRef<FighterState[]>([]), a = useRef<FighterState>(null!), b = useRef<FighterState>(null!);
  const bank = useRef(0), respawns = useRef(useGame.getState().respawns), heading = useRef(Math.PI), ko = useRef(0);
  a.current ??= blank(you, ARENAS[arena].spawns[0]); b.current ??= blank(foe, ARENAS[arena].spawns[1]);
  const side = useRef(mine); side.current = mine;

  /** Makes the drawn state match the simulation at once, with no interpolation from wherever things were. */
  const settle = useMemo(() => () => {
    const s = sim.current; if (!s) return;
    before.current = s.fighters.map((f) => copy(f.state)); Object.assign(a.current, copy(s.fighters[side.current].state)); Object.assign(b.current, copy(s.fighters[1 - side.current].state));
    bank.current = ko.current = 0; heading.current = s.fighters[side.current].state.yaw; live.knockout = null; fx.clear(); input.clear();
  }, []);

  useEffect(() => {
    const duel = online ? net.prediction?.duel : null;
    const s = duel?.sim ?? new ArenaSimulation(ARENAS[arena]); sim.current = s;
    if (!duel) { s.addFighter(you); s.addFighter(foe); }
    const me = s.fighters[mine], them = s.fighters[theirs], real = !duel && encounter.mode !== 'training', { carry } = useGame.getState();
    if (encounter.mode === 'survival' && carry) { me.state.combat.health = Math.min(you.combat.health, carry.health); me.state.combat.energy = carry.energy; }
    bout.current = { sim: s, dummy: new TrainingDummy(), online: !!duel, told: false, director: duel ? net.prediction!.duel.director : real ? new MatchDirector(s, encounter.rules) : null, ai: real ? new EnemyAI(them, me, s.combat, encounter.difficulty, encounter.seed) : null };
    fx.begin(s.fighters.map((f) => f.definition)); fx.realtime = !!duel; settle();
    // Rings and dust sit on whatever surface is below, including the dais.
    fx.floorOf = (i) => { const p = s.fighters[i].state.position; return p.y + 0.5 - s.physics.raycast({ x: p.x, y: p.y + 0.5, z: p.z }, { x: 0, y: -1, z: 0 }, 12); };
    if (useGame.getState().screen !== 'menu' && useGame.getState().screen !== 'lobby') rig.recentre(me.state);
    return () => { bout.current = null; sim.current = null; live.match = null; fx.floorOf = () => 0; fx.realtime = false; live.notice = ''; if (!duel) s.dispose(); };
  }, [arena, you, foe, encounter, settle, rig, online, mine, theirs, matchNo]);

  useEffect(() => useGame.subscribe((now) => {
    input.enabled = now.screen === 'playing';
    if (!input.enabled) input.clear();
    const s = sim.current;
    if (s && now.respawns !== respawns.current) { respawns.current = now.respawns; s.reset(); settle(); rig.recentre(s.fighters[0].state); }
  }), [rig, settle]);

  useFrame(({ clock, size }, rawDt) => {
    const now = bout.current; if (!now) return;
    const { sim: s, director, ai, dummy } = now; if (now.online && !net.prediction) return;
    const { screen, settings, training } = useGame.getState(), dt = Math.min(rawDt, 0.1), me = s.fighters[mine], them = s.fighters[theirs];
    surfaceTime.value = clock.elapsedTime; input.poll();
    if (screen === 'paused' && !now.online) { input.takeLook(); return; }
    fx.calm = settings.steadyCamera; fx.tick(dt);
    // Nobody swings at an opponent whose model is still downloading.
    live.loading = screen === 'playing' && !now.online && (!fx.rigs[0] || !fx.rigs[1] || live.arena !== arena);
    if (now.online && !now.told && fx.rigs[0] && fx.rigs[1] && live.arena === arena) { now.told = true; net.loaded(); }
    const playing = screen === 'playing' && !live.loading, active = playing && (!director || director.live);

    // W always means "towards the opponent", so controls never flip when the camera swings round.
    const p = me.state.position, q = them.state.position, gap = Math.hypot(q.x - p.x, q.z - p.z);
    if (gap > 0.5) heading.current = lerpAngle(heading.current, Math.atan2(q.x - p.x, q.z - p.z), damp(12, dt));
    const ax = active ? input.axes() : { x: 0, y: 0 }, sin = Math.sin(heading.current), cos = Math.cos(heading.current), on = (k: Parameters<typeof input.isDown>[0]) => active && input.isDown(k);
    const intent = active ? { moveX: sin * ax.y - cos * ax.x, moveZ: cos * ax.y + sin * ax.x, run: on('run'), jump: on('jump'), punch: on('punch'), kick: on('kick'), block: on('block'), special: on('special'), ultimate: on('ultimate'), low: on('low'), grab: on('grab') } : IDLE_INPUT;
    s.setInput(0, intent); dummy.mode = training.mode;

    fx.pan = (i) => { const at = s.fighters[i].state.position; return Math.max(-0.8, Math.min(0.8, probe.set(at.x, at.y + 1, at.z).project(camera).x * 0.7)); };
    const show = (events: readonly CombatEvent[]) => { for (const e of events) { fx.handle(e); if (e.type === 'ko') { live.knockout = e.fighter === mine ? 0 : 1; if (!director) ko.current = KO_HOLD; } } };
    /** Effects tied to a tick of a move and not to anyone being hit. */
    const flourish = () => s.fighters.forEach((f, i) => {
      const c = f.state.combat, m = f.move, was = before.current[i], at = f.state.position;
      if (m?.id === 'ultimate' && !c.frozen) m.hits.forEach((h, n) => { if (f.moveTicks === h.from + 1 && (h.shape.kind === 'around' || n === m.hits.length - 1)) fx.ultimateLands(i, new Vector3(at.x, at.y, at.z), h.shape.kind === 'around' ? h.shape.radius : 3); });
      if (was.grounded && !f.state.grounded && f.state.move === 'jump' && c.action === 'free') audio.play('jump', { gain: 0.8 });
      if (!was.grounded && f.state.grounded && c.action === 'free' && f.state.impactSpeed > 3) audio.play('land', { gain: 0.8 });
      if (c.action === 'roll' && was.combat.action !== 'roll') audio.play('roll');
      if (!!c.energy && c.energy >= MAX_ENERGY && was.combat.energy < MAX_ENERGY && i === mine && !training.endlessEnergy) audio.play('ready');
      if (!was.grounded && f.state.grounded && c.action === 'free' && f.state.impactSpeed > 5) fx.kick = Math.max(fx.kick, clamp((f.state.impactSpeed - 4) / 9, 0, 1) * (f.definition.body.radius > 0.4 ? 1.2 : 0.5));
    });
    let stepped = false;
    if (now.online) {
      const p = net.prediction!, { lobby, link } = useNet.getState(), fighting = lobby?.phase === 'fight', held = link !== 'online' || lobby?.seats.some((x) => x && !x.online);
      show(net.events());
      // The fight is paused on the server while anyone is missing, so it pauses here as well.
      bank.current = fighting && !held ? bank.current + dt * p.rate : 0;
      while (bank.current >= TICK) { bank.current -= TICK; stepped = true; s.fighters.forEach((f, i) => { before.current[i] = copy(f.state); }); show(net.advance(intent)); flourish(); }
      net.flush();
      for (const e of p.error) { const k = Math.exp(-14 * dt); e.x *= k; e.y *= k; e.z *= k; }
      live.notice = link !== 'online' ? 'Connection lost. Reconnecting' : held ? 'Your opponent lost connection. Waiting for them' : lobby?.phase === 'loading' ? 'Waiting for your opponent to load' : p.stalled ? 'Waiting for the server' : '';
    } else bank.current += dt * fx.timeScale;
    while (!now.online && bank.current >= TICK) {
      bank.current -= TICK; stepped = true;
      const go = playing && (!director || director.live);
      if (!go) s.setInput(0, IDLE_INPUT);
      if (go && !director && training.endlessEnergy) { me.state.combat.energy = MAX_ENERGY; me.state.combat.specialCooldown = 0; }
      s.setInput(1, go ? (ai ? ai.think() : dummy.think(them, me)) : IDLE_INPUT);
      s.fighters.forEach((f, i) => { before.current[i] = copy(f.state); });
      s.step();
      show(s.events); flourish();
      if (director && playing && director.step(s.events)) { settle(); rig.recentre(me.state); break; }
    }
    if (stepped) input.consumed();
    { const low = s.fighters.some((f) => f.state.combat.health < f.state.combat.maxHealth * 0.3); audio.heat = !playing ? 0 : low || s.fighters.some((f) => f.state.combat.enraged) ? 2 : 1; }
    if (fx.kick) { rig.kick(fx.kick); fx.kick = 0; }

    if (director) {
      const w = director.wins, flip = (n: number | null) => (n === null ? null : n === mine ? 0 : 1);
      live.match = { phase: director.phase, time: director.time, round: director.round, wins: [w[mine], w[theirs]], timeLeft: director.timeLeft, roundWinner: flip(director.roundWinner), byClock: director.byClock, clock: director.rules.clock !== null, needed: director.rules.roundsToWin };
      const over = director.phase === 'matchOver' || director.phase === 'roundOver';
      if (over && director.time > 1.2 && director.roundWinner !== null) fx.celebrate(director.roundWinner);
      if (playing && !now.online && director.finished) {
        const { health, energy } = me.state.combat, won = director.winner === 0;
        if (encounter.mode === 'survival' && won) useGame.getState().nextWave({ health: health + you.combat.health * SURVIVAL_HEAL, energy });
        else useGame.getState().finish({ won, seconds: director.elapsed, stats: { ...director.stats[0] } });
      }
    } else live.match = null;
    if (screen === 'result' && director?.winner != null) fx.celebrate(director.winner);

    const k = bank.current / TICK;
    [a.current, b.current].forEach((v, n) => {
      const i = n ? theirs : mine, from = before.current[i], to = s.fighters[i].state, off = now.online ? net.prediction!.error[i] : null;
      v.position.x = lerp(from.position.x, to.position.x, k); v.position.y = lerp(from.position.y, to.position.y, k); v.position.z = lerp(from.position.z, to.position.z, k);
      if (off) { v.position.x += off.x; v.position.y += off.y; v.position.z += off.z; }
      v.yaw = lerpAngle(from.yaw, to.yaw, k); Object.assign(v.velocity, to.velocity); Object.assign(v.combat, to.combat);
      v.grounded = to.grounded; v.move = to.move; v.moveTime = to.moveTime; v.impactSpeed = to.impactSpeed;
    });
    live.you = a.current.combat; live.foe = b.current.combat;

    rig.update({
      mode: screen === 'menu' || screen === 'lobby' ? 'menu' : 'follow', dt, time: clock.elapsedTime, target: a.current, height: you.body.height, runSpeed: you.movement.runSpeed,
      look: input.takeLook(), turn: +on('turnLeft') - +on('turnRight'), sensitivity: settings.sensitivity, steady: settings.steadyCamera, aspect: size.width / size.height,
      raycast: (o, d, max) => s.physics.raycast(o, d, max), foe: b.current, foeHeight: foe.body.height, drama: fx.drama, subject: fx.subject === mine ? a.current : b.current, subjectHeight: (fx.subject === mine ? you : foe).body.height,
    });
    if (ko.current > 0 && (ko.current -= dt) <= 0) { s.reset(); settle(); }
  });
  return <>
    <Suspense fallback={null}><FighterModel key={fighter} def={you} state={a} index={mine} you /></Suspense>
    <Suspense fallback={null}><FighterModel key={`foe-${foe.id}`} def={foe} state={b} index={theirs} you={false} /></Suspense>
    <Effects sim={sim} />
  </>;
}
