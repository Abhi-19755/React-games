import { useEffect, useRef } from 'react';
import { keyName, type Action } from '../core/InputManager';
import { live } from '../core/session';
import { ABILITIES, UNLOCK_LEVEL, type AbilityId } from '../data/abilities';
import { useSettings } from '../store/settingsStore';
import { AbilityIcon } from './icons';

/** Ten slots. Cooldown shades and counts are written straight to the page every frame, without re-rendering React. */
export function AbilityBar({ abilities, unlocked }: { abilities: readonly AbilityId[]; unlocked: readonly boolean[] }) {
  const refs = useRef<(HTMLLIElement | null)[]>([]), bindings = useSettings((s) => s.bindings);
  useEffect(() => { let id = 0; const draw = () => { id = requestAnimationFrame(draw); const p = live.session?.game.player; if (!p) return; abilities.forEach((a, i) => { const el = refs.current[i]; if (!el) return; const f = p.cooldowns.fraction(a), s = p.cooldowns.seconds(a), poor = p.energy < ABILITIES[a].energy, key = `${f.toFixed(2)}${poor}`; if (el.dataset.k === key) return; el.dataset.k = key; el.style.setProperty('--cd', String(f)); el.classList.toggle('ready', f === 0 && !poor); el.classList.toggle('poor', poor); (el.querySelector('.count') as HTMLElement).textContent = s > 0 ? (s < 3 ? s.toFixed(1) : String(Math.ceil(s))) : ''; }); }; draw(); return () => cancelAnimationFrame(id); }, [abilities]);
  return <ul className="slots">{abilities.map((id, i) => { const a = ABILITIES[id], action = `${i < 5 ? 'o' : 'd'}${(i % 5) + 1}` as Action; return <li key={id} ref={(el) => { refs.current[i] = el; }} className={`slot ${a.kind} ${a.ultimate ? 'ultimate' : ''} ${unlocked[i] ? '' : 'locked'}`} title={`${a.name}. ${a.text}`}><AbilityIcon id={id} /><i className="shade" /><span className="count" /><kbd>{unlocked[i] ? keyName(bindings[action][0] ?? '') : `Lv ${UNLOCK_LEVEL[i]}`}</kbd></li>; })}</ul>;
}
