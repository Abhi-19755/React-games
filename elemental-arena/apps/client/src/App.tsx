import { ARENA_IDS, type ArenaId, DIFFICULTIES, WARRIOR_IDS, WARRIORS, type WarriorId } from '@ea/config';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NoToneMapping, PCFShadowMap } from 'three';
import { audio } from './game/audio/engine';
import { assets } from './game/characters/assets';
import { FightScene } from './game/FightScene';
import { InputDevice } from './game/input/input';
import { type Framing, MenuScene } from './game/MenuScene';
import { perf } from './game/perf';
import { PostEffects } from './game/PostEffects';
import { localSession, type MatchRequest } from './game/session';
import { SCENES } from './game/world/arenas';
import { ArenaSelect, MainMenu, Record as RecordScreen, Select, Solo, Title } from './screens/Menus';
import { net, wasFighting } from './net/connection';
import { Online, OnlineOverlay, useOnline } from './screens/Online';
import { Failure, Loading, Pause, Results } from './screens/Overlays';
import { Settings } from './screens/Settings';
import { type Screen, useGame, useRecord } from './stores/game';
import { useSettings } from './stores/settings';
import { Hud } from './ui/Hud';

const FRAME: Partial<Record<Screen, Framing>> = { title: 'title', select: 'select', warriors: 'select', arena: 'arena' };
/** Keeps frames on time by lowering the resolution when they run late, and gives it back when there is room. */
function Pace() {
  const { gl, setDpr } = useThree(), g = useSettings((s) => s.graphics), s = useRef({ t: 0, n: 0, sum: 0, scale: 1, calm: 0 }); useEffect(() => { s.current.scale = 1; setDpr(Math.min(window.devicePixelRatio, 2) * g.scale); perf.scale = g.scale; }, [g.scale, g.adaptive, setDpr]);
  useFrame((_, dt) => { const c = s.current; c.n++; c.sum += dt; if (c.sum < 0.75) return; const fps = c.n / c.sum; perf.fps = fps; perf.ms = 1000 / fps; perf.calls = gl.info.render.calls; perf.triangles = gl.info.render.triangles; perf.geometries = gl.info.memory.geometries; perf.textures = gl.info.memory.textures; c.n = 0; c.sum = 0; if (!g.adaptive || document.hidden) return; const goal = g.fps || 60, was = c.scale; if (fps < goal * 0.82) { c.scale = Math.max(0.55, c.scale * 0.9); c.calm = 0; } else if (fps > goal * 0.96 && ++c.calm > 5) { c.scale = Math.min(1, c.scale * 1.06); c.calm = 0; } if (Math.abs(was - c.scale) > 0.01) { setDpr(Math.min(window.devicePixelRatio, 2) * g.scale * c.scale); perf.scale = g.scale * c.scale; } });
  useFrame(() => { gl.info.reset(); }, -10); useEffect(() => { gl.info.autoReset = false; }, [gl]); return null;
}
/** Draws on demand when a frame limit is set. */
function Limit() { const { invalidate } = useThree(), fps = useSettings((s) => s.graphics.fps); useEffect(() => { if (!fps) return; let raf = 0, last = 0; const step = 1000 / fps, f = (t: number) => { raf = requestAnimationFrame(f); if (t - last < step - 1.5) return; last = Math.max(last + step, t - step); invalidate(); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [fps, invalidate]); return null; }
class Guard extends Component<{ children: ReactNode }, { error: string | null }> { override state = { error: null as string | null }; static getDerivedStateFromError(e: unknown) { return { error: e instanceof Error ? e.message : String(e) }; } override render() { return this.state.error ? <Failure text={`The picture could not be drawn: ${this.state.error}`} /> : this.props.children; } }

/** A number for each session, so a new match gets a new stage. */
const matches = new WeakMap<object, number>(); let matchCount = 0; const matchOf = (s: object) => { let n = matches.get(s); if (!n) matches.set(s, (n = ++matchCount)); return n; };

export function App() {
  const g = useGame(), { screen, session, paused, result } = g, settings = useSettings(), host = useRef<HTMLDivElement>(null), [input, setInput] = useState<InputDevice | null>(null), [failed, setFailed] = useState<string | null>(null), [lost, setLost] = useState(false), [webgl] = useState(() => !!document.createElement('canvas').getContext('webgl2')), last = useRef<MatchRequest | null>(null), online = useOnline();
  const arena: ArenaId = session?.world.arena ?? (screen === 'arena' && g.arena !== 'random' ? g.arena : 'temple'), palette = SCENES[arena].palette;
  const boot = useCallback(() => { setFailed(null); Promise.all([assets.loadAll(), document.fonts.load('40px "Tiro Devanagari Sanskrit"', 'अग्नि'), document.fonts.load('700 40px Cinzel')]).then(() => { assets.arrived(); if (useGame.getState().screen === 'boot') useGame.getState().go(wasFighting() ? 'online' : 'title'); }, () => setFailed('Some of the game files did not arrive. Check the connection and try again.')); }, []); useEffect(boot, [boot]); useEffect(() => { if (wasFighting()) void net.connect(); }, []);
  useEffect(() => { document.documentElement.style.setProperty('--ui', String(settings.uiScale)); document.documentElement.classList.toggle('reduced', settings.reducedMotion); audio.setLevels(settings); }, [settings]);
  useEffect(() => { const start = () => audio.start(); window.addEventListener('pointerdown', start); window.addEventListener('keydown', start); return () => { window.removeEventListener('pointerdown', start); window.removeEventListener('keydown', start); }; }, []);
  useEffect(() => { if (screen !== 'title') return; const k = (e: KeyboardEvent) => { if (['F5', 'F11', 'F12'].includes(e.code)) return; e.preventDefault(); useGame.getState().go('menu'); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [screen]);
  // Controls exist only while a fight does.
  useEffect(() => { if (!session || !host.current) return; const d = new InputDevice(host.current); d.onPause = () => { const s = useGame.getState(); if (s.session && !s.result && !s.paused) { d.letGo(); if (s.session.kind === 'local') s.session.paused = true; s.set({ paused: true }); } }; d.onScore = (on) => window.dispatchEvent(new CustomEvent('ea-score', { detail: on })); d.onChat = () => { if (session.kind === 'online') { d.letGo(); window.dispatchEvent(new Event('ea-chat')); } }; setInput(d); d.capture(); return () => { d.dispose(); setInput(null); }; }, [session]);
  useEffect(() => { const f = () => { if (input && useGame.getState().session && !useGame.getState().paused) input.resume(); }; window.addEventListener('ea-chat-done', f); return () => window.removeEventListener('ea-chat-done', f); }, [input]);

  const begin = useCallback((r: MatchRequest) => { last.current = r; useGame.getState().session?.dispose(); useGame.setState({ session: localSession(r), screen: 'fight', paused: false, result: null }); }, []);
  const start = useCallback((step?: number) => {
    const s = useGame.getState(), any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)], where = s.arena === 'random' ? any(ARENA_IDS) : s.arena, others = WARRIOR_IDS.filter((w) => w !== s.me), foe: WarriorId = s.foe === 'random' ? any(others) : s.foe, name = useRecord.getState().name;
    if (s.mode === 'ladder') { const i = step ?? 0, order = [...others, s.me]; s.set({ ladder: i }); begin({ mode: 'duel', arena: ARENA_IDS[(ARENA_IDS.indexOf(where) + i) % 5], me: s.me, name, foes: [{ warrior: order[i], level: DIFFICULTIES[i] }] }); return; }
    if (s.mode === 'team') { begin({ mode: 'duel', arena: where, me: s.me, name, foes: [...Array.from({ length: s.teamSize - 1 }, () => ({ warrior: any(others), level: s.level, ally: true })), ...Array.from({ length: s.teamSize }, () => ({ warrior: any(WARRIOR_IDS), level: s.level }))] }); return; }
    if (s.mode === 'brawl') { begin({ mode: 'brawl', arena: where, me: s.me, name, foes: Array.from({ length: 7 }, (_, i) => ({ warrior: WARRIOR_IDS[(WARRIOR_IDS.indexOf(s.me) + 1 + i) % 5], level: s.level })) }); return; }
    begin({ mode: s.mode === 'survival' ? 'survival' : s.mode === 'training' ? 'training' : 'duel', arena: where, me: s.me, name, foes: [{ warrior: foe, level: s.mode === 'survival' ? 'beginner' : s.level }], free: s.mode === 'training' }); if (s.mode === 'training') { const w = useGame.getState().session!.world; w.fighters[1].bot = null; }
  }, [begin]);
  const leave = useCallback(() => { const s = useGame.getState(), was = s.session?.kind; s.session?.dispose(); if (was === 'online') online.leave(); useGame.setState({ session: null, result: null, paused: false, screen: was === 'online' ? 'online' : 'menu' }); }, [online]);
  const end = useCallback(() => {
    const s = useGame.getState(), w = s.session?.world; if (!w || !s.session) return; const me = w.fighters.find((f) => f.id === s.session!.me)!, won = w.match.winner === me.team, foe = w.fighters.find((f) => f.team !== me.team)!, wave = w.match.mode === 'survival' ? w.match.wave : 0, xp = Math.round(me.stats.damage / 8 + (won ? 60 : 20) + me.stats.parries * 3 + me.stats.dodges * 2 + wave * 12), solo = s.session.kind === 'local' ? s.mode : null, passed = solo === 'ladder' && won ? s.ladder + 1 : 0; input?.letGo();
    useRecord.getState().add({ me: me.warrior, foe: foe.warrior, won: won || wave > 3, mode: s.session.kind === 'online' ? 'Online' : solo === 'ladder' ? `Trial ${s.ladder + 1}` : { duel: 'Duel', ladder: 'Trial', survival: `Survival, wave ${wave}`, team: 'Team battle', brawl: 'Free for all', training: 'Training' }[solo ?? 'duel'], combo: me.stats.best, wave, xp, online: s.session.kind === 'online', ladder: passed });
    useGame.setState({ paused: false, result: { won, draw: w.match.winner < 0, mode: w.match.mode, solo, online: s.session.kind === 'online', stats: w.fighters.map((f) => ({ ...f.stats })), warriors: w.fighters.map((f) => f.warrior), names: w.fighters.map((f) => (s.session!.kind === 'online' ? f.name : WARRIORS[f.warrior].name)), teams: w.fighters.map((f) => f.team), wins: { ...w.match.wins }, wave: w.match.wave, me: w.fighters.indexOf(me), xp } });
  }, [input]);
  const resume = () => { if (session) session.paused = false; g.set({ paused: false }); input?.resume(); };
  const framing: Framing = FRAME[screen] ?? 'menu', view = useMemo(() => ({ fov: 50, near: 0.08, far: 1700, position: [0, 2, 6] as [number, number, number] }), []);

  if (!webgl) return <Failure text="This browser cannot show 3D graphics (WebGL 2). Update it, or turn hardware acceleration on in its settings." />;
  if (failed) return <Failure text={failed} retry={boot} />; if (screen === 'boot') return <Loading />;
  return (
    <div className="absolute inset-0">
      <div ref={host} className="absolute inset-0" data-testid="stage"><Guard><Canvas shadows={{ type: PCFShadowMap }} frameloop={settings.graphics.fps ? 'demand' : 'always'} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }} camera={view} onCreated={({ gl }) => { gl.toneMapping = NoToneMapping; gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setLost(true); }); }}>
        <Pace /><Limit />{session && input ? <FightScene key={session.kind === 'local' ? 'fight' : `online-${matchOf(session)}`} session={session} input={input} onEnd={end} /> : !session && <MenuScene arena={arena} warrior={g.me} framing={framing} />}<PostEffects palette={palette} g={settings.graphics} />
      </Canvas></Guard></div>
      <div id="numbers" />
      {session && !result && <Hud key={`${session.me}-${session.kind}-${last.current?.mode}-${matchOf(session)}`} me={session.me} world={session.world} online={session.kind === 'online'} />}
      <div className="ui">
        {!session && screen === 'title' && <Title />}{!session && screen === 'menu' && <MainMenu />}{!session && screen === 'solo' && <Solo />}{!session && screen === 'select' && <Select />}{!session && screen === 'warriors' && <Select browse />}{!session && screen === 'arena' && <ArenaSelect onStart={() => start()} />}{!session && screen === 'record' && <RecordScreen />}{!session && screen === 'settings' && <Settings onBack={() => g.go('menu')} />}{!session && screen === 'online' && <Online api={online} />}
        {session?.kind === 'online' && !result && <OnlineOverlay />}
        {session && paused && !result && <Pause world={session.world} training={session.world.match.mode === 'training'} online={session.kind === 'online'} onResume={resume} onQuit={leave} onRestart={session.kind === 'local' ? () => { if (last.current) { begin(last.current); if (g.mode === 'training') useGame.getState().session!.world.fighters[1].bot = null; } } : undefined} />}
        {session && result && (session.kind === 'online' ? <Results onAgain={online.rematchAsked ? undefined : online.rematch} waiting={online.rematchNote} onLeave={leave} /> : <Results onLeave={leave} onAgain={() => (g.mode === 'ladder' ? start(g.ladder) : last.current && begin(last.current))} onNext={g.mode === 'ladder' && result.won && g.ladder < 4 ? () => start(g.ladder + 1) : undefined} />)}
        {g.notice && <div role="status" className="absolute left-1/2 top-[14%] -translate-x-1/2 bg-obsidian/85 px-6 py-3 text-lg">{g.notice}</div>}{lost && <Failure text="The graphics card stopped responding. Reloading usually brings it back; lowering the quality helps if it happens again." />}
      </div>
    </div>
  );
}
