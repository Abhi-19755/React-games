// A lobby of up to 8 seats, then a match. Used by the server and by solo play.
import { Match } from './match.js';
import { MONSTERS, SURVIVORS, TICK } from './rules.js';
import { SIZES } from './map.js';
const NAMES = ['Asha', 'Bjorn', 'Chen', 'Dara', 'Edda', 'Farid', 'Greta', 'Hiro'];
export class Room {
  constructor(code) { this.code = code; this.people = new Map(); this.km = 14; this.bots = true; this.match = null; this.host = null; }
  join(id, name, send) {
    if (this.people.size >= 8) return send({ t: 'no', why: 'This room is full.' }), false; if (this.match) return send({ t: 'no', why: 'This match has already started.' }), false;
    const n = String(name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16) || NAMES[this.people.size]; this.people.set(id, { id, name: n, send, team: null, kind: null }); this.host ??= id;
    const free = this.free('s') ?? this.free('m'); Object.assign(this.people.get(id), free); this.tell(); return true;
  }
  taken(team, kind) { return [...this.people.values()].some((p) => p.team === team && p.kind === kind); }
  free(team) { for (let k = 0; k < 4; k++) if (!this.taken(team, k)) return { team, kind: k }; return null; }
  tell() { for (const p of this.people.values()) p.send({ t: 'room', code: this.code, km: this.km, bots: this.bots, host: this.host, you: p.id, people: [...this.people.values()].map(({ id, name, team, kind }) => ({ id, name, team, kind })) }); }
  message(id, m) {
    const p = this.people.get(id); if (!p || !m || typeof m !== 'object') return; if (this.match) return void (m.t === 'again' && id === this.host && this.match.over ? this.reset() : this.match.input(id, m));
    if (m.t === 'pick' && (m.team === 's' || m.team === 'm') && [0, 1, 2, 3].includes(m.kind) && !this.taken(m.team, m.kind)) { p.team = m.team; p.kind = m.kind; this.tell(); }
    if (id !== this.host) return; if (m.t === 'set') { if (Number.isFinite(m.km)) this.km = Math.max(SIZES.min, Math.min(SIZES.max, Math.round(m.km))); if (typeof m.bots === 'boolean') this.bots = m.bots; this.tell(); } if (m.t === 'start') this.start(m.seed);
  }
  start(seed) {
    seed = Number.isInteger(seed) ? seed : Math.floor(Math.random() * 1e6); const seats = [...this.people.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, kind: p.kind, bot: false }));
    for (const team of ['s', 'm']) for (let k = 0; k < 4; k++) if (!this.taken(team, k) && this.bots) seats.push({ id: `${team}${k}`, name: (team === 's' ? SURVIVORS : MONSTERS)[k].name, team, kind: k, bot: true });
    if (!seats.some((s) => s.team === 's') || !seats.some((s) => s.team === 'm')) { this.people.get(this.host)?.send({ t: 'no', why: 'Both sides need at least one player. Turn on computer players, or have someone switch side.' }); return; }
    this.match = new Match({ km: this.km, seed, seats, emit: (m, to) => { if (to) this.people.get(to)?.send(m); else for (const p of this.people.values()) p.send(m); } });
    for (const p of this.people.values()) p.send({ t: 'go', km: this.km, seed, you: p.id, seats }); let last = Date.now(), n = 0; clearInterval(this.timer);
    this.waiting = new Set(this.people.keys()); this.began = Date.now();
    this.timer = setInterval(() => { const now = Date.now(), dt = Math.min(0.2, (now - last) / 1000); last = now; if (this.waiting.size && now - this.began < 90000) return; this.match.tick(dt); n++; for (const p of this.people.values()) p.send(this.match.view(p.id)); }, TICK * 1000);
  }
  ready(id) { this.waiting?.delete(id); }
  reset() { clearInterval(this.timer); this.match = null; this.tell(); }
  leave(id) { this.people.delete(id); this.waiting?.delete(id); const q = this.match?.get(id); if (q) q.bot = true; if (this.host === id) this.host = this.people.keys().next().value ?? null; if (!this.people.size) clearInterval(this.timer); else if (!this.match) this.tell(); }
}
