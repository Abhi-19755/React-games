import { ACTION, ARENAS, DIFFICULTIES, MATCH, RULES, TICK, WARRIOR_IDS, WARRIORS, type ArenaId, type Difficulty, type WarriorId } from '@ea/config';
import { newBrain } from './ai';
import { setState } from './damage';
import { random } from './space';
import { addStrike } from './strikes';
import { NO_INPUT, type Fighter, type GameEvent, type Mode, type World } from './types';

export interface Entry { warrior: WarriorId; name: string; team: number; bot?: Difficulty | null; free?: boolean }
export interface Setup { arena: ArenaId; mode: Mode; seed: number; fighters: readonly Entry[]; rounds?: number; seconds?: number }

function newFighter(id: number, e: Entry): Fighter {
  const s = WARRIORS[e.warrior].stats;
  return { id, warrior: e.warrior, team: e.team, name: e.name, bot: e.bot ?? null, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true, hp: s.health, stamina: s.stamina, energy: s.energy * 0.5, ult: 0, poise: s.poise, spirit: 0, spiritLeft: 0, state: 'IDLE', t: 0, length: 0, move: null, cast: -1, charge: 0, charging: false, hits: [], landed: false, stun: null, dx: 0, dz: 0, freeze: 0, safe: 0, staminaPause: 0, poisePause: 0, buffer: null, held: 0, guard: 0, guardRest: 99, counter: 0, cooldowns: [0, 0, 0, 0], statuses: [], jumps: 0, combo: { hits: 0, damage: 0, since: 0, by: -1 }, juggle: 0, control: { count: 0, left: 0 }, armor: null, aimX: 0, aimZ: 0, input: { ...NO_INPUT }, dodged: false, free: e.free ?? false, stats: { damage: 0, hits: 0, best: 0, parries: 0, dodges: 0, blocked: 0, casts: 0, reactions: 0 } };
}
export function createWorld(s: Setup): World {
  const w: World = { tick: 0, seed: s.seed | 0, arena: s.arena, nextId: 100, fighters: s.fighters.map((e, i) => newFighter(i, e)), shots: [], zones: [], strikes: [], walls: [], props: [], brains: {}, reactions: [], roundTicks: 0, match: { mode: s.mode, phase: 'intro', t: 0, round: 1, clock: (s.seconds ?? (s.mode === 'brawl' ? 180 : MATCH.seconds)) * TICK, wins: {}, toWin: s.rounds ?? MATCH.rounds, sudden: false, roundWinner: -1, winner: -1, wave: 1 } };
  for (const f of w.fighters) { w.match.wins[f.team] = 0; if (f.bot) w.brains[f.id] = newBrain(); } w.roundTicks = w.match.clock; place(w); return w;
}
/** Puts everyone back on their mark and the arena back together. */
function place(w: World) {
  const a = ARENAS[w.arena]; w.shots = []; w.zones = []; w.strikes = []; w.walls = []; w.reactions = []; w.props = a.obstacles.map((o) => ({ kind: o.kind, x: o.x, z: o.z, r: o.r, h: o.h, hp: o.hp ?? 1, breakable: o.hp !== undefined }));
  for (const f of a.features) if (f.kind === 'pool' || f.kind === 'updraft') w.zones.push({ id: w.nextId++, kind: f.kind, owner: -1, team: -5, x: f.x, z: f.z, r: f.r, half: 0, yaw: 0, age: 60, delay: 0, life: 1e9, vx: 0, vz: 0, reacted: false, big: false });
  // In a team fight each side lines up behind its own mark; otherwise everyone gets a point of the circle.
  const teams = [...new Set(w.fighters.map((f) => f.team))].sort((p, q) => p - q), duel = teams.length === 2, count: Record<number, number> = {};
  w.fighters.forEach((f, i) => { let x: number, z: number; if (duel) { const side = teams.indexOf(f.team) ? -1 : 1, k = (count[f.team] = (count[f.team] ?? 0) + 1) - 1; x = k === 0 ? 0 : (k % 2 ? 2.6 : -2.6) * side; z = side * (5.5 + (k ? 1 : 0)); } else [x, z] = a.spawns[(i + 2) % a.spawns.length]; reset(f, x, z, 0.5); });
}
function reset(f: Fighter, x: number, z: number, keepUlt: number) { const s = WARRIORS[f.warrior].stats; Object.assign(f, { x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: Math.atan2(-x, -z), grounded: true, hp: s.health, stamina: s.stamina, energy: s.energy * 0.5, ult: f.free ? RULES.ult.max : f.ult * keepUlt, poise: s.poise, spirit: 0, freeze: 0, safe: 0, guard: 0, counter: 0, buffer: null, cooldowns: [0, 0, 0, 0], statuses: [], juggle: 0, combo: { hits: 0, damage: 0, since: 0, by: -1 }, control: { count: 0, left: 0 } }); setState(f, 'IDLE'); }

export function stepMatch(w: World, out: GameEvent[]) {
  const m = w.match; m.t++;
  if (m.phase === 'intro') { if (m.t === 1) out.push({ type: 'round', round: m.round }); if (m.t >= (m.mode === 'training' ? 1 : MATCH.intro)) { m.phase = 'fight'; m.t = 0; out.push({ type: 'fight' }); } return; }
  if (m.phase === 'fight') {
    geysers(w, out);
    if (m.mode === 'training') { training(w); return; }
    const alive = [...new Set(w.fighters.filter((f) => f.state !== 'DEAD').map((f) => f.team))];
    if (m.mode === 'brawl') { brawl(w, out); return; }
    if (m.mode === 'survival') { survival(w, alive, out); return; }
    if (alive.length <= 1) { endRound(w, alive[0] ?? -1, false, out); return; }
    if (m.clock > 0 && --m.clock > 0) return; timeUp(w, out); return;
  }
  if (m.phase === 'roundEnd') { if (m.t < MATCH.roundEnd) return; const best = Object.entries(m.wins).find(([, n]) => n >= m.toWin); if (best) { m.phase = 'matchEnd'; m.winner = Number(best[0]); m.t = 0; out.push({ type: 'matchEnd', winner: m.winner }); return; } m.round++; m.phase = 'intro'; m.t = 0; m.clock = w.roundTicks; m.sudden = false; place(w); }
}
function endRound(w: World, winner: number, time: boolean, out: GameEvent[]) { const m = w.match; m.phase = 'roundEnd'; m.t = 0; m.roundWinner = winner; if (winner >= 0) m.wins[winner]++; w.strikes = []; for (const f of w.fighters) if (f.team === winner && f.state !== 'DEAD') { f.statuses = []; f.buffer = null; } out.push({ type: 'roundEnd', winner, time }); }
/** At the bell the healthier side wins. If nothing separates them, both fight on nearly spent, and the ground itself drains them. */
function timeUp(w: World, out: GameEvent[]) {
  const m = w.match, share = (team: number) => { const l = w.fighters.filter((f) => f.team === team); return l.reduce((s, f) => s + f.hp / WARRIORS[f.warrior].stats.health, 0) / l.length; }, ranked = Object.keys(m.wins).map(Number).map((team) => ({ team, left: share(team) })).sort((a, b) => b.left - a.left);
  if (m.sudden) { for (const f of w.fighters) if (f.state !== 'DEAD' && w.tick % 30 === 0) { f.hp -= WARRIORS[f.warrior].stats.health * MATCH.suddenDeath.drain; if (f.hp <= 0) f.hp = 0.01; } const low = w.fighters.filter((f) => f.hp <= 0.02); if (low.length) { const by = [...w.fighters].sort((a, b) => b.hp - a.hp || b.stats.damage - a.stats.damage || a.id - b.id); for (const f of w.fighters) if (f.team !== by[0].team) { f.hp = 0; setState(f, 'DEAD', ACTION.death); } endRound(w, by[0].team, true, out); } return; }
  if (ranked[0].left - ranked[1].left > 0.01) { endRound(w, ranked[0].team, true, out); return; }
  m.sudden = true; m.clock = MATCH.suddenDeath.seconds * TICK; for (const f of w.fighters) if (f.state !== 'DEAD') f.hp = Math.min(f.hp, WARRIORS[f.warrior].stats.health * MATCH.suddenDeath.health); out.push({ type: 'sudden' });
}
function training(w: World) { for (const f of w.fighters) { const s = WARRIORS[f.warrior].stats; if (f.state !== 'STAGGER' && f.combo.since > 90 && f.hp < s.health) f.hp = Math.min(s.health, f.hp + s.health * 0.02); if (f.state === 'DEAD' && f.t > 60) reset(f, f.x, f.z, 1); } }
function brawl(w: World, out: GameEvent[]) {
  const m = w.match; for (const f of w.fighters) { if (f.state !== 'DEAD') continue; if (f.t === 1 && f.combo.by >= 0) { const k = w.fighters.find((o) => o.id === f.combo.by); if (k && k.team !== f.team) m.wins[k.team]++; } if (f.t >= 150) { const p = [...ARENAS[w.arena].spawns].sort((a, b) => crowd(w, b) - crowd(w, a))[0]; reset(f, p[0], p[1], 1); f.safe = 90; } }
  if (--m.clock > 0) return; const best = Object.entries(m.wins).sort((a, b) => b[1] - a[1]); if (best.length > 1 && best[0][1] === best[1][1]) { m.clock = 1; m.sudden = true; return; } m.phase = 'matchEnd'; m.winner = Number(best[0][0]); m.t = 0; out.push({ type: 'matchEnd', winner: m.winner });
}
const crowd = (w: World, p: readonly [number, number]) => Math.min(...w.fighters.filter((f) => f.state !== 'DEAD').map((f) => Math.hypot(f.x - p[0], f.z - p[1])));
/** One opponent after another, each a little better, with a breath in between. */
function survival(w: World, alive: number[], out: GameEvent[]) {
  const m = w.match, me = w.fighters[0]; if (!alive.includes(me.team)) { if (me.t < 90) return; m.phase = 'matchEnd'; m.winner = -1; m.t = 0; out.push({ type: 'matchEnd', winner: -1 }); return; }
  const foe = w.fighters[1]; if (foe.state !== 'DEAD' || foe.t < 100) return; m.wave++; m.wins[me.team]++;
  const boss = m.wave % 5 === 0, others = WARRIOR_IDS.filter((id) => id !== foe.warrior), warrior = others[Math.floor(random(w) * others.length)], level = DIFFICULTIES[Math.min(4, Math.floor((m.wave - 1) / 2) + (boss ? 1 : 0))];
  w.fighters[1] = newFighter(foe.id, { warrior, team: foe.team, name: boss ? `${WARRIORS[warrior].name}, ascended` : WARRIORS[warrior].name, bot: level }); w.brains[foe.id] = newBrain(); const far = me.z > 0 ? -7 : 7; reset(w.fighters[1], 0, far, 1); if (boss) { w.fighters[1].ult = RULES.ult.max; apply(w.fighters[1]); }
  const s = WARRIORS[me.warrior].stats; me.hp = Math.min(s.health, me.hp + s.health * 0.28); out.push({ type: 'wave', wave: m.wave });
}
/** A boss walks in armoured. */
function apply(f: Fighter) { f.statuses.push({ id: 'stoneArmor', left: 60 * TICK, power: 0.3, by: f.id }, { id: 'haste', left: 60 * TICK, power: 0.1, by: f.id }); }
function geysers(w: World, out: GameEvent[]) { const g = ARENAS[w.arena].geysers; if (!g || w.match.t % g.period !== g.period - 1) return; const i = Math.floor(w.match.t / g.period) % g.spots.length, [x, z] = g.spots[i]; for (const s of [1, -1]) addStrike(w, 'geyser', { id: -1, team: -9 }, x * s, z * s, g.radius, g.warn, out); }
