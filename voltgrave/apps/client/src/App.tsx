import { useProgress } from '@react-three/drei';
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { FIGHTERS, initPhysics } from '@voltgrave/shared';
import { audio } from './audio/AudioManager';
import { useGame } from './game/GameStateManager';
import { input } from './game/InputController';
import { useGamepadMenu } from './ui/useGamepadMenu';
import { Stage } from './game/Stage';
import { Hud, PauseMenu } from './ui/Hud';
import { LobbyScreen, useOnlineFlow } from './ui/Online';
import { ResultScreen, StoryScene } from './ui/Scenes';
import { MainMenu } from './ui/MainMenu';

class Guard extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() { return this.state.error ? <Failure message={this.state.error.message} /> : this.props.children; }
}
const Failure = ({ message }: { message: string }) => (
  <div className="cover"><h1>Voltgrave</h1><p>The game could not start. {message}</p><button className="go" onClick={() => location.reload()}>Try again</button></div>);

function Loading({ stage, done }: { stage: string; done: boolean }) {
  const { progress } = useProgress(), pct = done ? 100 : stage === 'physics' ? 8 : Math.round(12 + progress * 0.8);
  return <div className="cover" data-done={done} role="status"><h1>Voltgrave</h1>
    <div className="bar"><i style={{ width: `${pct}%` }} /></div><p>{stage === 'physics' ? 'Starting the physics engine' : 'Building the rooftop'}</p></div>;
}

export function App() {
  const { screen, fighter, pause } = useGame(), [booted, setBooted] = useState(false), [ready, setReady] = useState(false), [gone, setGone] = useState(false), [error, setError] = useState('');
  useOnlineFlow(ready); useGamepadMenu(screen);
  const { music, effects } = useGame((s) => s.settings), arena = useGame((s) => s.arena), boss = useGame((s) => !!s.encounter.foe.boss);
  useEffect(() => audio.setLevels(music, effects), [music, effects]);
  useEffect(() => audio.scene(screen === 'menu' || screen === 'lobby' ? 'menu' : boss ? 'boss' : arena, arena), [screen, boss, arena]);
  useEffect(() => { input.onStart = () => { const g = useGame.getState(); if (g.screen === 'playing') g.pause(); else if (g.screen === 'paused') g.resume(); }; }, []);
  useEffect(() => {
    if (!document.createElement('canvas').getContext('webgl2')) { setError('Your browser has WebGL 2 turned off or does not support it.'); return; }
    // Signs are painted to canvas, so their typeface has to be ready first. A font failure is not fatal.
    const fonts = Promise.all([document.fonts.load('800 40px "Big Shoulders Display"'), document.fonts.load('500 20px Barlow')]).catch(() => undefined);
    Promise.all([initPhysics(), fonts]).then(() => setBooted(true), (e: Error) => setError(e.message));
  }, []);
  useEffect(() => { if (ready) { const t = setTimeout(() => setGone(true), 700); return () => clearTimeout(t); } }, [ready]);
  useEffect(() => { document.documentElement.style.setProperty('--accent', FIGHTERS[fighter].accent); }, [fighter]);
  useEffect(() => {
    // Otherwise the Start button keeps focus and Space would press it again.
    if (screen === 'playing') (document.activeElement as HTMLElement | null)?.blur();
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape' && screen === 'playing') { e.preventDefault(); pause(); } };
    // A live opponent cannot be paused, so losing focus only lets go of the keys.
    const away = () => { if (useGame.getState().mode !== 'online') pause(); };
    addEventListener('keydown', key); addEventListener('blur', away);
    return () => { removeEventListener('keydown', key); removeEventListener('blur', away); };
  }, [screen, pause]);
  const onReady = useCallback(() => setReady(true), []);
  if (error) return <Failure message={error} />;
  return <Guard>
    {booted && <Stage onReady={onReady} />}
    {ready && screen === 'menu' && <MainMenu />}
    {ready && screen === 'lobby' && <LobbyScreen />}
    {ready && screen === 'story' && <StoryScene />}
    {ready && (screen === 'playing' || screen === 'paused') && <Hud />}
    {ready && screen === 'result' && <ResultScreen />}
    {screen === 'paused' && <PauseMenu />}
    {!gone && <Loading stage={booted ? 'scene' : 'physics'} done={ready} />}
  </Guard>;
}
