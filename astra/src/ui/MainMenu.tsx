import { useEffect, useRef } from 'react';
import { STORY } from '../data/levels';
import { REALMS } from '../realms';
import { useGame } from '../store/gameStore';
import { usePlayer } from '../store/playerStore';
import { Button, useHang } from './shared';

export function MainMenu() {
  const { go, start } = useGame(), p = usePlayer(), ref = useHang(), done = p.chapter >= STORY.length, next = STORY[Math.min(p.chapter, STORY.length - 1)];
  const items: { label: string; note: string; run(): void; hidden?: boolean }[] = [
    { label: 'Continue', note: done ? 'The story is finished. Replay any chapter.' : `Chapter ${p.chapter + 1}, ${REALMS[next.realm].name}`, hidden: !p.started, run: () => (done ? go('realms') : start({ mode: 'story', realm: next.realm, chapter: p.chapter })) },
    { label: 'New game', note: p.started ? 'Starts over. Your level and upgrades are reset.' : 'Choose a warrior and a weapon', run: () => go('character') },
    { label: 'Story mode', note: `${Math.min(p.chapter, 5)} of 5 realms cleared`, run: () => go('realms') },
    { label: 'Survival mode', note: p.bestWave ? `Best: wave ${p.bestWave}` : 'Endless waves, a boss every fifth', run: () => start({ mode: 'survival', realm: next.realm }) },
    { label: 'Training', note: 'Every power open, nothing to lose', run: () => start({ mode: 'training', realm: 'temple' }) },
    { label: 'Weapon armory', note: `${p.essence} essence to spend`, run: () => go('armory') }, { label: 'Settings', note: 'Graphics, sound, keys, difficulty', run: () => go('settings') },
  ];
  return <div className="screen menu" ref={ref}><div className="title"><i className="bar" /><h1 className="hang" aria-label="Astra"><span lang="sa">अस्त्र</span>Astra</h1><p className="hang">Ancient Fighting Realm</p></div>
    <nav className="menu-list">{items.filter((i) => !i.hidden).map((i) => <Button key={i.label} kind="text" className="hang" onClick={i.run}><b>{i.label}</b><small>{i.note}</small></Button>)}</nav></div>;
}
/** Opening words, over a slow approach to the first realm. */
export function Intro() {
  const go = useGame((s) => s.go), box = useRef<HTMLDivElement>(null), lines = ['Before there were kingdoms, there were vows.', 'The gods left four weapons to keep them.', 'A sword that remembers fire. A mace that answers thunder. A bow that bends the wind. A spear that is always cold.', 'One by one, the vows were broken.'];
  useEffect(() => { let cancel = () => undefined as void; void import('gsap').then(({ default: gsap }) => { if (!box.current) return; const t = gsap.timeline({ onComplete: () => go('menu') }); box.current.querySelectorAll('p').forEach((p) => { t.fromTo(p, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 1.1 }).to(p, { opacity: 0, duration: 0.8, delay: 2.1 }); }); cancel = () => { t.kill(); }; }); const skip = () => go('menu'); addEventListener('keydown', skip); return () => { cancel(); removeEventListener('keydown', skip); }; }, [go]);
  return <div className="screen intro" ref={box} onClick={() => go('menu')}>{lines.map((l) => <p key={l}>{l}</p>)}<span className="skip">Press any key to skip</span></div>;
}
