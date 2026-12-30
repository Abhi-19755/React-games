import gsap from 'gsap';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { audio } from '../audio/AudioManager';
import { sfx } from '../audio/CombatAudio';
import { useGame } from '../store/gameStore';
import { Corners } from './icons';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Draws the bar first, then lets its contents down from it. */
export function useHang(key: unknown = 0) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = ref.current; if (!el || still()) return; const c = gsap.context(() => { gsap.from('.bar', { scaleX: 0, duration: 0.7, ease: 'power3.inOut', transformOrigin: '0 50%' }); gsap.from('.hang', { y: -14, opacity: 0, duration: 0.5, stagger: 0.045, delay: 0.32, ease: 'power2.out' }); }, el); return () => c.revert(); }, [key]);
  return ref;
}
export function Button({ children, onClick, kind = 'plain', disabled, className = '', pressed }: { children: ReactNode; onClick(): void; kind?: 'plain' | 'gold' | 'text'; disabled?: boolean; className?: string; pressed?: boolean }) {
  return <button type="button" className={`btn ${kind} ${className}`} disabled={disabled} aria-pressed={pressed} onPointerEnter={() => sfx.hover()} onClick={() => { audio.start(); sfx.click(); onClick(); }}>{children}</button>;
}
export function Heading({ title, native, children }: { title: string; native?: string; children?: ReactNode }) { return <header className="heading"><i className="bar" /><h1 className="hang">{title}{native && <span lang="sa">{native}</span>}</h1>{children && <p className="hang">{children}</p>}</header>; }
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) { return <section className={`panel ${className}`}><Corners />{children}</section>; }
export function Back({ to = 'menu' }: { to?: 'menu' | 'character' }) { const go = useGame((s) => s.go); return <Button kind="text" onClick={() => go(to)}>Back</Button>; }
