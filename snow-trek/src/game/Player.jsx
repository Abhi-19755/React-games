// Your own body and camera: moves here first, the match checks it.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { heightAt, world } from '../world/data.js';
import { collide } from '../world/Forest.jsx';
import { bump } from '../world/Places.jsx';
import { CROUCH, MONSTERS, RUN, TIRED, WALK } from '../shared/rules.js';
import { live, mySeat, useGame } from '../store.js';
import { send } from './net.js';
import { play } from './sound.js';

/** what E would do right now */
export function prompt() {
  const v = live.view, my = mySeat(), me = live.me; if (!v || !my || my.team !== 's' || !world.map) return null; const st = v.pl.find((p) => p[0] === my.id)?.[5]; if (st !== 'ok') return null;
  const d = (o) => Math.hypot(o.x - me.x, o.z - me.z), down = v.pl.find((p) => p[5] === 'down' && p[0] !== my.id && Math.hypot(p[1] - me.x, p[2] - me.z) < 2.8); if (down) return { kind: 'revive', text: 'Hold E to help them up', p: down[12] };
  if (v.drops.some((q) => d(q) < 2.4)) return { kind: 'act', text: 'E  Pick up' };
  for (const s of world.map.sites) { if (s.type === 'beacon' && d(s) < 5.5) { const p = v.b.find((b) => b[0] === s.id)?.[1] ?? 0; return p < 1 ? { kind: 'beacon', site: s, text: `E  Repair the beacon (${Math.round(p * 100)}%)` } : null; } if (((s.type === 'cache' && d(s) < 3.4) || (s.type === 'hut' && d(s) < 7)) && !v.open.includes(s.id)) return { kind: 'act', text: s.type === 'hut' ? 'E  Search the hut' : 'E  Open the crate' }; if (s.type === 'exit' && v.exit !== null && v.exit < 0 && d(s) < 8) return { kind: 'none', text: 'Boarding. Stay close.' }; }
  return null;
}

export function Player() {
  const { camera, gl } = useThree();
  const s = useMemo(() => ({ keys: new Set(), vel: new THREE.Vector3(), sent: 0, dist: 3.4, drag: null, spec: 0, shake: 0, blows: null, beat: 0, eye: null }), []);
  useEffect(() => {
    const el = gl.domElement, me = live.me, busy = () => { const g = useGame.getState(); return g.over || g.task || g.map; };
    const turn = (x, y, k) => { me.yaw -= x * k; me.pitch = Math.max(-1.2, Math.min(1.1, me.pitch - y * k)); };
    const move = (e) => { if (document.pointerLockElement === el) turn(e.movementX, e.movementY, 0.0022); else if (s.drag?.id === e.pointerId) { turn(e.clientX - s.drag.x, e.clientY - s.drag.y, 0.0045); s.drag.x = e.clientX; s.drag.y = e.clientY; } };
    const down = (e) => { if (busy()) return; if (document.pointerLockElement === el || e.pointerType !== 'mouse') { if (e.button === 0 && e.pointerType === 'mouse') send({ t: 'attack' }); else if (e.button === 2) mySeat()?.team === 'm' ? send({ t: 'ability' }) : send({ t: 'use', slot: live.slot }); } else { s.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { el.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dragging still turns the view */ } } if (e.pointerType !== 'mouse') s.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
    const up = () => { s.drag = null; }, menu = (e) => e.preventDefault(), wheel = (e) => { live.slot = (live.slot + (e.deltaY > 0 ? 1 : 5)) % 6; };
    const kd = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; const g = useGame.getState(), my = mySeat(); if (!my || g.over) return; if (/Arrow|Space|Tab/.test(e.code)) e.preventDefault(); if (e.repeat) return;
      if (e.code === 'KeyM' && my.team === 's') { if (live.view?.me.inv.includes('map')) g.set({ map: !g.map, task: null }); return; } if (e.code === 'Escape') { if (g.task || g.map) g.set({ task: null, map: false }); return; } if (g.task) { if (e.code === 'KeyQ') g.set({ task: null }); return; } s.keys.add(e.code);
      if (/^Digit[1-6]$/.test(e.code)) live.slot = +e.code[5] - 1; if (e.code === 'KeyF') my.team === 'm' ? send({ t: 'ability' }) : send({ t: 'use', slot: live.slot }); if (e.code === 'KeyG') send({ t: 'drop', slot: live.slot }); if (e.code === 'KeyV') live.first = !live.first; if (e.code === 'KeyC') me.crouch = !me.crouch; if (e.code === 'KeyR') send({ t: 'attack' });
      if (e.code === 'KeyE') { const p = prompt(); if (p?.kind === 'beacon') { g.set({ task: p.site }); s.keys.clear(); } else if (p?.kind === 'act') send({ t: 'act' }); }
    };
    const ku = (e) => s.keys.delete(e.code), blur = () => s.keys.clear();
    el.addEventListener('pointerdown', down); el.addEventListener('contextmenu', menu); el.addEventListener('wheel', wheel, { passive: true }); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('contextmenu', menu); el.removeEventListener('wheel', wheel); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); };
  }, [gl, s]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), v = live.view, me = live.me, my = mySeat(), g = useGame.getState(), K = s.keys; live.fps += (1 / Math.max(raw, 0.001) - live.fps) * 0.05; if (!v || !my) return;
    const mine = v.pl.find((p) => p[0] === my.id), state = mine?.[5] ?? 'dead'; if (!live.placed) { me.x = mine[1]; me.z = mine[2]; me.yaw = my.team === 's' ? 0.6 : 0; me.pitch = -0.05; live.placed = true; live.eye = null; }
    if (live.fix) { me.x = live.fix.x; me.z = live.fix.z; live.fix = null; s.vel.set(0, 0, 0); }
    if (g.task && (state !== 'ok' || Math.hypot(g.task.x - me.x, g.task.z - me.z) > 5.6 || (v.b.find((b) => b[0] === g.task.id)?.[1] ?? 0) >= 1)) g.set({ task: null });
    let tx = me.x, tz = me.z, tall = my.team === 's' ? 1.62 : [2.7, 2.1, 1.5, 2.6][my.kind];
    if (state === 'ok' && !g.over) {
      const free = !g.task && !v.me.stun, f = free ? (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) : 0, r = free ? (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) : 0, len = Math.hypot(f, r) || 1, moving = f || r, fast = K.has('ShiftLeft') || K.has('ShiftRight');
      let sp; if (my.team === 's') { const run = fast && moving && !me.crouch && me.stamina > 0 && !me.puffed; me.stamina = Math.max(0, Math.min(100, me.stamina + dt * (run ? -7.5 : moving ? 9 : 16))); if (me.stamina <= 0) me.puffed = true; if (me.stamina > 30) me.puffed = false; sp = run ? RUN : fast && !me.crouch ? TIRED : me.crouch ? WALK * CROUCH : WALK; } else sp = MONSTERS[my.kind].speed * (v.me.hide ? 1.35 : 1) * (fast || !moving ? 1 : 0.62);
      if (v.me.slow) sp *= 0.5; const sn = Math.sin(me.yaw), cs = Math.cos(me.yaw); let wx = ((-sn * f + cs * r) / len) * sp, wz = ((-cs * f - sn * r) / len) * sp; if (r || f < 0) { wx *= f < 0 ? 0.7 : 1; wz *= f < 0 ? 0.7 : 1; }
      if (live.leap > 0) { live.leap -= dt; wx = -sn * 14; wz = -cs * 14; live.hop = Math.sin((1 - Math.max(0, live.leap) / 0.65) * Math.PI) * 1.9; } else live.hop = 0;
      const L = Math.hypot(wx, wz); if (L > 0.01) { const climb = my.team === 'm' ? 2.2 : v.me.inv.includes('axe') ? 1.9 : 1.15, h0 = heightAt(me.x, me.z), up = (heightAt(me.x + (wx / L) * 1.3, me.z + (wz / L) * 1.3) - h0) / 1.3, k = live.leap > 0 ? 1 : up > climb ? 0 : up > 0 ? 1 / (1 + up * (my.team === 'm' ? 0.4 : 1.1)) : up < -2.6 ? 0.3 : 1; wx *= k; wz *= k; }
      const q = 1 - Math.exp(-dt * 10); s.vel.x += (wx - s.vel.x) * q; s.vel.z += (wz - s.vel.z) * q; me.x += s.vel.x * dt; me.z += s.vel.z * dt; const rad = my.team === 's' ? 0.34 : 0.55; collide(me, rad); bump(me, rad); const lim = world.map.half - 160; me.x = Math.max(-lim, Math.min(lim, me.x)); me.z = Math.max(-lim, Math.min(lim, me.z)); const V = Math.hypot(s.vel.x, s.vel.z); me.mv = V > 5 ? 2 : V > 0.4 ? 1 : 0; tx = me.x; tz = me.z;
      if (K.has('KeyE') && prompt()?.kind === 'revive' && performance.now() - (s.held || 0) > 200) { s.held = performance.now(); send({ t: 'hold', on: true }); }
      if (performance.now() - s.sent > 66) { s.sent = performance.now(); send({ t: 'in', x: Math.round(me.x * 100) / 100, z: Math.round(me.z * 100) / 100, yaw: Math.round(me.yaw * 100) / 100, mv: me.mv, cr: me.crouch }); }
    } else if (state === 'down') { tall = 0.9; tx = mine[1]; tz = mine[2]; } else { const w = v.pl.find((p) => p[5] === 'ok' && g.seats.find((q) => q.id === p[0])?.team === my.team && p[0] !== my.id); if (w) { me.x = tx = w[1]; me.z = tz = w[2]; } } // out of the match: watch a teammate
    if (mine) { if (s.blows !== null && mine[7] > s.blows) s.shake = 1; s.blows = mine[7]; } s.shake = Math.max(0, s.shake - dt * 2.4);
    if (my.team === 's' && state === 'ok') { let close = 60; for (const p of v.pl) if (g.seats.find((q) => q.id === p[0])?.team === 'm') close = Math.min(close, Math.hypot(p[1] - me.x, p[2] - me.z)); s.beat -= dt; if (close < 45 && s.beat < 0) { play('heart'); s.beat = 0.45 + close / 42; } }
    const y = heightAt(tx, tz) + (state === 'ok' ? live.hop || 0 : 0); s.eye = s.eye === null || Math.abs(s.eye - y) > 10 ? y : s.eye + (y - s.eye) * (1 - Math.exp(-dt * 12)); me.y = y; const head = s.eye + tall * (me.crouch && state === 'ok' ? 0.68 : 1);
    if (live.first && state === 'ok') camera.position.set(tx - Math.sin(me.yaw) * 0.12, head, tz - Math.cos(me.yaw) * 0.12);
    else { const far = my.team === 's' ? 3.3 : 3.2 + tall * 0.95, cp = Math.cos(me.pitch), side = my.team === 's' ? 0.55 : 0.8, bx = Math.sin(me.yaw) * cp, by = -Math.sin(me.pitch), bz = Math.cos(me.yaw) * cp, sx = Math.cos(me.yaw) * side, sz = -Math.sin(me.yaw) * side; let d = far; for (let k = 0.6; k <= far; k += 0.3) if (heightAt(tx + sx + bx * k, tz + sz + bz * k) + 0.35 > head + 0.15 + by * k) { d = Math.max(0.6, k - 0.3); break; } s.dist += (d - s.dist) * (1 - Math.exp(-dt * (d < s.dist ? 25 : 5))); camera.position.set(tx + sx + bx * s.dist, Math.max(head + 0.15 + by * s.dist, heightAt(tx + sx + bx * s.dist, tz + sz + bz * s.dist) + 0.3), tz + sz + bz * s.dist); }
    const q = s.shake * s.shake * 0.05; camera.rotation.set(me.pitch + (Math.random() - 0.5) * q, me.yaw + (Math.random() - 0.5) * q, (Math.random() - 0.5) * q, 'YXZ');
  }, -2);
  return null;
}
