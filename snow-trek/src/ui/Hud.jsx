import { useEffect, useRef, useState } from 'react';
import { ITEMS, MONSTERS, NEED, SURVIVORS } from '../shared/rules.js';
import { BASE_ALTITUDE, RES } from '../shared/map.js';
import { world } from '../world/data.js';
import { QUALITY, live, useGame } from '../store.js';
import { feed, leave, send } from '../game/net.js';
import { prompt } from '../game/Player.jsx';
import { Task } from './Task.jsx';

const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const Bar = ({ label, value, max = 100, low = 25 }) => <div className={`bar${value < low ? ' low' : ''}`}><span>{label}</span><b><i style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} /></b></div>;

let chart = null, chartOf = null;
function drawChart() { // shaded relief of the whole map, drawn once
  if (chartOf === world.map) return chart; const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), H = world.H, h = (i, j) => H[(Math.min(RES - 1, j) * RES + Math.min(RES - 1, i)) * 2], st = world.step * 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = h(i * 2, j * 2), x = (h(i * 2 + 2, j * 2) - a) / st, z = (h(i * 2, j * 2 + 2) - a) / st, L = Math.max(0, Math.min(1, 0.72 + (-x - z) * 0.45)), line = Math.floor(a / 60) !== Math.floor(h(i * 2 + 2, j * 2) / 60) || Math.floor(a / 60) !== Math.floor(h(i * 2, j * 2 + 2) / 60), q = (j * N + i) * 4, wood = world.map && world.woods[(j * 1024 + i) * 4 + 2] / 255, k = (line ? 0.80 : 1) * (0.55 + 0.45 * L); im.data[q] = (236 - wood * 58) * k; im.data[q + 1] = (226 - wood * 28) * k; im.data[q + 2] = (200 - wood * 52) * k; im.data[q + 3] = 255; }
  g.putImageData(im, 0, 0); g.fillStyle = '#86b4c4'; for (const l of world.map.lakes) { g.beginPath(); g.arc((l.x / world.map.size + 0.5) * N, (l.z / world.map.size + 0.5) * N, (l.r / world.map.size) * N, 0, 7); g.fill(); } chartOf = world.map; return (chart = c);
}
function PaperMap() {
  const cv = useRef(), [zoom, setZoom] = useState(5);
  useEffect(() => { const c = cv.current, g = c.getContext('2d'), N = 560; c.width = c.height = N; const id = setInterval(() => {
    const v = live.view; if (!v) return; if (!v.nav) { const im = g.createImageData(140, 140); for (let i = 0; i < im.data.length; i += 4) { const n = 60 + Math.random() * 90; im.data[i] = n * 0.95; im.data[i + 1] = n * 0.9; im.data[i + 2] = n * 0.8; im.data[i + 3] = 255; } const t = document.createElement('canvas'); t.width = t.height = 140; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, N, N); g.fillStyle = '#14202ee0'; g.fillRect(0, N / 2 - 34, N, 68); g.fillStyle = '#f6f3ec'; g.font = '600 24px Bahnschrift, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.fillText('No signal. Wait for it to return.', N / 2, N / 2 + 8); return; }
    const src = drawChart(), S = world.map.size, m = live.me, span = zoom * 1000, X = (x) => ((x - m.x) / span + 0.5) * N, Z = (z) => ((z - m.z) / span + 0.5) * N; g.imageSmoothingEnabled = true; g.fillStyle = '#c9bfa4'; g.fillRect(0, 0, N, N); g.drawImage(src, ((m.x - span / 2) / S + 0.5) * 1024, ((m.z - span / 2) / S + 0.5) * 1024, (span / S) * 1024, (span / S) * 1024, 0, 0, N, N);
    g.textAlign = 'center'; g.font = '600 13px Bahnschrift, "Segoe UI", sans-serif'; const mark = (x, z, col, text, r = 6) => { if (X(x) < 0 || X(x) > N || Z(z) < 0 || Z(z) > N) return; g.fillStyle = col; g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); if (text) { g.fillStyle = '#1d2a36'; g.fillText(text, X(x), Z(z) - 11); } };
    for (const s of world.map.sites) { if (s.type === 'hut') mark(s.x, s.z, '#6b4a33', 'Hut', 4); if (s.type === 'camp') mark(s.x, s.z, '#d9581c', 'Camp'); if (s.type === 'exit' && v.exit !== null) mark(s.x, s.z, '#1c9a4b', 'Helicopter', 8); if (s.type === 'beacon') { const b = v.b.find((q) => q[0] === s.id); if (b?.[2]) mark(s.x, s.z, b[1] >= 1 ? '#1c9a4b' : '#c22a26', 'Beacon', 7); } }
    g.save(); g.translate(N / 2, N / 2); g.rotate(-m.yaw); g.fillStyle = '#ff6b2c'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fill(); g.stroke(); g.restore(); g.fillStyle = '#1d2a36'; g.fillText('N', N / 2, 18); const km = N / zoom; g.fillRect(18, N - 22, km, 4); g.textAlign = 'left'; g.fillText('1 km', 18, N - 28);
  }, 120); return () => clearInterval(id); }, [zoom]);
  return <div className="paper" role="dialog" aria-label="Map"><canvas ref={cv} /><div className="row">{[3, 5, 9].map((z) => <button key={z} aria-pressed={z === zoom} onClick={() => setZoom(z)}>{z} km</button>)}<button className="quiet" onClick={() => useGame.setState({ map: false })}>Close (M)</button></div></div>;
}
function Compass() {
  const cv = useRef();
  useEffect(() => { const c = cv.current, g = c.getContext('2d'), W = 340, H = 38; c.width = W * 2; c.height = H * 2; g.scale(2, 2); let raf, drift = 0, sp = 0, shown = 0; const loop = () => { raf = requestAnimationFrame(loop); const v = live.view; if (!v) return; sp += (Math.random() - 0.5) * 0.02 - sp * 0.02; drift += sp; const want = -live.me.yaw + (v.nav ? 0 : drift * 3); shown += Math.atan2(Math.sin(want - shown), Math.cos(want - shown)) * 0.14; g.clearRect(0, 0, W, H); g.globalAlpha = v.nav ? 1 : 0.5; g.textAlign = 'center'; g.font = '600 15px Bahnschrift, "Segoe UI", sans-serif'; for (let d = 0; d < 360; d += 15) { let a = (d * Math.PI) / 180 - shown; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > 1.15) continue; const x = W / 2 + a * 145, n = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[d]; g.fillStyle = d === 0 ? '#ff6b2c' : '#f6f3ec'; if (n) g.fillText(n, x, 20); else g.fillRect(x - 0.75, 9, 1.5, 9); } g.globalAlpha = 1; g.fillStyle = '#ff6b2c'; g.beginPath(); g.moveTo(W / 2 - 5, 36); g.lineTo(W / 2 + 5, 36); g.lineTo(W / 2, 28); g.fill(); }; loop(); return () => cancelAnimationFrame(raf); }, []);
  return <canvas ref={cv} className="compass" aria-label="Compass" />;
}
const over = { s: ['The survivors got away', 'The mountain kept nobody it could hold.'], m: ['The mountain won', 'Too few survivors reached the helicopter.'] };
export function Hud() {
  const g = useGame(), [, tick] = useState(0), [help, setHelp] = useState(true), mark = useRef();
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 120); return () => clearInterval(id); }, []);
  useEffect(() => { const k = (e) => { if (e.code === 'KeyH') setHelp((h) => !h); }; addEventListener('keydown', k); const t = setTimeout(() => setHelp(false), 25000); return () => { removeEventListener('keydown', k); clearTimeout(t); }; }, []);
  useEffect(() => { let r; const loop = () => { r = requestAnimationFrame(loop); const s = live.scent, m = mark.current; if (!m) return; const on = s && performance.now() < s.until; m.style.opacity = on ? 1 : 0; if (on) { const a = -(s.yaw - live.me.yaw); m.style.transform = `translate(-50%, -50%) rotate(${a}rad) translateY(-170px)`; } }; loop(); return () => cancelAnimationFrame(r); }, []);
  const v = live.view, my = g.seats.find((s) => s.id === g.you); if (!v || !my) return null; const me = v.me, S = my.team === 's', R = (S ? SURVIVORS : MONSTERS)[my.kind], st = v.pl.find((p) => p[0] === my.id)?.[5], done = v.b.filter((b) => b[1] >= 1).length, p = prompt(), now = performance.now();
  return (
    <div className="hud">
      {S && me.warm < 35 && <div className="frost" style={{ opacity: (35 - me.warm) / 35 }} />}{me.hp < me.max * 0.35 && st === 'ok' && <div className="blood" />}
      <div className="goal"><strong>{v.exit === null ? (S ? `Repair beacons: ${Math.min(done, NEED)} of ${NEED}` : `Stop the survivors. Beacons lit: ${Math.min(done, NEED)} of ${NEED}`) : v.exit > 0 ? `Helicopter in ${clock(v.exit)}` : S ? 'Reach the green smoke' : 'Guard the green smoke'}</strong><span>{clock(v.time)}{S && me.inv.includes('map') ? `, ${Math.round(BASE_ALTITUDE + live.me.y).toLocaleString('en')} m` : ''}{S && (me.inv.includes('map') || me.inv.includes('compass')) ? (v.nav ? ', signal holding' : ', no signal') : ''}</span></div>
      {S && me.inv.includes('compass') && <Compass />}
      <div className="team">{g.seats.filter((s) => s.team === my.team && s.id !== my.id).map((s) => { const q = v.pl.find((x) => x[0] === s.id); return <div key={s.id} className={q?.[5]}><span>{s.name}{s.bot ? '' : ' •'}</span><em>{{ ok: `${q?.[10]}`, down: 'Down', dead: 'Dead', out: 'Escaped', gone: 'Driven off' }[q?.[5]] ?? ''}</em></div>; })}</div>
      <div className="feed" aria-live="polite">{feed.lines.filter((l) => now - l.at < 8000).map((l) => <p key={l.at + l.text}>{l.text}</p>)}</div>
      <div className="mark" ref={mark} /><div className="dot" />
      {st === 'ok' && p && !g.task && <div className="prompt">{p.text}{p.kind === 'revive' && <b><i style={{ width: `${p.p * 100}%` }} /></b>}</div>}
      {st === 'down' && <div className="big"><h2>You are down</h2><p>A teammate can help you up. {Math.ceil(me.bleed)} seconds left.</p></div>}{st === 'gone' && <div className="big"><h2>Driven off</h2><p>You return to the lair in {Math.ceil(me.back)} seconds.</p></div>}{(st === 'dead' || st === 'out') && <div className="big low"><h2>{st === 'out' ? 'You got away' : 'You died'}</h2><p>Watching your team.</p></div>}
      <div className="stats"><h3>{R.name}</h3><Bar label="Health" value={me.hp} max={me.max} low={me.max * 0.3} />{S ? <><Bar label="Warmth" value={me.warm} /><Bar label="Food" value={me.food} /><Bar label="Stamina" value={live.me.stamina} /></> : <Bar label={me.skill > 0 ? `${R.ability} in ${Math.ceil(me.skill)}` : `${R.ability} ready (F)`} value={R.cooldown - me.skill} max={R.cooldown} low={0} />}</div>
      {S && <div className="bag">{me.inv.map((it, i) => <button key={i} className={i === live.slot ? 'on' : ''} onClick={() => { live.slot = i; if (it === 'map') g.set({ map: true }); else send({ t: 'use', slot: i }); }} title={it ? ITEMS[it].use : 'Empty'}><small>{i + 1}</small>{it ? ITEMS[it].name : ''}</button>)}</div>}
      {S && me.inv[live.slot] && !g.task && <p className="tip">{ITEMS[me.inv[live.slot]].use}</p>}
      {help && <div className="help"><p>{S ? 'WASD walk, Shift run, C crouch, V first person. Click to attack. 1–6 choose an item, F use, G drop, E interact' + (me.inv.includes('map') ? ', M map' : '') + '.' : 'WASD move, Shift run, V first person. Click to attack, F or right click for your ability. An arrow shows where you smell survivors.'} Esc frees the mouse. H hides this.</p></div>}
      <div className="opts"><select aria-label="Quality" value={g.quality} onChange={(e) => { g.set({ quality: e.target.value }); try { localStorage.setItem('snow-quality', e.target.value); } catch { /* not saved */ } e.target.blur(); }}>{Object.entries(QUALITY).map(([k, q]) => <option key={k} value={k}>{q.label} quality</option>)}</select><button onClick={(e) => { g.set({ sound: !g.sound }); e.currentTarget.blur(); }}>{g.sound ? 'Sound on' : 'Sound off'}</button><button onClick={leave}>Leave</button><span>{Math.round(live.fps)} fps</span></div>
      {g.task && <Task key={g.task.id} site={g.task} />}{g.map && me.inv.includes('map') && <PaperMap />}
      {g.over && <div className="cover end"><h1>{over[g.over.winner][0]}</h1><p>{g.over.out} escaped after {clock(g.over.seconds)}.</p><div className="row">{(g.solo || g.room?.host === g.you) && <button className="go" onClick={() => send({ t: 'again' })}>Back to the lobby</button>}<button className="go quiet" onClick={leave}>Leave</button></div></div>}
    </div>
  );
}
