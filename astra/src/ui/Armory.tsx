import { MAX_UPGRADE, weaponPower, xpForLevel, type ArmorLevels } from '../characters/CharacterStats';
import { WEAPON_IDS } from '../data/types';
import { WEAPONS } from '../data/weapons';
import { sfx } from '../audio/CombatAudio';
import { nextCost, playerStats, type UpgradeTarget, usePlayer } from '../store/playerStore';
import { Back, Button, Heading, Panel, useHang } from './shared';
import { PowerList } from './WeaponSelection';

const ARMOR: Record<keyof ArmorLevels, [string, string]> = { helm: ['Mukuta', 'Critical chance, posture and defence'], chest: ['Kavacha', '14 health and 3 defence each'], guards: ['Bahurakshika', 'Stamina and defence'] };
const Pips = ({ n }: { n: number }) => <span className="pips" aria-label={`${n} of ${MAX_UPGRADE}`}>{Array.from({ length: MAX_UPGRADE }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>;
function Upgrade({ t }: { t: UpgradeTarget }) { const p = usePlayer(), cost = nextCost(p, t); return <Button disabled={cost === null || p.essence < cost} onClick={() => { if (p.upgrade(t)) sfx.divine(null, true); }}>{cost === null ? 'Perfected' : `Improve for ${cost}`}</Button>; }
export function Armory() {
  const p = usePlayer(), s = playerStats(p), ref = useHang();
  return <div className="screen armory" ref={ref}><Panel><Heading title="Weapon armory" native="शस्त्रागार">Level {p.level}. {p.xp} of {xpForLevel(p.level)} experience. {p.essence} essence.</Heading><div className="split"><div><h3>Weapons</h3><ul className="rows">{WEAPON_IDS.map((id) => <li key={id} className={p.weapon === id ? 'on' : ''} style={{ ['--hue' as string]: WEAPONS[id].color }}><Button kind="text" pressed={p.weapon === id} onClick={() => p.choose({ weapon: id })}><b>{WEAPONS[id].name}</b><small>{Math.round(weaponPower(p.weapons[id]) * 100)}% power</small></Button><Pips n={p.weapons[id]} /><Upgrade t={{ kind: 'weapon', id }} /></li>)}</ul><h3>Armour</h3><ul className="rows">{(Object.keys(ARMOR) as (keyof ArmorLevels)[]).map((id) => <li key={id}><span className="what"><b>{ARMOR[id][0]}</b><small>{ARMOR[id][1]}</small></span><Pips n={p.armor[id]} /><Upgrade t={{ kind: 'armor', id }} /></li>)}</ul><p className="hint">{s.health} health, {Math.round(s.defense)} defence, {Math.round(s.stamina)} stamina, {Math.round(s.critChance * 100)}% critical chance</p></div><div className="scroll"><PowerList weapon={p.weapon} level={p.level} /></div></div><footer><Back /></footer></Panel></div>;
}
