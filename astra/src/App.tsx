import { Canvas } from '@react-three/fiber';
import { Component, type ReactNode, useEffect, useMemo, useState } from 'react';
import { PCFShadowMap } from 'three';
import { audio } from './audio/AudioManager';
import { assets } from './core/AssetManager';
import { GameEngine } from './core/GameEngine';
import { GameStage } from './core/GameStage';
import { MenuStage } from './core/MenuStage';
import { input, live } from './core/session';
import { STORY } from './data/levels';
import type { RealmId } from './data/types';
import { initPhysics } from './physics/PhysicsWorld';
import { buildRealm, type RealmLand, REALMS } from './realms';
import { useGame } from './store/gameStore';
import { usePlayer } from './store/playerStore';
import { useSettings } from './store/settingsStore';
import { Armory } from './ui/Armory';
import { CharacterSelection } from './ui/CharacterSelection';
import { CombatHUD } from './ui/CombatHUD';
import { Intro, MainMenu } from './ui/MainMenu';
import { PauseMenu } from './ui/PauseMenu';
import { RealmSelection } from './ui/RealmSelection';
import { Settings } from './ui/Settings';
import { Button, Panel } from './ui/shared';
import { WeaponSelection } from './ui/WeaponSelection';

let last: RealmLand | null = null;
const landOf = (id: RealmId) => (last?.realm.id === id ? last : (last = buildRealm(id)));
class Boundary extends Component<{ children: ReactNode }, { error: string | null }> { state = { error: null as string | null }; static getDerivedStateFromError(e: unknown) { return { error: e instanceof Error ? e.message : String(e) }; } render() { return this.state.error ? <Failure message={this.state.error} /> : this.props.children; } }
function Failure({ message }: { message: string }) { return <div className="veil"><Panel className="result"><i className="bar" /><h1>The way is blocked</h1><p>{message}</p><p className="hint">Check your connection and reload. Your progress is saved. The game needs WebGL 2, so if this keeps happening, turn on hardware acceleration in your browser.</p><footer><Button kind="gold" onClick={() => location.reload()}>Reload</Button></footer></Panel></div>; }
/** Waits two frames, so the loading screen is on the page before heavy work begins. */
const breathe = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

export function App() {
  const { screen, launch, paused, run, error, loading, progress, ready, fail, pause } = useGame(), chapter = usePlayer((s) => s.chapter), [booted, setBooted] = useState(false), [stage, setStage] = useState<{ land: RealmLand; run: number } | null>(null), levels = useSettings((s) => `${s.master},${s.music},${s.effects}`), bindings = useSettings((s) => s.bindings), home = STORY[Math.min(chapter, STORY.length - 1)].realm, inGame = screen === 'game' && launch && stage?.run === run;
  useEffect(() => { const [master, music, effects] = levels.split(',').map(Number); audio.setLevels({ master, music, effects }); }, [levels]); useEffect(() => { input.bindings = bindings; }, [bindings]);
  useEffect(() => { const wake = () => audio.start(); addEventListener('pointerdown', wake); addEventListener('keydown', wake); return () => { removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); }; }, []);
  // First load: physics, fonts, the four heroes and all weapon animation, which every menu needs.
  useEffect(() => { let live = true; void (async () => { try { progress(0, 1, 'Lighting the lamps'); await initPhysics(); await Promise.allSettled([document.fonts.load('40px "Tiro Devanagari Sanskrit"', 'अग्नि'), document.fonts.load('40px "Tiro Devanagari Sanskrit"', 'Astra')]); await assets.preload(['swordsman', 'gadhaWarrior', 'archer', 'spearman', 'guardian'], ['sword', 'gadha', 'bow', 'spear'], (r) => { if (live) progress(r.done, r.total, 'Lighting the lamps'); }); await breathe(); if (live) setBooted(true); } catch (e) { if (live) fail(e instanceof Error ? e.message : 'Something could not be loaded.'); } })(); return () => { live = false; }; }, [progress, fail]);
  useEffect(() => { if (screen !== 'loading' || !launch) return; let on = true; void (async () => { try { setStage(null); await breathe(); const cast = GameEngine.cast(launch.mode, usePlayer.getState().warrior, launch.chapter, launch.boss); await assets.preload(cast.models, cast.weapons, (r) => { if (on) progress(r.done, r.total + 1, REALMS[launch.realm].name); }); await breathe(); const land = landOf(launch.realm); if (!on) return; setStage({ land, run }); ready(); input.capture(); } catch (e) { if (on) fail(e instanceof Error ? e.message : 'The realm could not be loaded.'); } })(); return () => { on = false; }; }, [screen, launch, run, progress, ready, fail]);
  // Escape releases the mouse before the page hears about it, so losing the pointer is what pauses the game.
  useEffect(() => { const h = () => { const g = live.session?.game; if (!document.pointerLockElement && useGame.getState().screen === 'game' && g && g.phase !== 'won' && g.phase !== 'lost' && !useGame.getState().paused) pause(true); }, hide = () => { if (document.hidden && live.session) pause(true); }, ask = (e: BeforeUnloadEvent) => { if (live.session && !useGame.getState().paused) e.preventDefault(); }; document.addEventListener('pointerlockchange', h); document.addEventListener('visibilitychange', hide); addEventListener('beforeunload', ask); return () => { document.removeEventListener('pointerlockchange', h); document.removeEventListener('visibilitychange', hide); removeEventListener('beforeunload', ask); }; }, [pause]);
  const menuLand = useMemo(() => (booted && screen !== 'game' && screen !== 'loading' ? landOf(home) : null), [booted, screen, home]);
  if (error) return <Failure message={error} />;
  return <Boundary>
    <Canvas className="world" shadows={{ type: PCFShadowMap }} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }} camera={{ fov: 50, near: 0.12, far: 1700 }} onCreated={({ gl }) => input.attach(gl.domElement)}>
      {menuLand && <MenuStage key={menuLand.realm.id} land={menuLand} />}{inGame && <GameStage key={run} land={stage.land} launch={launch} />}
    </Canvas>
    {(!booted || screen === 'loading') && <div className="loading" role="status"><h1><span lang="sa">{launch ? REALMS[launch.realm].native : 'अस्त्र'}</span>{launch && screen === 'loading' ? REALMS[launch.realm].name : 'Astra'}</h1><i className="track"><i style={{ transform: `scaleX(${loading.done / Math.max(1, loading.total)})` }} /></i><p>{launch && screen === 'loading' ? REALMS[launch.realm].subtitle : loading.label}</p></div>}
    {booted && (screen === 'intro' ? <Intro /> : screen === 'menu' ? <MainMenu /> : screen === 'character' ? <CharacterSelection /> : screen === 'weapon' ? <WeaponSelection /> : screen === 'armory' ? <Armory /> : screen === 'realms' ? <RealmSelection /> : screen === 'settings' ? <Settings /> : null)}
    {inGame && <CombatHUD key={run} />}{inGame && paused && <PauseMenu />}
  </Boundary>;
}
