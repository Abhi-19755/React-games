import { ABILITIES, ABILITY_ORDER, UNLOCK_LEVEL } from '../data/abilities';
import { WEAPON_IDS, type WeaponId } from '../data/types';
import { WEAPONS } from '../data/weapons';
import { useGame } from '../store/gameStore';
import { usePlayer } from '../store/playerStore';
import { AbilityIcon, Corners } from './icons';
import { Back, Button, Heading, useHang } from './shared';

/** The ten powers of a weapon with their costs. */
export function PowerList({ weapon, level }: { weapon: WeaponId; level?: number }) {
  return <div className="powers">{(['offense', 'defense'] as const).map((k) => <section key={k}><h3>{k === 'offense' ? 'Offensive powers' : 'Defensive powers'}</h3><ul>{ABILITY_ORDER[weapon].map((id, i) => ({ a: ABILITIES[id], i })).filter(({ a }) => a.kind === k).map(({ a, i }) => <li key={a.id} className={a.ultimate ? 'ultimate' : ''}><AbilityIcon id={a.id} /><div><b>{a.name}</b><p>{a.text}</p><small>{a.energy} energy, {a.cooldown}s cooldown{level !== undefined && level < UNLOCK_LEVEL[i] ? `, opens at level ${UNLOCK_LEVEL[i]}` : ''}</small></div></li>)}</ul></section>)}</div>;
}
/** Four tall cards. The weapons themselves are real models drawn behind the glass; drag one to turn it. */
export function WeaponSelection() {
  const { start } = useGame(), { warrior, weapon, choose, begin } = usePlayer(), ref = useHang();
  return <div className="screen weapons" ref={ref}><Heading title="Choose your weapon" native="आयुध" /><div className="cards" role="radiogroup" aria-label="Weapon">{WEAPON_IDS.map((id) => { const w = WEAPONS[id]; return <button key={id} type="button" role="radio" aria-checked={weapon === id} className="card" style={{ ['--hue' as string]: w.color }} onClick={() => choose({ weapon: id })}><Corners /><div className="window" /><h2>{w.name}<span lang="sa">{w.native}</span></h2><p className="kind">{w.title}. {w.style}.</p><dl className="stats">{Object.entries(w.stats).map(([k, v]) => <div key={k}><dt>{k}</dt><dd><i style={{ width: `${v * 10}%` }} /></dd></div>)}</dl><p className="passive"><b>{w.passive.name}</b> {w.passive.text}</p></button>; })}</div>
    <div className="shelf"><p className="lore">{WEAPONS[weapon].lore} Element: {WEAPONS[weapon].elementName}. Fighting art: {WEAPONS[weapon].art}.</p><PowerList weapon={weapon} level={1} /></div><footer><Back to="character" /><Button kind="gold" onClick={() => { begin(warrior, weapon); start({ mode: 'story', realm: 'temple', chapter: 0 }); }}>Begin with the {WEAPONS[weapon].name}</Button></footer></div>;
}
