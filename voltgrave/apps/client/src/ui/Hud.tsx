import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FIGHTERS, MAX_ENERGY, MAX_GUARD, type CombatState, type FighterDefinition, type FighterId } from '@voltgrave/shared';
import { useGame } from '../game/GameStateManager';
import { audio } from '../audio/AudioManager';
import { TouchControls } from './TouchControls';
import { input, type Action } from '../game/InputController';
import { live } from '../game/live';
import { net, useNet } from '../net/MultiplayerManager';
import { Dialog, Panel, type PanelName } from './Panels';

/** Runs `draw` every frame while mounted. */
function useLive(draw: () => void) {
  const latest = useRef(draw); latest.current = draw;
  useEffect(() => { let id = 0; const loop = () => { latest.current(); id = requestAnimationFrame(loop); }; loop(); return () => cancelAnimationFrame(id); }, []);
}

function Vitals({ def, who, label }: { def: FighterDefinition; who: 'you' | 'foe'; label: string }) {
  const root = useRef<HTMLDivElement>(null), lag = useRef(1), hold = useRef(0), last = useRef(performance.now());
  useLive(() => {
    const c = live[who], el = root.current, now = performance.now(), dt = Math.min(0.1, (now - last.current) / 1000); last.current = now; if (!c || !el) return;
    const hp = c.health / c.maxHealth;
    // The pale bar waits for the combo to end, then drains to show what it cost.
    if (c.comboHits > 0) hold.current = 0.35; else hold.current -= dt;
    if (hp > lag.current) lag.current = hp; else if (hold.current <= 0) lag.current += (hp - lag.current) * (1 - Math.exp(-7 * dt));
    el.style.setProperty('--hp', String(hp)); el.style.setProperty('--lag', String(lag.current)); el.style.setProperty('--guard', String(c.guard / MAX_GUARD));
    el.dataset.low = String(hp < 0.25); el.dataset.broken = String(c.action === 'stunned');
    el.querySelector('meter')!.value = Math.ceil(c.health);
  });
  return <div ref={root} className={`vitals ${who}`} style={{ '--own': def.accent } as React.CSSProperties}>
    <p><strong>{def.name}</strong><span>{label}</span></p>
    <div className="health"><i className="lag" /><i className="now" /><meter min={0} max={def.combat.health} aria-label={`${def.name} health`} />{def.boss && <u style={{ [who === 'foe' ? 'right' : 'left']: `${def.boss.at * 100}%` }} />}</div>
    <div className="under"><div className="guard"><i /></div><Pips who={who} /></div>
  </div>;
}

/** One lamp per round needed. */
function Pips({ who }: { who: 'you' | 'foe' }) {
  const root = useRef<HTMLSpanElement>(null), needed = useGame((s) => (s.mode === 'training' ? 0 : s.encounter.rules.roundsToWin));
  useLive(() => { const w = live.match?.wins[who === 'you' ? 0 : 1] ?? 0; root.current?.querySelectorAll<HTMLElement>('i').forEach((e, i) => { e.dataset.on = String(i < w); }); });
  return needed > 1 ? <span ref={root} className="pips" aria-hidden="true">{Array.from({ length: needed }, (_, i) => <i key={i} />)}</span> : null;
}

function Clock() {
  const el = useRef<HTMLElement>(null);
  useLive(() => { const m = live.match; if (!el.current) return; const t = m?.clock ? String(Math.ceil(m.timeLeft)) : ''; if (el.current.textContent !== t) el.current.textContent = t; el.current.dataset.low = String(!!m?.clock && m.timeLeft < 10); });
  return <b ref={el} className="clock" />;
}

function Combo() {
  const root = useRef<HTMLDivElement>(null), best = useRef({ hits: 0, damage: 0, left: 0 }), last = useRef(performance.now());
  useLive(() => {
    const c: CombatState | null = live.foe, b = best.current, el = root.current, now = performance.now(), dt = (now - last.current) / 1000; last.current = now; if (!c || !el) return;
    if (c.comboHits > 1) { if (c.comboHits !== b.hits) el.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 160); b.hits = c.comboHits; b.damage = c.comboDamage; b.left = 1.1; } else b.left -= dt;
    if (b.left <= 0) b.hits = 0;
    el.style.opacity = String(Math.min(1, Math.max(0, b.left * 3))); if (b.left > 0) { el.children[0].textContent = `${b.hits} hits`; el.children[1].textContent = `${Math.round(b.damage)} damage`; }
  });
  return <div ref={root} className="combo" aria-hidden="true"><strong /><span /></div>;
}

const KEYS: [Action, string, string][] = [['punch', 'J', 'Punch'], ['kick', 'K', 'Kick'], ['block', 'L', 'Block'], ['jump', 'Space', 'Dodge'], ['low', 'C', 'Low, roll'], ['grab', 'F', 'Throw']];
const PADS: Partial<Record<Action, string>> = { punch: 'X', kick: 'Y', block: 'LB', jump: 'A', low: 'B', grab: 'RB', special: 'RT', ultimate: 'Stick' };
const ALL: Action[] = ['punch', 'kick', 'block', 'jump', 'special', 'ultimate', 'low', 'grab'], pressed = () => ALL.map((a) => +input.isDown(a)).join('') + input.device;

function Abilities({ id }: { id: FighterId }) {
  const keys = useSyncExternalStore(input.subscribe, pressed), root = useRef<HTMLDivElement>(null), m = FIGHTERS[id].moves, down = (a: Action) => keys[ALL.indexOf(a)] === '1', pad = keys.endsWith('pad');
  useLive(() => {
    const c = live.you, el = root.current; if (!c || !el) return;
    const sp = 1 - c.specialCooldown / FIGHTERS[id].combat.specialCooldown, en = c.energy / MAX_ENERGY, [s, u] = el.querySelectorAll<HTMLElement>('.ability');
    s.style.setProperty('--fill', String(sp)); s.dataset.ready = String(sp >= 1); u.style.setProperty('--fill', String(en)); u.dataset.ready = String(en >= 1);
  });
  return <div ref={root} className="abilities">
    <div className="ability" data-on={down('special')}><kbd>{pad ? 'RT' : 'U'}</kbd><span>{m.special.name}</span><i /></div>
    <div className="ability big" data-on={down('ultimate')}><kbd>{pad ? 'Stick' : 'I'}</kbd><span>{m.ultimate.name}</span><i /></div>
    <div className="pad" aria-hidden="true">{KEYS.map(([a, k, what]) => <span key={a}><kbd data-on={down(a)}>{pad ? PADS[a] : k}</kbd>{what}</span>)}</div>
  </div>;
}

/** Referee calls: round, fight, knockout, time. */
function Banner() {
  const read = (): [string, string] => {
    const m = live.match, { mode, encounter } = useGame.getState(); if (live.notice) return ['', live.notice]; if (live.loading) return ['', 'Your opponent is on the way up'];
    if (!m) return live.knockout === null ? ['', ''] : [live.knockout === 0 ? 'Knocked out' : 'K.O.', 'Back on your marks'];
    if (m.phase === 'intro') return mode === 'survival' ? [encounter.title, encounter.subtitle] : mode !== 'online' && (mode === 'boss' || m.needed === 1) ? [encounter.foe.name, encounter.foe.epithet] : [`Round ${m.round}`, m.round === 1 ? encounter.title : ''];
    if (m.phase === 'fight') return m.time < 0.75 ? ['Fight', ''] : ['', ''];
    return [m.byClock ? 'Time' : m.roundWinner === null ? 'Double K.O.' : 'K.O.', m.roundWinner === null ? 'Nobody takes it' : mode === 'survival' && m.roundWinner === 0 ? 'Wave cleared' : ''];
  };
  const [text, setText] = useState<[string, string]>(['', '']);
  useLive(() => { const t = read(); if (t[0] !== text[0] || t[1] !== text[1]) { if (t[0] !== text[0] && t[0] && live.match) audio.play(t[0] === 'Fight' ? 'bell' : live.match.phase === 'intro' ? 'round' : 'land'); setText(t); } });
  return text[0] || text[1] ? <div className="banner" key={text[0]} data-notice={!text[0]} data-long={text[0].length > 11} role="status">{text[0] && <strong>{text[0]}</strong>}<span>{text[1]}</span></div> : null;
}

const HABIT = { stand: 'Standing still', guard: 'Guarding', attack: 'Attacking' } as const;
const LEVEL = { easy: 'Easy', normal: 'Normal', hard: 'Hard' } as const;
export function Hud() {
  const { fighter, encounter, training, mode, difficulty, wave, pause } = useGame(), { lobby, seat, ping } = useNet(), online = mode === 'online', device = useSyncExternalStore(input.subscribe, () => input.device);
  return <div className="hud">
    <header><Vitals def={FIGHTERS[fighter]} who="you" label={online ? lobby?.seats[seat]?.name ?? 'You' : mode === 'survival' ? `Wave ${wave}` : 'You'} /><div className="centre"><Clock /><button className="plain pause" onClick={pause}>{online ? 'Menu' : 'Pause'}</button>{online && <small className="ping" data-bad={ping > 160}>{Math.round(ping)} ms</small>}</div><Vitals def={encounter.foe} who="foe" label={online ? lobby?.seats[1 - seat]?.name ?? 'Opponent' : mode === 'training' ? HABIT[training.mode] : LEVEL[difficulty]} /></header>
    <Combo />{device === 'touch' ? <TouchControls id={fighter} /> : <Abilities id={fighter} />}<Banner />
  </div>;
}

export function PauseMenu() {
  const { resume, respawn, retry, quit, mode } = useGame(), [panel, setPanel] = useState<PanelName | null>(null);
  if (panel) return <Panel name={panel} onClose={() => setPanel(null)} />;
  if (mode === 'online') return <Dialog title="Match menu" onClose={resume}>
    <p className="note">The fight keeps going while this is open.</p>
    <nav className="stack">
      <button className="go" autoFocus onClick={resume}>Back to the fight</button>
      <button className="plain" onClick={() => setPanel('controls')}>Controls and moves</button>
      <button className="plain" onClick={() => setPanel('settings')}>Settings</button>
      <button className="plain" onClick={() => { net.leave(); quit(); }}>Forfeit and leave</button>
    </nav>
  </Dialog>;
  return <Dialog title="Paused" onClose={resume}>
    <nav className="stack">
      <button className="go" autoFocus onClick={resume}>Resume</button>
      {mode === 'training' && <button className="plain" onClick={() => setPanel('training')}>Training options</button>}
      <button className="plain" onClick={() => setPanel('controls')}>Controls and moves</button>
      <button className="plain" onClick={() => setPanel('settings')}>Settings</button>
      {mode === 'training' ? <button className="plain" onClick={respawn}>Reset positions</button> : <button className="plain" onClick={retry}>{mode === 'survival' ? 'Restart from wave 1' : 'Restart fight'}</button>}
      <button className="plain" onClick={quit}>Quit to menu</button>
    </nav>
  </Dialog>;
}
