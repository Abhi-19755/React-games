import { useEffect, useRef, useState } from 'react';
import { CODE_LENGTH, cleanCode, FIGHTER_ORDER, FIGHTERS, type FighterId } from '@voltgrave/shared';
import { useGame } from '../game/GameStateManager';
import { findServer, forgetServer, MatchmakingManager } from '../net/MatchmakingManager';
import { net, useNet } from '../net/MultiplayerManager';
import { live } from '../game/live';
import { audio } from '../audio/AudioManager';

/** Follows the server: whatever phase the room is in decides which screen is up. */
export function useOnlineFlow(ready: boolean) {
  const { lobby, seat, link, match } = useNet(), shown = useRef(0);
  useEffect(() => { if (!ready) return; const t = MatchmakingManager.pending(); if (t) void net.rejoin(t); }, [ready]);
  useEffect(() => {
    const g = useGame.getState();
    if (link === 'offline') { if (g.mode === 'online' && g.screen !== 'menu') g.quit(); return; }
    if (!lobby) return;
    if (lobby.phase === 'waiting' || lobby.phase === 'select') g.openLobby();
    else if (lobby.phase === 'loading' || lobby.phase === 'fight') {
      if (match !== shown.current) { shown.current = match; const me = lobby.seats[seat], foe = lobby.seats[1 - seat]; if (me && foe) { if (me.fighter !== g.fighter) useGame.setState({ fighter: me.fighter }); g.onlineFight(foe.fighter, lobby.arena); } }
    } else if (g.screen !== 'result' && (g.screen === 'playing' || g.screen === 'paused')) {
      const d = net.prediction?.duel.director; g.onlineResult({ won: lobby.winner === seat, seconds: d?.elapsed ?? 0, stats: d ? { ...d.stats[seat] } : { damage: 0, bestCombo: 0, parries: 0, evades: 0 }, forfeit: lobby.forfeit }); live.notice = '';
    }
  }, [lobby, seat, link, match]);
}

export function OnlineEntry() {
  const { fighter, playerName, setPlayerName } = useGame(), { link, error } = useNet(), [server, setServer] = useState<'looking' | 'found' | 'none'>('looking'), [code, setCode] = useState(''), busy = link === 'connecting';
  const look = () => { setServer('looking'); void findServer().then((u) => setServer(u ? 'found' : 'none')); };
  useEffect(look, []);
  if (server === 'looking') return <p role="status">Looking for the game server. A sleeping server can take up to a minute to wake.</p>;
  if (server === 'none') return <div className="online"><p><b>No game server here.</b> Online play needs the Voltgrave server running. The README in the project shows how to start it.</p><button className="plain" onClick={() => { forgetServer(); look(); }}>Try again</button></div>;
  return <div className="online">
    <label className="field">Your name<input value={playerName} maxLength={16} placeholder="Challenger" autoComplete="off" onChange={(e) => setPlayerName(e.target.value)} /></label>
    <div className="ways"><button className="go" disabled={busy} onClick={() => void net.quick(playerName, fighter)}>Quick match</button><button className="plain" disabled={busy} onClick={() => void net.create(playerName, fighter)}>Create private room</button></div>
    <form className="ways" onSubmit={(e) => { e.preventDefault(); void net.join(code, playerName, fighter); }}><label className="field">Friend’s room code<input className="code-input" value={code} autoComplete="off" spellCheck={false} onChange={(e) => setCode(cleanCode(e.target.value))} /></label><button className="plain" style={{ alignSelf: 'end' }} disabled={busy || code.length !== CODE_LENGTH}>Join room</button></form>
    {busy && <p role="status">Connecting. <button className="link" onClick={() => net.leave()}>Cancel</button></p>}{error && <p className="problem" role="alert">{error}</p>}
  </div>;
}

export function LobbyScreen() {
  const { lobby, seat, link } = useNet(), { progress, selectFighter, quit } = useGame(), [copied, setCopied] = useState('');
  if (!lobby) return null;
  const me = lobby.seats[seat], foe = lobby.seats[1 - seat], roster: FighterId[] = progress.unlocked ? [...FIGHTER_ORDER, 'voltgrave'] : FIGHTER_ORDER;
  const copy = () => navigator.clipboard.writeText(lobby.code!).then(() => setCopied('Copied'), () => setCopied('Select the code to copy it'));
  return <main className="menu">
    <h1>{foe ? 'Get ready' : 'Waiting'}</h1>
    {lobby.code && <section><p>Give this code to your friend.</p><div className="room-code"><strong>{lobby.code}</strong><button className="plain" onClick={copy}>{copied || 'Copy'}</button></div></section>}
    {!lobby.code && !foe && <p role="status">Looking for someone to fight. Keep this page open.</p>}
    <div className="pick" role="radiogroup" aria-label="Choose your fighter">{roster.map((id) => <label key={id} style={{ '--own': FIGHTERS[id].accent } as React.CSSProperties}><input type="radio" name="online-fighter" disabled={me?.ready} checked={me?.fighter === id} onChange={() => { selectFighter(id); net.setFighter(id); }} /><span>{FIGHTERS[id].name}</span></label>)}</div>
    <section className="seats" aria-live="polite">{[me, foe].map((s, i) => <div key={i} data-ready={!!s?.ready} style={{ '--own': s ? FIGHTERS[s.fighter].accent : undefined } as React.CSSProperties}>{s ? <><strong>{s.name}</strong><span>{i ? '' : 'You, '}{FIGHTERS[s.fighter].name}</span><em>{!s.online ? 'Reconnecting' : s.ready ? 'Ready' : 'Choosing'}</em></> : <span>Nobody here yet</span>}</div>)}</section>
    <nav><button className="go" disabled={!foe || link !== 'online'} onClick={() => net.setReady(!me?.ready)}>{me?.ready ? 'Not ready' : 'Ready'}</button><button className="plain" onClick={() => { net.leave(); quit(); }}>Leave</button></nav>
    <p className="note">Best of three rounds, 90 seconds each. The server picks the arena once you are both ready.</p>
  </main>;
}

export function OnlineResult() {
  const { result, encounter, quit } = useGame(), { lobby, seat } = useNet(), [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 500); return () => clearTimeout(t); }, []);
  useEffect(() => { audio.play(result?.won ? 'win' : 'lose'); }, [result]);
  if (!result) return null;
  const foe = lobby?.seats[1 - seat], mine = lobby?.seats[seat], gone = !foe || lobby?.forfeit, { won, stats, forfeit } = result;
  const rows: [string, string][] = [['Damage dealt', String(Math.round(stats.damage))], ['Longest combo', `${stats.bestCombo} hits`], ['Parries', String(stats.parries)], ['Dodged hits', String(stats.evades)]];
  return <section className="result" data-won={won} aria-labelledby="outcome">
    <h2 id="outcome">{won ? 'Victory' : 'Defeat'}</h2>
    <p className="against">{forfeit ? (won ? 'Your opponent left the match.' : 'You left the match.') : won ? `You beat ${foe?.name ?? encounter.foe.name}.` : `${foe?.name ?? encounter.foe.name} takes it.`}</p>
    <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <p className="note" role="status">{gone ? 'Your opponent has gone, so there is no rematch.' : foe?.rematch && !mine?.rematch ? `${foe.name} wants a rematch.` : mine?.rematch ? `Waiting for ${foe?.name}.` : ''}</p>
    <nav>{!gone && <button className="go" disabled={!ready || mine?.rematch} onClick={() => net.rematch()}>Rematch</button>}<button className={gone ? 'go' : 'plain'} disabled={!ready} onClick={() => { net.leave(); quit(); }}>Leave</button></nav>
  </section>;
}
