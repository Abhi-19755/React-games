import { useState } from 'react';
import { ARENA_ORDER, ARENAS, bossInfo, BOSS_ORDER, CHAPTERS, chapterTitle, DIFFICULTIES, FIGHTER_ORDER, FIGHTERS, type Difficulty, type FighterId } from '@voltgrave/shared';
import { nextChapter, useGame, type MenuMode } from '../game/GameStateManager';
import { OnlineEntry } from './Online';
import { Panel, type PanelName } from './Panels';

const MODES: [MenuMode, string][] = [['story', 'Story'], ['survival', 'Survival'], ['boss', 'Bosses'], ['training', 'Training'], ['online', 'Online']];
const LEVEL: Record<Difficulty, [string, string]> = {
  easy: ['Easy', 'Opponents react slowly, rarely block and hit softer.'],
  normal: ['Normal', 'Opponents defend themselves and punish obvious mistakes.'],
  hard: ['Hard', 'Opponents read you quickly, parry, and finish their combos.'],
};

function Segments<T extends string>({ name, label, options, value, onPick }: { name: string; label: string; options: [T, string][]; value: T; onPick(v: T): void }) {
  return <div className="segments" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length}, auto)` }}>{options.map(([id, text]) => (
    <label key={id}><input type="radio" name={name} checked={value === id} onChange={() => onPick(id)} /><span>{text}</span></label>))}</div>;
}

export function MainMenu() {
  const g = useGame(), { fighter, mode, difficulty, progress, bossPick, training } = g, f = FIGHTERS[fighter], [panel, setPanel] = useState<PanelName | null>(null);
  const roster: FighterId[] = progress.unlocked ? [...FIGHTER_ORDER, 'voltgrave'] : FIGHTER_ORDER;
  const chapter = nextChapter(progress, fighter), finished = progress.story[fighter] === CHAPTERS, best = progress.bestWave[difficulty], boss = bossInfo(bossPick);
  const go = mode === 'story' ? `Start chapter ${chapter + 1}` : mode === 'survival' ? 'Start wave 1' : mode === 'boss' ? 'Fight' : `Enter ${ARENAS[g.arenaPick].name}`;
  return (
    <main className="menu">
      <h1>Voltgrave</h1>
      <div className="pick" role="radiogroup" aria-label="Choose your fighter">
        {roster.map((id) => (
          <label key={id} style={{ '--own': FIGHTERS[id].accent } as React.CSSProperties}>
            <input type="radio" name="fighter" checked={id === fighter} onChange={() => g.selectFighter(id)} /><span>{FIGHTERS[id].name}</span>
          </label>))}
      </div>
      <section className="bio" key={fighter} aria-live="polite">
        <h2>{f.epithet}</h2><p>{f.blurb}</p>
        <p className="figures"><b>{f.combat.health}</b> health <b>{Math.round(f.combat.power * 100)}%</b> power <b>{f.movement.runSpeed.toFixed(1)}</b> m/s</p>
      </section>
      <section className="mode">
        <Segments name="mode" label="Game mode" options={MODES} value={mode} onPick={g.selectMode} />
        <div className="detail" key={mode}>
          {mode === 'story' && <p><b>{finished ? 'Story complete.' : `Chapter ${chapter + 1} of ${CHAPTERS}: ${chapterTitle(fighter, chapter)}.`}</b> {finished ? 'Play it again from the start.' : chapter > 0 && <button className="link" onClick={g.restartStory}>Start over</button>}</p>}
          {mode === 'survival' && <p><b>{best ? `Best on ${LEVEL[difficulty][0]}: wave ${best}.` : 'No record yet.'}</b> Waves never end, you heal a little between them, and every fifth is a boss.</p>}
          {mode === 'boss' && <><div className="bosses" role="radiogroup" aria-label="Boss">{BOSS_ORDER.map((id) => <label key={id} style={{ '--own': bossInfo(id).accent } as React.CSSProperties}><input type="radio" name="boss" checked={id === bossPick} onChange={() => g.selectBoss(id)} /><span>{bossInfo(id).name}{progress.bosses.includes(id) && <small>Beaten</small>}</span></label>)}</div><p>{boss.blurb}</p></>}
          {mode === 'training' && <p><b>Sparring with {FIGHTERS[training.opponent].name}.</b> No clock and no rounds. <button className="link" onClick={() => setPanel('training')}>Training options</button></p>}
          {mode === 'online' && <OnlineEntry />}
          {(mode === 'boss' || mode === 'training') && <Segments name="arena" label="Arena" options={ARENA_ORDER.map((a) => [a, ARENAS[a].name])} value={g.arenaPick} onPick={g.selectArena} />}
          {mode !== 'training' && mode !== 'online' && <><Segments name="difficulty" label="Difficulty" options={DIFFICULTIES.map((d) => [d, LEVEL[d][0]])} value={difficulty} onPick={g.selectDifficulty} /><p className="note">{LEVEL[difficulty][1]}</p></>}
        </div>
      </section>
      <nav>
        {mode !== 'online' && <button className="go" onClick={g.begin}>{go}</button>}
        <button className="plain" onClick={() => setPanel('controls')}>Controls</button>
        <button className="plain" onClick={() => setPanel('settings')}>Settings</button>
      </nav>
      {panel && <Panel name={panel} onClose={() => setPanel(null)} />}
    </main>
  );
}
