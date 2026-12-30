import { WARRIOR_IDS, WARRIORS } from '../characters/CharacterStats';
import { WEAPONS } from '../data/weapons';
import { useGame } from '../store/gameStore';
import { usePlayer } from '../store/playerStore';
import { Back, Button, Heading, Panel, useHang } from './shared';

const BARS: [string, (s: (typeof WARRIORS)['archer']['stats']) => number][] = [['Health', (s) => s.health / 300], ['Strength', (s) => (s.strength - 0.7) / 0.55], ['Agility', (s) => (s.agility - 0.7) / 0.55], ['Defence', (s) => s.defense / 22], ['Speed', (s) => (s.moveSpeed - 3.8) / 2.3], ['Critical', (s) => s.critChance / 0.18]];
export function CharacterSelection() {
  const go = useGame((s) => s.go), { warrior, choose } = usePlayer(), w = WARRIORS[warrior], ref = useHang();
  return <div className="screen side" ref={ref}><Panel><Heading title="Choose your warrior" native="योद्धा" /><div className="tabs hang" role="radiogroup" aria-label="Warrior">{WARRIOR_IDS.map((id) => <Button key={id} pressed={id === warrior} onClick={() => choose({ warrior: id, weapon: WARRIORS[id].weapon })}>{WARRIORS[id].title}</Button>)}</div>
    <h2 className="hang">{w.name}</h2><p className="hang">{w.text}</p><dl className="stats hang">{BARS.map(([n, f]) => <div key={n}><dt>{n}</dt><dd><i style={{ width: `${Math.min(100, Math.max(6, f(w.stats) * 100))}%` }} /></dd></div>)}</dl><p className="hang hint">Trained with the {WEAPONS[w.weapon].name}, but free to carry any weapon.</p><footer className="hang"><Back /><Button kind="gold" onClick={() => go('weapon')}>Choose weapon</Button></footer></Panel></div>;
}
