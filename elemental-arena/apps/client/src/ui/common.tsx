import { type ReactNode, useEffect, useRef } from 'react';
import { sfx } from '../game/audio/sounds';

export const Nav = ({ children, note, onClick, disabled }: { children: ReactNode; note?: string; onClick?: () => void; disabled?: boolean }) => <button className="nav" disabled={disabled} onMouseEnter={sfx.hover} onClick={() => { sfx.click(); onClick?.(); }}>{children}{note && <small>{note}</small>}</button>;
export const Act = ({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) => <button className="act" disabled={disabled} onMouseEnter={sfx.hover} onClick={() => { sfx.click(); onClick?.(); }}>{children}</button>;
export const Plain = ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => <button className="plain" onMouseEnter={sfx.hover} onClick={() => { sfx.click(); onClick?.(); }}>{children}</button>;
export function Choice<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) { return <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">{options.map(([v, name]) => <button key={v} role="radio" aria-checked={v === value} className="choice" onClick={() => { sfx.click(); onPick(v); }}>{name}</button>)}</div>; }
/** Arrow keys move between the choices of a screen, for keyboard and for pads that send arrows. Escape goes back. */
export function Panel({ children, className = '', onBack, label }: { children: ReactNode; className?: string; onBack?: () => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>('[data-first], .nav:not([disabled]), .act:not([disabled])')?.focus({ preventScroll: true }); }, [label]);
  useEffect(() => {
    const move = (d: number) => { const list = [...(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input, select') ?? [])].filter((e) => e.offsetParent), i = list.indexOf(document.activeElement as HTMLElement); list[(i + d + list.length) % list.length]?.focus(); };
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape' && onBack) { e.preventDefault(); onBack(); return; } if (e.target instanceof HTMLInputElement) return; if (e.code === 'ArrowDown' || e.code === 'ArrowRight') { e.preventDefault(); move(1); } if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') { e.preventDefault(); move(-1); } }; window.addEventListener('keydown', key);
    let was: boolean[] = [], raf = 0; const poll = () => { raf = requestAnimationFrame(poll); const p = navigator.getGamepads?.().find((g) => g?.connected); if (!p) return; const now = p.buttons.map((b) => b.pressed), hit = (i: number) => now[i] && !was[i]; if (hit(13) || hit(15)) move(1); if (hit(12) || hit(14)) move(-1); if (hit(0) && document.activeElement instanceof HTMLButtonElement) document.activeElement.click(); if (hit(1)) onBack?.(); was = now; }; was = navigator.getGamepads?.().find((g) => g?.connected)?.buttons.map((b) => b.pressed) ?? []; raf = requestAnimationFrame(poll); return () => { window.removeEventListener('keydown', key); cancelAnimationFrame(raf); };
  }, [onBack]);
  return <div ref={ref} role="region" aria-label={label} className={className}>{children}</div>;
}
