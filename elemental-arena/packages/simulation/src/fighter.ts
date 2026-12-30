import { abilityOf, ACTION, ARENAS, DT, MOVES, moveLength, RULES, STRIKES, WARRIORS, type MoveKey, type MoveSpec } from '@ea/config';
import { approach, clamp, wrapAngle } from '@ea/shared';
import { ahead, during, gravityFree, release } from './abilities';
import { nearMiss, setState, strike, stun } from './damage';
import { segmentDistance } from './geometry';
import { chooseTarget, facing, flat, foes, settle } from './space';
import { has } from './status';
import { BTN, type Action, type Fighter, type GameEvent, type Input, type State, type World } from './types';

export type Rewind = (id: number, by: number) => { x: number; y: number; z: number } | null;
const FREE: ReadonlySet<State> = new Set<State>(['IDLE', 'WALK', 'RUN', 'SPRINT', 'JUMP', 'FALL', 'LAND', 'BLOCK']);
const ACTIONS: readonly [number, Action][] = [[BTN.ult, 'ult'], [BTN.a1, 'a1'], [BTN.a2, 'a2'], [BTN.a3, 'a3'], [BTN.a4, 'a4'], [BTN.dodge, 'dodge'], [BTN.jump, 'jump'], [BTN.heavy, 'heavy'], [BTN.light, 'light']];
const SLOT: Partial<Record<Action, number>> = { a1: 0, a2: 1, a3: 2, a4: 3, ult: 4 };
export const isFree = (f: Fighter) => FREE.has(f.state);
export const casting = (f: Fighter) => f.cast >= 0;
const moveOf = (f: Fighter): MoveSpec | null => (f.move ? MOVES[f.warrior][f.move] : null);
const airCost = (f: Fighter) => { const p = WARRIORS[f.warrior].passive; return p.id === 'featherStep' ? p.n.stamina : 1; };

export function stepFighter(w: World, f: Fighter, input: Input, rewind: Rewind, out: GameEvent[]) {
  const pressed = input.buttons & ~f.held; f.held = input.buttons; f.input = input; timers(w, f, out);
  if (f.state === 'DEAD') { f.t = Math.min(f.t + 1, 9999); f.vx *= 0.94; f.vz *= 0.94; integrate(w, f, out); return; }
  for (const [bit, action] of ACTIONS) if (pressed & bit) { f.buffer = { action, left: RULES.buffer }; break; }
  // Both sides of a heavy blow stop for a moment. That pause is what makes it feel heavy.
  if (f.freeze > 0) { f.freeze--; return; }
  f.t++; if (f.buffer) { if (attempt(w, f, f.buffer.action, out)) f.buffer = null; else if (--f.buffer.left <= 0) f.buffer = null; }
  act(w, f, rewind, out); integrate(w, f, out);
}

function timers(w: World, f: Fighter, out: GameEvent[]) {
  const s = WARRIORS[f.warrior].stats, p = WARRIORS[f.warrior].passive; if (f.safe > 0) f.safe--; if (f.counter > 0) f.counter--; f.guardRest++;
  for (let i = 0; i < 4; i++) f.cooldowns[i] = f.free ? 0 : Math.max(0, f.cooldowns[i] - 1);
  if (f.control.left > 0 && --f.control.left === 0) f.control.count = 0; f.combo.since++; if (f.combo.hits && f.combo.since > RULES.comboReset && f.state !== 'STAGGER' && f.state !== 'KNOCKDOWN') { f.combo.hits = 0; f.combo.damage = 0; f.juggle = 0; }
  if (f.state === 'DEAD') return;
  const burn = has(f, 'burn'); if (burn && burn.left % 30 === 0) strike(w, f, { by: burn.by, team: -9, damage: 1.5, element: 'fire', elemental: 1, fromX: f.x, fromZ: f.z, knockback: 0, lift: 0, stun: 0, poise: 0, blockDamage: 0, heavy: false, source: 'burn', tick: true, x: f.x, y: f.y + 1, z: f.z }, out);
  for (const st of f.statuses) st.left--; f.statuses = f.statuses.filter((st) => st.left > 0);
  if (f.poisePause > 0) f.poisePause--; else f.poise = Math.min(s.poise, f.poise + RULES.poiseRegen * DT * (p.id === 'unbreakable' && f.grounded ? p.n.poise : 1) * 3);
  if (f.staminaPause > 0) f.staminaPause--; else if (f.state !== 'SPRINT' && f.state !== 'ATTACK' && f.state !== 'HEAVY_ATTACK' && f.state !== 'DODGE') f.stamina = Math.min(s.stamina, f.stamina + s.staminaRegen * DT * (f.guard ? RULES.block.regen : 1) * (has(f, 'shock') ? 0.4 : 1));
  f.energy = Math.min(s.energy, f.energy + s.energyRegen * DT); if (f.free) { f.energy = s.energy; f.stamina = s.stamina; f.ult = RULES.ult.max; }
  if (p.id === 'burningSpirit' && f.spirit > 0 && --f.spiritLeft <= 0) { f.spirit--; f.spiritLeft = 60; }
  if (p.id === 'staticCharge') f.spirit = Math.min(p.n.max, f.spirit + Math.hypot(f.vx, f.vz) * DT * p.n.perMetre);
}

/** Tries to begin an action now. False keeps it in the buffer a little longer. */
function attempt(w: World, f: Fighter, a: Action, out: GameEvent[]): boolean {
  const m = moveOf(f), ab = casting(f) ? abilityOf(f.warrior, f.cast) : null, free = isFree(f) && !(f.state === 'LAND' && f.t < 3), answer = f.state === 'PARRY' && f.counter > 0 && f.t > 3;
  // A blow that connected can flow into an ability or a dodge; every action can be left once it has mostly finished.
  const leave = !!m && ((f.landed && f.t >= m.cancel) || f.t >= m.startup + m.active + m.recovery * 0.7), leaveCast = !!ab && f.t >= ab.cancel, rolled = f.state === 'DODGE' && f.t >= RULES.dodge.cancel;
  const slot = SLOT[a];
  if (slot !== undefined) return (free || leave || leaveCast || rolled || answer) && beginCast(f, slot, out);
  if (a === 'dodge') { if (f.state === 'KNOCKDOWN' && f.t > 9) return dodge(f, out); return (free || leave || leaveCast || answer) && f.grounded && dodge(f, out); }
  if (a === 'jump') return (free || leave) && jump(f, out);
  if (answer) return beginMove(w, f, 'rip', out);
  if (m) { const next = a === 'light' ? m.next?.light : m.next?.heavy; if (next && f.t >= m.chain && f.t < moveLength(m)) return beginMove(w, f, next, out); return false; }
  if (!free && !rolled && !leaveCast) return false;
  if (!f.grounded) return beginMove(w, f, a === 'light' ? 'air' : 'slam', out);
  if (f.state === 'SPRINT' || (rolled && a === 'light')) return beginMove(w, f, a === 'light' ? 'dash' : 'spin', out);
  if (a === 'light') return beginMove(w, f, 'l1', out);
  const d = facing(f), back = f.input.mx * d.x + f.input.mz * d.z < -0.45; return beginMove(w, f, back ? 'sw' : 'h1', out);
}
function spend(f: Fighter, cost: number): boolean { if (f.free) return true; if (f.stamina < cost * 0.6) return false; f.stamina = Math.max(0, f.stamina - cost); f.staminaPause = RULES.staminaPause; return true; }
function beginMove(w: World, f: Fighter, key: MoveKey, out: GameEvent[]): boolean {
  const m = MOVES[f.warrior][key]; if (!spend(f, m.stamina * (f.grounded ? 1 : airCost(f)))) return false; const heavy = ['h1', 'up', 'slam', 'spin'].includes(key);
  setState(f, heavy ? 'HEAVY_ATTACK' : 'ATTACK', moveLength(m)); f.move = key; f.guard = 0; f.counter = 0; f.armor = m.armor ?? null;
  const t = chooseTarget(w, f, key === 'dash' || key === 'spin' ? 5.5 : 4.2, wanted(f)); if (t) f.yaw = Math.atan2(t.x - f.x, t.z - f.z); else if (Math.hypot(f.input.mx, f.input.mz) > 0.3 && key !== 'sw') f.yaw = Math.atan2(f.input.mx, f.input.mz);
  if (f.grounded) { f.vx *= 0.35; f.vz *= 0.35; } else if (key === 'air') f.vy = Math.max(f.vy, 0.4); else if (key === 'slam') f.vy = Math.max(f.vy, 3); out.push({ type: 'swing', by: f.id, move: key }); return true;
}
const wanted = (f: Fighter) => (Math.hypot(f.input.mx, f.input.mz) > 0.3 ? Math.atan2(f.input.mx, f.input.mz) : f.yaw);
function beginCast(f: Fighter, slot: number, out: GameEvent[]): boolean {
  const a = abilityOf(f.warrior, slot); if (slot === 4 ? f.ult < RULES.ult.max : f.cooldowns[slot] > 0 || f.energy < a.energy) return false; if ((!f.grounded && !a.air) || (slot !== 4 && has(f, 'root') && ['flameDash', 'airStep'].includes(a.id))) return false;
  const mx = f.input.mx, mz = f.input.mz, l = Math.hypot(mx, mz), d = facing(f); setState(f, slot === 4 ? 'ULTIMATE' : a.id === 'flameDash' || a.id === 'airStep' || a.id === 'flashStep' ? 'DASH' : 'CAST', a.length); f.cast = slot; f.guard = 0; f.dx = l > 0.3 ? mx / l : d.x; f.dz = l > 0.3 ? mz / l : d.z; f.armor = null;
  if (slot === 4) f.ult = 0; else { f.energy -= a.energy; f.cooldowns[slot] = a.cooldown; } f.stats.casts++; f.vx *= 0.3; f.vz *= 0.3; out.push({ type: 'cast', by: f.id, slot }); return true;
}
function dodge(f: Fighter, out: GameEvent[]): boolean {
  if (has(f, 'root') || !spend(f, RULES.dodge.cost)) return false; const l = Math.hypot(f.input.mx, f.input.mz), d = facing(f); f.dx = l > 0.3 ? f.input.mx / l : -d.x; f.dz = l > 0.3 ? f.input.mz / l : -d.z; setState(f, 'DODGE', RULES.dodge.ticks); f.guard = 0; out.push({ type: 'dodge', by: f.id }); return true;
}
function jump(f: Fighter, out: GameEvent[]): boolean {
  const p = WARRIORS[f.warrior].passive, most = p.id === 'featherStep' ? p.n.jumps : 1; if (has(f, 'root') || (!f.grounded && f.jumps >= most) || (f.grounded ? false : f.jumps === 0 && most < 2) || !spend(f, RULES.jumpCost * airCost(f))) return false;
  const air = !f.grounded; f.vy = WARRIORS[f.warrior].stats.jump * (air ? 0.92 : 1); f.jumps++; f.grounded = false; f.guard = 0; setState(f, 'JUMP'); out.push({ type: 'jump', by: f.id, air }); return true;
}

/** What the current state does this tick, and where it leads. */
function act(w: World, f: Fighter, rewind: Rewind, out: GameEvent[]) {
  const m = moveOf(f);
  if (m) { attack(w, f, m, rewind, out); return; }
  if (casting(f)) {
    const a = abilityOf(f.warrior, f.cast); if (f.t < a.release && f.state !== 'DASH') track(w, f, a.range + 4, 9); if (f.t === a.release) release(w, f, out); if (casting(f)) during(w, f, out);
    if (f.grounded && f.state !== 'DASH' && a.id !== 'cycloneKick' && a.id !== 'infernoPunch') slow(f, RULES.friction); if (f.t >= a.length) settleState(f); return;
  }
  switch (f.state) {
    case 'DODGE': { const d = RULES.dodge; if (f.t >= d.invulnerable[0] && f.t <= d.invulnerable[1]) f.safe = Math.max(f.safe, 1); const k = f.t < d.until ? 1 : Math.max(0, 1 - (f.t - d.until) / 9); f.vx = f.dx * d.speed * k; f.vz = f.dz * d.speed * k; if (f.t >= d.ticks) settleState(f); return; }
    case 'PARRY': slow(f, RULES.friction); if (f.t >= f.length) settleState(f); return;
    case 'STAGGER': stagger(f); return;
    case 'KNOCKDOWN': slow(f, 16); if (f.t >= RULES.knockdown) { setState(f, 'RECOVERY', RULES.rise); f.safe = RULES.riseInvulnerable; } return;
    case 'RECOVERY': slow(f, RULES.friction); if (f.t >= RULES.rise) settleState(f); return;
    default: locomotion(w, f);
  }
}
function stagger(f: Fighter) {
  if (f.stun === 'launched') { if (f.t > 3 && f.grounded) { f.juggle = 0; setState(f, 'KNOCKDOWN', RULES.knockdown); } return; }
  if (f.stun === 'held') { f.vx = f.vz = 0; f.vy = clamp((1.5 - f.y) * 5, -4, 4); f.grounded = false; if (!has(f, 'held')) stun(f, 'launched', 240); return; }
  if (f.grounded) slow(f, f.stun === 'guardHit' ? 30 : 17); if (f.t < f.length) return;
  if (f.stun === 'guardHit' && f.input.buttons & BTN.block) { const g = f.guard; setState(f, 'BLOCK'); f.guard = Math.max(g, RULES.block.parryWindow + 1); } else settleState(f);
}
export function settleState(f: Fighter) { setState(f, f.grounded ? 'IDLE' : 'FALL'); f.guard = 0; }
function slow(f: Fighter, rate: number) { const v = Math.hypot(f.vx, f.vz); if (v < 1e-4) { f.vx = f.vz = 0; return; } const k = Math.max(0, v - rate * DT) / v; f.vx *= k; f.vz *= k; }
/** Turns towards the opponent at a limited rate, so a sidestep during the wind-up still works. */
function track(w: World, f: Fighter, reach: number, rate: number) { const t = chooseTarget(w, f, reach); if (!t) return; const d = wrapAngle(Math.atan2(t.x - f.x, t.z - f.z) - f.yaw); f.yaw = wrapAngle(f.yaw + clamp(d, -rate * DT, rate * DT)); }

function locomotion(w: World, f: Fighter) {
  const s = WARRIORS[f.warrior].stats, len = Math.min(1, Math.hypot(f.input.mx, f.input.mz)), moving = len > 0.12, b = f.input.buttons;
  if (!f.grounded) {
    if (f.state !== 'JUMP' && f.state !== 'FALL') setState(f, 'FALL'); if (f.vy < 0 && f.state === 'JUMP') setState(f, 'FALL'); f.guard = 0;
    if (moving) { f.vx = approach(f.vx, f.input.mx * s.speed, RULES.airAccel * DT); f.vz = approach(f.vz, f.input.mz * s.speed, RULES.airAccel * DT); } face(w, f, moving); return;
  }
  if (f.state === 'LAND' && f.t < RULES.land) { slow(f, 20); return; }
  const block = !!(b & BTN.block), sprint = !block && !!(b & BTN.sprint) && moving && (f.state === 'SPRINT' ? f.stamina > 0 : f.stamina > 12) && !has(f, 'root');
  if (block) { if (!f.guard) f.guard = f.guardRest < RULES.block.parryAgain || (f.bot && w.brains[f.id]?.answer !== 'parry') ? RULES.block.parryWindow + 1 : 1; else f.guard++; if (f.state !== 'BLOCK') setState(f, 'BLOCK'); } else { if (f.guard) { f.guard = 0; f.guardRest = 0; } const next: State = !moving ? 'IDLE' : sprint ? 'SPRINT' : len < 0.5 ? 'WALK' : 'RUN'; if (f.state !== next) setState(f, next); }
  if (sprint && !f.free) { f.stamina = Math.max(0, f.stamina - RULES.sprintCost * DT); f.staminaPause = Math.max(f.staminaPause, 12); }
  const slowed = has(f, 'root') ? 0 : 1 - (has(f, 'slow')?.power ?? 0), speed = (sprint ? s.sprint : s.speed) * (block ? RULES.block.moveSpeed : 1) * slowed * (1 + (has(f, 'haste')?.power ?? 0)), grip = slippery(w, f) ? 0.22 : 1;
  if (moving) { const tx = f.input.mx * speed, tz = f.input.mz * speed, dx = tx - f.vx, dz = tz - f.vz, d = Math.hypot(dx, dz), k = Math.min(1, (RULES.accel * grip * DT) / (d || 1)); f.vx += dx * k; f.vz += dz * k; } else slow(f, RULES.friction * grip);
  face(w, f, moving);
}
const slippery = (w: World, f: Fighter) => ARENAS[w.arena].features.some((p) => p.kind === 'slick' && flat(f, p) < p.r) || w.zones.some((z) => z.kind === 'ice' && z.team !== f.team && flat(f, z) < z.r);
function face(w: World, f: Fighter, moving: boolean) {
  const lock = w.fighters.find((o) => o.id === f.input.lock && o.team !== f.team && o.state !== 'DEAD'); let to: number | null = null;
  if (lock && f.state !== 'SPRINT') to = Math.atan2(lock.x - f.x, lock.z - f.z); else if (f.state === 'BLOCK' && !lock) { const t = chooseTarget(w, f, 6, f.input.yaw, 1.6); to = t ? Math.atan2(t.x - f.x, t.z - f.z) : f.input.yaw; } else if (moving) to = Math.atan2(f.input.mx, f.input.mz); if (to === null) return;
  const d = wrapAngle(to - f.yaw); f.yaw = wrapAngle(f.yaw + clamp(d * 0.28, -0.3, 0.3));
}

function attack(w: World, f: Fighter, m: MoveSpec, rewind: Rewind, out: GameEvent[]) {
  // Holding the button keeps a heavy blow drawn back.
  if (m.charge && f.t === m.charge.at && f.input.buttons & BTN.heavy && f.charge < m.charge.max) { f.charging = true; f.charge++; f.t--; track(w, f, 6, 5); slow(f, RULES.friction); return; }
  f.charging = false; if (f.t < m.startup * 0.7) track(w, f, 5, 7);
  const hit = m.startup + m.active, d = facing(f), target = chooseTarget(w, f, 6), near = target ? flat(f, target) : 9;
  if (m.step && f.t >= m.step.from && f.t < m.step.to && f.grounded) { const v = near < 1.05 ? 0 : Math.min(m.step.speed * (1 + (f.charge / 60) * 0.4), ((near - 0.95) / DT) * 0.5); f.vx = d.x * v; f.vz = d.z * v; } else if (f.grounded) slow(f, RULES.friction);
  if (f.move === 'slam' && f.t >= m.startup && !f.grounded) { f.vy = Math.min(f.vy, -17); f.vx = d.x * 2.4; f.vz = d.z * 2.4; }
  const power = 1 + (m.charge ? (f.charge / m.charge.max) * m.charge.bonus : 0), full = !!m.charge && f.charge >= m.charge.max * 0.9;
  if (f.t >= m.startup && f.t < hit) {
    const path = STRIKES[f.warrior][f.move!], a = path.rows[Math.max(0, f.t - path.from - 1)], b = path.rows[Math.min(path.rows.length - 1, f.t - path.from)], s = Math.sin(f.yaw), c = Math.cos(f.yaw);
    const at = (r: number[], o: number) => [f.x + r[o] * c + r[o + 2] * s, f.y + r[o + 1], f.z - r[o] * s + r[o + 2] * c] as const, a0 = at(a, 0), a1 = at(a, 3), b0 = at(b, 0), b1 = at(b, 3);
    for (const o of foes(w, f.team)) {
      if (f.hits.includes(o.id)) continue; const p = rewind(o.id, f.id) ?? o, lying = o.state === 'KNOCKDOWN', low = lying ? 0.2 : 0.3, top = lying ? 0.3 : RULES.bodyHeight - 0.18; if (lying && !m.low && f.move !== 'slam') continue;
      // The limb is tested where it was, where it is, and corner to corner between, so nothing fast slips through.
      const gap = Math.min(segmentDistance(...a0, ...a1, p.x, p.y + low, p.z, p.x, p.y + top, p.z), segmentDistance(...b0, ...b1, p.x, p.y + low, p.z, p.x, p.y + top, p.z), segmentDistance(...a1, ...b1, p.x, p.y + low, p.z, p.x, p.y + top, p.z)); if (gap > m.radius + RULES.bodyRadius) { if (gap < m.radius + RULES.bodyRadius + 0.7 && o.state === 'DODGE' && o.safe > 0) { f.hits.push(o.id); nearMiss(o, out); } continue; }
      f.hits.push(o.id); const r = strike(w, o, { by: f.id, team: f.team, damage: m.damage * power, element: WARRIORS[f.warrior].element, elemental: m.elemental, fromX: f.x, fromZ: f.z, knockback: m.knockback * (1 + (power - 1) * 0.5), lift: m.lift, stun: m.hitStun, poise: m.poise * power, blockDamage: m.blockDamage * power, heavy: ['l4', 'h1', 'up', 'spin', 'slam', 'rip'].includes(m.key), knockdown: m.knockdown || full, guardBreak: m.guardBreak || full, melee: true, low: m.low || m.key === 'slam', source: m.key, x: b1[0], y: b1[1], z: b1[2] }, out);
      if (r === 'hit' || r === 'blocked' || r === 'absorbed') f.landed = true; if (f.move === null) return;
    }
    if (f.t === m.startup + Math.floor(m.active / 2)) ahead(w, f, 1.7, m.damage * power * 1.4, out);
  }
  if (m.shock && f.t === hit - 1 && f.move !== 'slam') shock(w, f, m, power, out);
  if (f.t >= moveLength(m)) settleState(f);
}
/** The ground answers a stomp or a slam. */
function shock(w: World, f: Fighter, m: MoveSpec, power: number, out: GameEvent[]) {
  const s = m.shock!, d = facing(f), x = f.x + d.x * 0.6, z = f.z + d.z * 0.6; out.push({ type: 'boom', kind: 'shock', by: f.id, x, z, r: s.radius });
  for (const o of foes(w, f.team)) if (!f.hits.includes(o.id) && Math.hypot(o.x - x, o.z - z) < s.radius + 0.2) { f.hits.push(o.id); strike(w, o, { by: f.id, team: f.team, damage: s.damage * power, element: WARRIORS[f.warrior].element, elemental: 0.5, fromX: x, fromZ: z, knockback: 4, lift: 0, stun: 24, poise: 20, blockDamage: 12, heavy: false, groundOnly: true, low: true, source: 'shock', x: o.x, y: 0.4, z: o.z }, out); }
}

function integrate(w: World, f: Fighter, out: GameEvent[]) {
  if (gravityFree(f)) { /* a dash holds its height */ } else if (!f.grounded && f.stun !== 'held') f.vy -= RULES.gravity * DT * (f.vy < 0 && f.stun !== 'launched' ? 1.15 : 1);
  f.x += f.vx * DT; f.y += f.vy * DT; f.z += f.vz * DT; const pushed = f.stun === 'launched' && Math.hypot(f.vx, f.vz) > 7;
  if (settle(w, f, RULES.bodyRadius, f.team) && pushed) { ahead(w, { ...f, yaw: Math.atan2(f.vx, f.vz) }, 0.7, 30, out); f.vx *= -0.2; f.vz *= -0.2; }
  if (f.y > 0) { f.grounded = false; return; }
  const speed = -f.vy, was = f.grounded; f.y = 0; f.vy = 0; f.grounded = true; f.jumps = 0; if (was) return; out.push({ type: 'land', by: f.id, speed });
  if (f.move === 'slam') { const m = MOVES[f.warrior].slam; if (f.t >= m.startup - 2) shock(w, f, m, 1, out); f.t = Math.max(f.t, m.startup + m.active); f.vx = f.vz = 0; }
  else if (f.move === 'air') { setState(f, 'LAND', ACTION.land); f.vx *= 0.4; f.vz *= 0.4; } else if (f.state === 'JUMP' || f.state === 'FALL') setState(f, 'LAND', ACTION.land);
}
