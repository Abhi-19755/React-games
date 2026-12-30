import { useEffect, useState } from 'react';
import { audio } from '../audio/AudioManager';
import { input, live } from '../core/session';
import { useGame } from '../store/gameStore';
import { Button, Heading, Panel } from './shared';
import { SettingsForm } from './Settings';
import { PowerList } from './WeaponSelection';
import { usePlayer } from '../store/playerStore';

export function PauseMenu() {
  const { pause, retry, leave } = useGame(), [tab, set] = useState<'menu' | 'settings' | 'powers'>('menu'), level = usePlayer((p) => p.level), weapon = live.session?.game.player.weapon ?? 'sword', resume = () => { pause(false); input.capture(); };
  useEffect(() => { input.free(); input.enabled = false; audio.suspend(true); const k = (e: KeyboardEvent) => { if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); pause(false); } }, t = window.setTimeout(() => addEventListener('keydown', k), 150); return () => { window.clearTimeout(t); removeEventListener('keydown', k); input.enabled = true; audio.suspend(false); }; }, [pause]);
  return <div className="veil"><Panel className={tab === 'menu' ? 'result' : 'wide'}><Heading title={tab === 'menu' ? 'Paused' : tab === 'settings' ? 'Settings' : 'Your powers'} />{tab === 'menu' ? <div className="stack"><Button kind="gold" onClick={resume}>Resume</Button><Button onClick={() => set('powers')}>Your powers</Button><Button onClick={() => set('settings')}>Settings</Button><Button onClick={retry}>Start again</Button><Button kind="text" onClick={leave}>Leave to main menu</Button></div> : <><div className="scroll">{tab === 'settings' ? <SettingsForm /> : <PowerList weapon={weapon} level={level} />}</div><footer><Button kind="text" onClick={() => set('menu')}>Back</Button></footer></>}</Panel></div>;
}
