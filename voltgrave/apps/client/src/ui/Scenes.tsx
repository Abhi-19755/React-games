import { useEffect, useRef, useState } from 'react';
import { CHAPTERS, ending, FIGHTERS } from '@voltgrave/shared';
import { audio } from '../audio/AudioManager';
import { useGame } from '../game/GameStateManager';
import { OnlineResult } from './Online';

/** The exchange before a story fight. The two fighters stand on the roof behind it. */
export function StoryScene() {
  const { encounter, fighter, startFight, quit } = useGame(), [n, setN] = useState(0), line = encounter.lines[n], last = n === encounter.lines.length - 1, next = useRef<HTMLButtonElement>(null);
  const who = line.who === 'you' ? FIGHTERS[fighter] : line.who === 'foe' ? encounter.foe : null;
  useEffect(() => { next.current?.focus(); const key = (e: KeyboardEvent) => { if (e.code === 'Escape') startFight(); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, [startFight]);
  return <section className="scene" aria-label={encounter.title}>
    <header><strong>{encounter.title}</strong><span>{encounter.subtitle}</span></header>
    <div className="line" key={n} data-side={line.who} style={{ '--own': who?.accent ?? '#f1ece2' } as React.CSSProperties} aria-live="polite">{who && <strong>{who.name}</strong>}<p>{line.text}</p></div>
    <nav><button ref={next} className="go" onClick={() => (last ? startFight() : setN(n + 1))}>{last ? 'Fight' : 'Next'}</button>{!last && <button className="plain" onClick={startFight}>Skip</button>}<button className="plain" onClick={quit}>Menu</button></nav>
  </section>;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function ResultScreen() { return useGame((s) => s.mode) === 'online' ? <OnlineResult /> : <SoloResult />; }
function SoloResult() {
  const { result, mode, fighter, encounter, advance, retry, quit } = useGame(), first = useRef<HTMLButtonElement>(null);
  // Wait a moment, so a mashed attack key cannot skip the screen.
  const [ready, setReady] = useState(false);
  useEffect(() => { audio.play(result?.won || result?.record ? 'win' : 'lose'); }, [result]);
  useEffect(() => { const t = setTimeout(() => setReady(true), 500); return () => clearTimeout(t); }, []);
  useEffect(() => { if (ready) first.current?.focus(); }, [ready]);
  if (!result) return null;
  const { won, stats, seconds, wave } = result, survival = mode === 'survival';
  const rows: [string, string][] = [['Time', clock(seconds)], ['Damage dealt', String(Math.round(stats.damage))], ['Longest combo', `${stats.bestCombo} hits`], ['Parries', String(stats.parries)], ['Dodged hits', String(stats.evades)]];
  return <section className="result" data-won={won} aria-labelledby="outcome">
    <h2 id="outcome">{survival ? `Wave ${wave}` : won ? 'Victory' : 'Defeat'}</h2>
    <p className="against">{survival ? (result.record ? 'A new record for this difficulty.' : `${encounter.foe.name} ended the run.`) : won ? `${encounter.foe.name} is down.` : `${encounter.foe.name} holds the roof.`}</p>
    {result.ending && <p className="ending">{ending(fighter)}</p>}
    {result.unlocked && <p className="unlock">Voltgrave is now playable.</p>}
    <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {survival && <p className="note">Statistics are for the final wave.</p>}
    <nav>
      {won && !result.ending && !survival && <button ref={first} disabled={!ready} className="go" onClick={advance}>{mode === 'story' ? 'Next chapter' : 'Next boss'}</button>}
      {!won && <button ref={first} disabled={!ready} className="go" onClick={retry}>Try again</button>}
      {won && result.ending && <button ref={first} disabled={!ready} className="go" onClick={quit}>Finish</button>}
      {!(won && result.ending) && <button className="plain" disabled={!ready} onClick={quit}>Quit to menu</button>}
    </nav>
    {mode === 'story' && won && !result.ending && <p className="note">Progress is saved in this browser. {CHAPTERS} chapters in all.</p>}
  </section>;
}
