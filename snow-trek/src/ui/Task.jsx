// The three beacon challenges. Each good step is sent to the match, which decides what it is worth.
import { useEffect, useRef } from 'react';
import { live, useGame } from '../store.js';
import { send } from '../game/net.js';
import { play } from '../game/sound.js';
const TEXT = { wiring: ['Join the wires', 'Press Space when the needle is in the bright zone.'], signal: ['Tune the signal', 'Hold A or D to lay your wave over the pale one. Keep it there.'], ice: ['Break the ice', 'Press Space when the ring meets the crack.'] };
export function Task({ site }) {
  const cv = useRef(), bar = useRef(), keys = useRef(new Set()), tap = useRef(false), set = useGame((s) => s.set);
  useEffect(() => {
    const kd = (e) => { if (['Space', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { e.preventDefault(); if (e.code === 'Space' && !e.repeat) tap.current = true; keys.current.add(e.code); } }, ku = (e) => keys.current.delete(e.code); addEventListener('keydown', kd); addEventListener('keyup', ku);
    const c = cv.current, g = c.getContext('2d'), W = 420, H = 180, k = Math.min(2, devicePixelRatio || 1); c.width = W * k; c.height = H * k; g.scale(k, k);
    let raf, last = performance.now(), pause = 0, flash = 0, good = true; const s = { x: 0, dir: 1, speed: 0.85, zone: 0.6, w: 0.15, f: 3, goal: 6, held: 0, left: 9, r: 1 };
    const next = () => { s.zone = 0.18 + Math.random() * 0.64; s.w = 0.11 + Math.random() * 0.06; s.speed = 0.75 + Math.random() * 0.6; s.x = 0; s.goal = 2 + Math.random() * 7; if (Math.abs(s.goal - s.f) < 1.8) s.goal = s.f > 5 ? s.f - 2.6 : s.f + 2.6; s.held = 0; s.left = 9; s.r = 1; s.target = 0.25 + Math.random() * 0.3; }; next();
    const end = (ok) => { good = ok; flash = 1; pause = 0.75; play(ok ? 'ok' : 'bad'); send({ t: 'task', ok }); next(); };
    const loop = (now) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; pause -= dt; flash = Math.max(0, flash - dt * 2.5); const hit = tap.current; tap.current = false; const K = keys.current;
      g.clearRect(0, 0, W, H); const ink = '#f6f3ec', hot = '#ff6b2c'; g.lineCap = 'round';
      if (site.kind === 'wiring') { if (pause <= 0) { s.x += s.dir * s.speed * dt; if (s.x > 1) { s.x = 1; s.dir = -1; } if (s.x < 0) { s.x = 0; s.dir = 1; } if (hit) end(Math.abs(s.x - s.zone) < s.w / 2 + 0.008); } const X = (v) => 30 + v * (W - 60); g.fillStyle = '#f6f3ec26'; g.fillRect(X(0), 74, W - 60, 32); g.fillStyle = hot; g.fillRect(X(s.zone - s.w / 2), 74, s.w * (W - 60), 32); g.fillStyle = ink; g.fillRect(X(s.x) - 2, 60, 4, 60); }
      else if (site.kind === 'signal') { if (pause <= 0) { const d = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0); s.f = Math.max(1, Math.min(10, s.f + d * dt * 2.6)); s.left -= dt; const near = Math.abs(s.f - s.goal) < 0.32; s.held = near ? s.held + dt : Math.max(0, s.held - dt * 2); if (s.held > 1.3) end(true); else if (s.left < 0) end(false); } const wave = (f, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let x = 20; x <= W - 20; x += 3) { const y = 84 + Math.sin((x / W) * f * 6.283 + now * 0.004) * 48; x === 20 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }; wave(s.goal, '#f6f3ec70', 9); wave(s.f, hot, 3); g.fillStyle = '#f6f3ec26'; g.fillRect(20, 160, W - 40, 7); g.fillStyle = ink; g.fillRect(20, 160, (W - 40) * Math.min(1, s.held / 1.3), 7); }
      else { if (pause <= 0) { s.r -= dt * 0.62; if (hit) end(Math.abs(s.r - s.target) < 0.055); else if (s.r < s.target - 0.12) end(false); } g.strokeStyle = '#bfe4f2'; g.lineWidth = 7; g.beginPath(); g.arc(W / 2, 90, 84 * s.target, 0, 7); g.stroke(); g.strokeStyle = hot; g.lineWidth = 4; g.beginPath(); g.arc(W / 2, 90, 84 * Math.max(0.02, s.r), 0, 7); g.stroke(); g.strokeStyle = '#f6f3ec66'; g.lineWidth = 2; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(W / 2 + Math.cos(i * 0.9) * 8, 90 + Math.sin(i * 0.9) * 8); g.lineTo(W / 2 + Math.cos(i * 0.9 + 0.2) * 78 * s.target, 90 + Math.sin(i * 0.9 + 0.2) * 78 * s.target); g.stroke(); } }
      if (flash > 0) { g.fillStyle = good ? `rgba(95,255,160,${flash * 0.35})` : `rgba(255,60,40,${flash * 0.4})`; g.fillRect(0, 0, W, H); }
      if (bar.current) bar.current.style.width = `${(live.view?.b.find((b) => b[0] === site.id)?.[1] ?? 0) * 100}%`;
    }; raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', ku); };
  }, [site]);
  const tool = site.kind === 'ice' ? 'axe' : 'toolbox', has = live.view?.me.inv.includes(tool); const [a, b] = TEXT[site.kind];
  const press = (code) => ({ onPointerDown: () => { if (code === 'Space') tap.current = true; keys.current.add(code); }, onPointerUp: () => keys.current.delete(code), onPointerLeave: () => keys.current.delete(code) });
  return <div className="task" role="dialog" aria-label={a}><h2>{a}</h2><p>{b}</p><canvas ref={cv} /><div className="track"><i ref={bar} /></div><p>{has ? 'Your tool doubles the progress.' : `Slow without the ${tool === 'axe' ? 'ice axe' : 'toolbox'}.`} Mistakes make noise.</p><div className="row">{site.kind === 'signal' ? <><button {...press('KeyA')}>A</button><button {...press('KeyD')}>D</button></> : <button {...press('Space')}>Space</button>}<button className="quiet" onClick={() => set({ task: null })}>Leave (Q)</button></div></div>;
}
