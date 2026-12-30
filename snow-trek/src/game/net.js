// Talks to a Room: one in this page for solo play, or one on the server.
import { Room } from '../shared/room.js';
import { buildWorld } from '../world/data.js';
import { live, useGame } from '../store.js';
import { play, startSound } from './sound.js';
const set = (p) => useGame.setState(p); let link = null;
export const send = (m) => link?.send(m);
const lines = []; export const feed = { lines, at: 0 };
export function say(text) { lines.push({ text, at: performance.now() }); if (lines.length > 5) lines.shift(); feed.at++; }

function receive(m) {
  if (m.t === 'room') set({ room: m, you: m.you, screen: 'room', error: null, over: null, task: null, map: false });
  else if (m.t === 'no') set({ error: m.why });
  else if (m.t === 'go') { set({ screen: 'loading', seats: m.seats, you: m.you, progress: 0, over: null, error: null, task: null, map: false }); Object.assign(live, { view: null, slot: 0, fx: [], placed: false, fix: null, leap: 0 }); live.me.stamina = 100; live.others.clear(); lines.length = 0;
    buildWorld(m.km, m.seed, (progress) => set({ progress })).then(() => set({ screen: 'play' })).catch((e) => { console.error(e); leave(); set({ error: `The world could not be built: ${e.message}` }); }); }
  else if (m.t === 's') { live.view = m; if (useGame.getState().weather !== m.w) set({ weather: m.w }); }
  else if (m.t === 'say') say(m.text); else if (m.t === 'fix') live.fix = m; else if (m.t === 'leap') live.leap = 0.65;
  else if (m.t === 'smell') live.smell = { until: performance.now() + m.for * 1000, ids: m.list };
  else if (m.t === 'scent') { live.scent = { yaw: m.yaw, until: performance.now() + 6000 }; } else if (m.t === 'heard') { live.scent = { yaw: Math.atan2(-(m.x - live.me.x), -(m.z - live.me.z)), until: performance.now() + 9000 }; say('You heard a noise. Follow the marker.'); }
  else if (m.t === 'fx') { live.fx.push({ ...m, at: performance.now() }); if (live.fx.length > 40) live.fx.shift(); play(m.kind, Math.hypot(m.x - live.me.x, m.z - live.me.z) * (m.kind === 'howl' || m.kind === 'flare' ? 0.25 : 1)); }
  else if (m.t === 'over') { document.exitPointerLock?.(); set({ over: m, task: null, map: false }); }
}
export function solo(name) {
  leave(); startSound(); const room = new Room('SOLO'); let open = true; if (new URLSearchParams(location.search).has('test')) window.__room = room;
  link = { send: (m) => (m.t === 'ready' ? room.ready('me') : room.message('me', m)), close: () => { open = false; room.leave('me'); } }; set({ solo: true }); room.join('me', name, (m) => { if (open) receive(m); });
}
export function online(name, code) {
  leave(); startSound(); set({ error: null, solo: false, busy: true }); let ws; const fail = () => { set({ busy: false, error: 'No game server answered. Start it with “npm run host”, then open the address it prints.' }); };
  try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { fail(); return; } let up = false;
  ws.onopen = () => { up = true; set({ busy: false }); ws.send(JSON.stringify(code ? { t: 'join', code, name } : { t: 'create', name })); }; ws.onmessage = (e) => receive(JSON.parse(e.data));
  const mine = { send: (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)), close: () => { ws.onclose = null; ws.close(); } }; link = mine;
  ws.onclose = () => { if (link !== mine) return; link = null; if (!up) fail(); else { document.exitPointerLock?.(); set({ screen: 'title', room: null, error: 'The connection to the game was lost.' }); } };
}
export function leave() { link?.close(); link = null; document.exitPointerLock?.(); set({ screen: 'title', room: null, over: null, task: null, map: false, busy: false }); }
