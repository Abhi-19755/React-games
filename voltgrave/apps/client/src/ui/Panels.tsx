import { useEffect, useRef, type ReactNode } from 'react';
import { FIGHTER_ORDER, FIGHTERS, type DummyMode, type FighterId } from '@voltgrave/shared';
import { useGame, type Quality } from '../game/GameStateManager';

export type PanelName = 'controls' | 'settings' | 'training';

const CONTROLS: [string[], string][] = [
  [['W', 'A', 'S', 'D'], 'Move. W is always towards your opponent'], [['Shift'], 'Hold to sprint'],
  [['J'], 'Punch'], [['K'], 'Kick'], [['Shift', 'J'], 'Heavy punch'], [['Shift', 'K'], 'Heavy kick'],
  [['L'], 'Block. Tap it just before a hit to parry'], [['Space'], 'With a direction: dodge. Standing or sprinting: jump'],
  [['C'], 'Low kick that trips'], [['C'], 'With a direction: roll, then C or K to rise kicking'], [['Shift', 'C'], 'Sliding kick'], [['Space', 'C'], 'In the air: dive kick'], [['F'], 'Throw. Goes through a block'],
  [['U'], 'Special, on a cooldown'], [['I'], 'Ultimate, when the meter is full'], [['Esc'], 'Pause'],
];
const PAD: [string, string][] = [['Left stick', 'Move'], ['X and Y', 'Punch and kick'], ['A', 'Jump or dodge'], ['B', 'Low kick, roll, slide or dive'], ['LB, RB', 'Block, throw'], ['LT', 'Sprint and heavy attacks'], ['RT', 'Special'], ['Click a stick', 'Ultimate'], ['Start', 'Pause']];
function Controls() {
  const moves = FIGHTERS[useGame((s) => s.fighter)].moves;
  const combos: [string, string][] = [['J J J', `${moves.p1.name}, ${moves.p2.name}, ${moves.p3.name}`], ['J J K', `ends in ${moves.k2.name}, a knockdown`], ['J K K', `${moves.p1.name}, ${moves.k1.name}, ${moves.k2.name}`], ['K J', `${moves.k1.name}, ${moves.p3.name}`], ['Any hit, then U or I', 'cancels into your special or ultimate']];
  if (moves.p3.chain?.kick === 'k2') {
  combos.splice(4, 0, [
    'J J J K · K J K · J K J K',
    'Wing Elbow into Comet Tail'
  ]);
}
  return <>
    <dl className="keys">{CONTROLS.map(([keys, what]) => <div key={what}><dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt><dd>{what}</dd></div>)}</dl>
    <h3>Combos</h3><dl className="combos">{combos.map(([k, what]) => <div key={k}><dt>{k}</dt><dd>{what}</dd></div>)}</dl>
    <h3>Gamepad</h3><dl className="combos">{PAD.map(([k, what]) => <div key={k}><dt>{k}</dt><dd>{what}</dd></div>)}</dl>
    <p className="note">Drag or use Q and E to look around, and the wheel to zoom.</p>
  </>;
}

const HABITS: [DummyMode, string, string][] = [['stand', 'Stand', 'Takes everything. Good for learning combos.'], ['guard', 'Guard', 'Always blocks. Break its guard, or get behind it.'], ['attack', 'Attack', 'Repeats a fixed pattern. Good for blocks, parries and dodges.']];
function TrainingForm() {
  const { training, train, progress } = useGame(), partners: FighterId[] = progress.unlocked ? [...FIGHTER_ORDER, 'voltgrave'] : FIGHTER_ORDER;
  return <div className="form">
    <fieldset><legend>Sparring partner</legend><div className="segments" style={{ gridTemplateColumns: `repeat(${partners.length}, 1fr)` }}>{partners.map((id) => (
      <label key={id}><input type="radio" name="opponent" checked={training.opponent === id} onChange={() => train({ opponent: id })} /><span>{FIGHTERS[id].name}</span></label>))}</div></fieldset>
    <fieldset><legend>What it does</legend><div className="segments">{HABITS.map(([id, label]) => (
      <label key={id}><input type="radio" name="habit" checked={training.mode === id} onChange={() => train({ mode: id })} /><span>{label}</span></label>))}</div>
      <p className="note">{HABITS.find(([id]) => id === training.mode)![2]}</p></fieldset>
    <label className="row check"><input type="checkbox" checked={training.endlessEnergy} onChange={(e) => train({ endlessEnergy: e.target.checked })} /><span>Endless energy<small>Special and ultimate are always ready</small></span></label>
  </div>;
}

const QUALITY: [Quality, string, string][] = [
  ['low', 'Low', 'No reflections, shadows or bloom'], ['medium', 'Medium', 'Reflections, shadows and bloom'], ['high', 'High', 'Sharper everything, heavier rain'],
];
function SettingsForm() {
  const { settings, configure } = useGame();
  return <div className="form">
    <fieldset><legend>Graphics</legend><div className="segments">{QUALITY.map(([id, label]) => (
      <label key={id}><input type="radio" name="quality" checked={settings.quality === id} onChange={() => configure({ quality: id })} /><span>{label}</span></label>))}</div>
      <p className="note">{QUALITY.find(([id]) => id === settings.quality)![2]}</p></fieldset>
    {([['music', 'Music'], ['effects', 'Sound effects']] as const).map(([k, label]) => <div key={k}><label className="row" htmlFor={k}>{label} <output>{Math.round(settings[k] * 100)}%</output></label><input id={k} type="range" min={0} max={1} step={0.05} value={settings[k]} onChange={(e) => configure({ [k]: Number(e.target.value) })} /></div>)}
    <label className="row" htmlFor="sensitivity">Camera speed <output>{settings.sensitivity.toFixed(1)}×</output></label>
    <input id="sensitivity" type="range" min={0.3} max={2.5} step={0.1} value={settings.sensitivity} onChange={(e) => configure({ sensitivity: Number(e.target.value) })} />
    <label className="row check"><input type="checkbox" checked={settings.steadyCamera} onChange={(e) => configure({ steadyCamera: e.target.checked })} /><span>Steady camera<small>No sway, shake, zoom or lightning flashes</small></span></label>
  </div>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); d.querySelector<HTMLElement>('.go, input:checked, button')?.focus(); return () => d.close(); }, []);
  return <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
    <div className="panel"><h2>{title}</h2>{children}</div>
  </dialog>;
}
const TITLES: Record<PanelName, string> = { controls: 'Controls', settings: 'Settings', training: 'Training options' };
export function Panel({ name, onClose }: { name: PanelName; onClose(): void }) {
  return <Dialog title={TITLES[name]} onClose={onClose}>
    {name === 'controls' ? <Controls /> : name === 'training' ? <TrainingForm /> : <SettingsForm />}<button className="plain" data-back onClick={onClose}>Done</button>
  </Dialog>;
}
