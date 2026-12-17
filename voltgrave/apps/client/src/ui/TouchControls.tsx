import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FIGHTERS, MAX_ENERGY, type FighterId } from '@voltgrave/shared';
import { input, type Action } from '../game/InputController';
import { live } from '../game/live';

const PADS: [Action, string][] = [['ultimate', 'Ult'], ['special', 'Special'], ['grab', 'Throw'], ['block', 'Block'], ['low', 'Low'], ['jump', 'Jump'], ['punch', 'Punch'], ['kick', 'Kick']];

/** On-screen stick and buttons. Push the stick past its rim to sprint, which also makes attacks heavy. */
export function TouchControls({ id }: { id: FighterId }) {
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), pads = useRef<HTMLDivElement>(null), finger = useRef<number | null>(null), [run, setRun] = useState(false);
  const keys = useSyncExternalStore(input.subscribe, () => PADS.map(([a]) => +input.isDown(a)).join(''));
  useEffect(() => {
    let f = 0; const loop = () => { const c = live.you, el = pads.current; if (c && el) for (const [k, v] of [['ultimate', c.energy / MAX_ENERGY], ['special', 1 - c.specialCooldown / FIGHTERS[id].combat.specialCooldown]] as const) { const b = el.querySelector<HTMLElement>(`[data-pad=${k}]`)!; b.style.setProperty('--fill', String(v)); b.dataset.ready = String(v >= 1); } f = requestAnimationFrame(loop); };
    loop(); return () => { cancelAnimationFrame(f); input.lean(0, 0); input.press('run', false); };
  }, [id]);
  const move = (e: React.PointerEvent) => {
    if (finger.current !== e.pointerId || !base.current || !knob.current) return; const b = base.current.getBoundingClientRect(), r = b.width / 2, dx = (e.clientX - b.left - r) / (r * 0.72), dy = (e.clientY - b.top - r) / (r * 0.72), m = Math.hypot(dx, dy), k = m > 1 ? 1 / m : 1, sprint = m > 1.38;
    input.lean(m < 0.16 ? 0 : dx * k, m < 0.16 ? 0 : -dy * k); knob.current.style.transform = `translate(${dx * k * r * 0.72}px,${dy * k * r * 0.72}px)`; if (sprint !== run) { setRun(sprint); input.press('run', sprint); }
  };
  const end = (e: React.PointerEvent) => { if (finger.current !== e.pointerId) return; finger.current = null; input.lean(0, 0); input.press('run', false); setRun(false); if (knob.current) knob.current.style.transform = ''; };
  return <div className="touch">
    <div ref={base} className="stick" data-run={run} aria-label="Movement stick" onPointerDown={(e) => { finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><i ref={knob} /></div>
    <div ref={pads} className="pads">{PADS.map(([a, label], i) => <button key={a} data-pad={a} data-on={keys[i] === '1'} onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); input.press(a, true); }} onPointerUp={() => input.press(a, false)} onPointerCancel={() => input.press(a, false)} onContextMenu={(e) => e.preventDefault()}><i /><span>{label}</span></button>)}</div>
  </div>;
}
