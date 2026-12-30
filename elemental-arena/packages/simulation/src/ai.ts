import { abilityOf, MOVES, moveLength, RULES, SKILL, TEMPER, WARRIORS, ZONES, type Skill } from '@ea/config';
import { clamp } from '@ea/shared';
import { clearLine, flat, foes, random } from './space';
import { has } from './status';
import { BTN, type Brain, type Fighter, type Input, type World } from './types';
import { inZone } from './zones';

export const newBrain = (): Brain => ({ next: 0, plan: 'wait', until: 0, side: 1, answered: '', answer: 'none', answerAt: 0, comboRoll: 1, react: 20, alert: 0, guarding: false });
/** Buttons are pressed for one tick, then let go, exactly as a player would. */
const press = (f: Fighter, b: number) => (f.held & b ? 0 : b);

/**
 * Plays one fighter through the same `Input` a person sends. It sees only what is on screen: an attack is noticed
 * `react` ticks after it starts, never before, and what a player is about to press is never read.
 */
export function think(w: World, f: Fighter): Input {
  const b = w.brains[f.id], s = SKILL[f.bot ?? 'beginner'], out: Input = { seq: f.input.seq + 1, mx: 0, mz: 0, yaw: f.yaw, buttons: 0, lock: -1 }; if (!b || f.state === 'DEAD' || w.match.phase !== 'fight') return out;
  const target = foes(w, f.team).sort((p, q) => flat(p, f) - flat(q, f))[0]; if (!target) return out;
  const hidden = blinded(w, f, target), d = flat(f, target), dir = { x: (target.x - f.x) / (d || 1), z: (target.z - f.z) / (d || 1) }; out.yaw = Math.atan2(dir.x, dir.z); if (!hidden) out.lock = target.id;
  if (defend(w, f, target, b, s, d, dir, out)) return out;
  const hazard = danger(w, f, b); if (hazard) { out.mx = hazard.x; out.mz = hazard.z; if (hazard.urgent && f.grounded && random(w) < s.dodge * 0.4) out.buttons |= press(f, BTN.dodge); return out; }
  if (offend(w, f, target, b, s, d, hidden, out)) return out;
  walk(w, f, target, b, s, d, dir, out); return out;
}
function blinded(w: World, f: Fighter, t: Fighter) { const d = flat(f, t); return w.zones.some((z) => { const blind = ZONES[z.kind].blind; return blind !== undefined && d > blind && (inZone(z, t.x, t.z) || inZone(z, f.x, f.z)); }); }

/** One decision for each threat it notices, made once and then kept: block, parry, dodge, jump, or be too slow. */
function defend(w: World, f: Fighter, t: Fighter, b: Brain, s: Skill, d: number, dir: { x: number; z: number }, out: Input): boolean {
  const m = t.move ? MOVES[t.warrior][t.move] : null, reach = m ? 2.1 + (m.step ? ((m.step.to - m.step.from) * m.step.speed) / 60 : 0) : 0; let threat = '', lands = 0, low = false, unblockable = false;
  // Nobody can react to a jab, but once a combo is under way the next blow is no surprise.
  b.alert = m ? Math.min(90, b.alert + 1) : Math.max(0, b.alert - 1);
  if (m && d < reach && t.t < m.startup + m.active && (t.t + t.charge >= b.react || b.alert >= b.react)) { threat = `m${t.id}:${t.move}:${w.tick - t.t - t.charge}`; lands = w.tick + Math.max(0, m.startup - t.t); }
  if (t.cast >= 0) { const a = abilityOf(t.warrior, t.cast); if (d < Math.min(a.range + 0.5, 3.4) && t.t < a.release && t.t >= b.react) { threat = `c${t.id}:${w.tick - t.t}`; lands = w.tick + a.release - t.t; unblockable = a.id === 'infernoPunch'; } }
  for (const p of w.shots) { if (p.team === f.team || p.age < b.react * 0.6) continue; const dx = f.x - p.x, dz = f.z - p.z, v = Math.hypot(p.vx, p.vz), near = dx * p.vx + dz * p.vz, r = Math.hypot(dx, dz); if (near > 0 && Math.abs(dx * p.vz - dz * p.vx) / v < 1.2 && r / v < 0.45) { threat = `s${p.id}`; lands = w.tick + Math.round((r / v) * 60); } }
  for (const r of w.strikes) if (r.kind === 'ring' && r.team !== f.team && r.age > b.react * 0.5) { const front = 0.6 + (15 * r.age) / 60, far = flat(f, r); if (far > front && far - front < 3.2 && far < r.r) { threat = `r${r.id}`; lands = w.tick + Math.round(((far - front) / 15) * 60); low = true; } }
  if (threat && threat !== b.answered) {
    b.answered = threat; b.answerAt = lands; const roll = random(w), g = TEMPER[f.warrior].guard; b.react = s.react + Math.floor(random(w) * s.reactSpread);
    b.answer = low ? (roll < s.block + s.dodge ? 'jump' : 'none') : unblockable ? (roll < s.dodge * 2.4 ? 'dodge' : 'none') : roll < s.parry * g ? 'parry' : roll < s.parry + s.block * g ? 'block' : roll < s.parry + s.block * g + s.dodge ? 'dodge' : 'none';
    // Thunder Counter is an answer too.
    if (f.warrior === 'vidyut' && threat[0] === 'm' && f.cooldowns[3] === 0 && f.energy > 22 && random(w) < s.ability * 0.35) { out.buttons |= press(f, BTN.a4); return true; }
    if (f.warrior === 'varuna' && f.cooldowns[1] === 0 && f.energy > 26 && random(w) < s.ability * 0.3) { out.buttons |= press(f, BTN.a2); return true; }
    if (f.warrior === 'prithvi' && threat[0] === 's' && f.cooldowns[1] === 0 && f.energy > 24 && random(w) < s.ability * 0.4) { out.buttons |= press(f, BTN.a2); return true; }
  }
  if (!threat && w.tick > b.answerAt + 12) b.answer = 'none'; const left = b.answerAt - w.tick;
  if (b.answer === 'block' && left > -14) { out.buttons |= BTN.block; return true; }
  if (b.answer === 'parry') { if (left <= 6 && left > -8) { out.buttons |= BTN.block; return true; } if (left > 6) return true; }
  if (b.answer === 'dodge' && left <= 7 && left > -4) { const k = b.side; out.mx = -dir.z * k * 0.8 - dir.x * 0.5; out.mz = dir.x * k * 0.8 - dir.z * 0.5; out.buttons |= press(f, BTN.dodge); if (out.buttons) b.answer = 'none'; return true; }
  if (b.answer === 'jump' && left <= 9) { out.buttons |= press(f, BTN.jump); b.answer = 'none'; return true; }
  return false;
}
/** Leaves marked ground and burning floors. */
function danger(w: World, f: Fighter, b: Brain): { x: number; z: number; urgent: boolean } | null {
  let x = 0, z = 0, urgent = false; const away = (ox: number, oz: number, k: number) => { const dx = f.x - ox, dz = f.z - oz, l = Math.hypot(dx, dz) || 1; x += (l < 0.05 ? b.side : dx / l) * k; z += (dz / l) * k; };
  for (const s of w.strikes) if (s.team !== f.team && s.kind !== 'ring' && s.age > b.react && flat(f, s) < s.r + 0.8) { away(s.x, s.z, 1); if (s.delay - s.age < 26) urgent = true; }
  for (const o of w.zones) { const spec = ZONES[o.kind]; if ((o.team === f.team && !spec.everyone) || !(spec.damage || o.kind === 'vacuum' || o.kind === 'ice') || o.age < b.react || !inZone(o, f.x, f.z, 0.5)) continue; if (o.half) { const s = Math.sin(o.yaw), c = Math.cos(o.yaw), side = (f.x - o.x) * s + (f.z - o.z) * c >= 0 ? 1 : -1; x += s * side; z += c * side; } else away(o.x, o.z, 1); }
  const l = Math.hypot(x, z); if (l < 0.01) return null; const r = Math.hypot(f.x, f.z); if (r > 13) { x -= (f.x / r) * 0.8; z -= (f.z / r) * 0.8; } const n = Math.hypot(x, z) || 1; return { x: x / n, z: z / n, urgent };
}
interface Option { score: number; buttons: number; mx?: number; mz?: number }
/** Scores every attack that could work from here and takes the best, or, when unwise, just one of them. */
function offend(w: World, f: Fighter, t: Fighter, b: Brain, s: Skill, d: number, hidden: boolean, out: Input): boolean {
  const temper = TEMPER[f.warrior], m = f.move ? MOVES[f.warrior][f.move] : null;
  if (m) {
    // Mid-combo: decide once per blow whether to carry on.
    if (f.t === m.startup) b.comboRoll = random(w); if (f.t < m.chain - 6 || f.t > m.chain + 4) return true; const go = b.comboRoll < s.combo * (f.landed ? 1 : 0.35); if (!go) return true;
    if (f.landed && f.energy > 40 && b.comboRoll < s.ability * 0.35) { const i = [0, 1, 2, 3].find((k) => usable(f, k) && ['infernoPunch', 'cycloneKick', 'chainLightning', 'seismicSlam', 'aquaWhip', 'fireball'].includes(abilityOf(f.warrior, k).id)); if (i !== undefined) { out.buttons |= press(f, BTN.a1 << i); return true; } }
    if (m.next?.heavy && f.landed && b.comboRoll < 0.24 * temper.air) out.buttons |= press(f, BTN.heavy); else if (m.next?.light) out.buttons |= press(f, BTN.light); return true;
  }
  if (f.state === 'PARRY' && f.counter > 0) { if (random(w) < s.punish * 0.5) out.buttons |= press(f, BTN.light); return true; }
  if (f.cast >= 0 || f.state === 'STAGGER' || f.state === 'KNOCKDOWN' || f.state === 'RECOVERY' || f.state === 'DODGE') return true;
  if (!f.grounded) { if (d < 2 && random(w) < 0.2 * s.combo) out.buttons |= press(f, random(w) < 0.4 ? BTN.heavy : BTN.light); return false; }
  const open = t.state === 'STAGGER' || (t.move !== null && t.t > MOVES[t.warrior][t.move].startup + MOVES[t.warrior][t.move].active && t.t < moveLength(MOVES[t.warrior][t.move]) - 6) || (t.cast >= 0 && t.t > abilityOf(t.warrior, t.cast).release + 4);
  if (w.tick < b.next && !(open && t.t > b.react * 0.5 && random(w) < s.punish * 0.12)) return false; b.next = w.tick + Math.round(s.think * (0.7 + random(w) * 0.7));
  if (random(w) > s.drive * (open ? 1.5 : 1) || t.state === 'KNOCKDOWN' || (t.safe > 0 && t.state !== 'DODGE')) return false;
  const options: Option[] = [], guarded = t.guard > 0, line = clearLine(w, f.x, f.z, t.x, t.z), tired = f.stamina < 22;
  if (d < 1.75 && !tired) { options.push({ score: (guarded ? 4 : 7) * temper.melee, buttons: BTN.light }, { score: (guarded ? 6 : open ? 7.5 : 3.4) * temper.heavy, buttons: BTN.heavy }); if (guarded || random(w) < 0.3) options.push({ score: 4.6, buttons: BTN.heavy, mx: -Math.sin(f.yaw), mz: -Math.cos(f.yaw) }); }
  else if (d < 3.1 && !tired) options.push({ score: 3.4 * temper.melee, buttons: BTN.light }, { score: 2 * temper.air, buttons: BTN.jump, mx: Math.sin(out.yaw), mz: Math.cos(out.yaw) });
  if (!hidden) for (let i = 0; i < 4; i++) if (usable(f, i) && random(w) < s.ability) { const score = value(w, f, t, i, d, line, open, guarded); if (score > 0) options.push({ score: score * (['fireball', 'waterBlade', 'rockLaunch', 'windSlash', 'lightningSpear'].includes(abilityOf(f.warrior, i).id) ? temper.ranged : 1), buttons: BTN.a1 << i }); }
  if (f.ult >= RULES.ult.max && !hidden && d < abilityOf(f.warrior, 4).range && random(w) < s.ability) options.push({ score: open || has(t, 'root') ? 12 : 6.5, buttons: BTN.ult });
  if (!options.length) return false; const pick = random(w) < s.wisdom ? options.sort((p, q) => q.score - p.score)[0] : options[Math.floor(random(w) * options.length)]; out.buttons |= press(f, pick.buttons); if (pick.mx !== undefined) { out.mx = pick.mx; out.mz = pick.mz ?? 0; } return true;
}
const usable = (f: Fighter, i: number) => f.cooldowns[i] === 0 && f.energy >= abilityOf(f.warrior, i).energy;
/** How good an ability looks right now, including what it would do to the ground it lands on. */
function value(w: World, f: Fighter, t: Fighter, i: number, d: number, line: boolean, open: boolean, guarded: boolean): number {
  const a = abilityOf(f.warrior, i), hurt = 1 - f.hp / WARRIORS[f.warrior].stats.health, on = w.zones.filter((z) => inZone(z, t.x, t.z, 0.4) && !z.reacted), el = WARRIORS[f.warrior].element, combo = on.some((z) => { const e = ZONES[z.kind].element; return (e === 'water' && el === 'lightning') || (e === 'fire' && (el === 'wind' || el === 'earth')) || (e === 'earth' && el === 'fire'); }) ? 3.5 : 0;
  if (d > a.range && a.range > 0) return 0;
  switch (a.id) {
    case 'fireball': case 'waterBlade': case 'windSlash': return line && d > 3 ? 4.6 + combo : 0; case 'rockLaunch': case 'lightningSpear': return line && d > 3.6 ? 5 + combo + (open ? 2 : 0) : 0;
    case 'flameDash': return d > 2.4 && d < 5.5 ? 3.6 : 0; case 'infernoPunch': return d < 2.3 ? (guarded || open ? 9 : 5) : 0; case 'fireWall': return d > 2.5 && d < 6 ? 3.4 + hurt * 2 : 0;
    case 'tidalShield': return d < 4 ? 2.4 + hurt * 5 : 0; case 'aquaWhip': return line && d > 2.6 ? 5.4 + (open ? 2 : 0) : 0; case 'frozenGround': return d > 2 ? 4 + (has(t, 'wet') ? 4 : 0) : 0;
    case 'stoneWall': return d > 6 ? 1.4 : 0; case 'seismicSlam': return t.grounded && d < 5.6 ? 5.2 + combo : 0; case 'stoneArmor': return d < 5 && !has(f, 'stoneArmor') ? 3 + hurt * 4 : 0;
    case 'airStep': return d > 5 ? 2.4 : 0; case 'vacuumPull': return d > 2 ? 4 + combo : 0; case 'cycloneKick': return d < 2.2 ? 6 + (open ? 2 : 0) + combo : 0;
    case 'flashStep': return d > 4.5 ? 3 : d < 1.8 && hurt > 0.5 ? 2.5 : 0; case 'chainLightning': return line ? 5 + combo : 0; case 'thunderCounter': return 0; default: return 0;
  }
}
function walk(w: World, f: Fighter, t: Fighter, b: Brain, s: Skill, d: number, dir: { x: number; z: number }, out: Input) {
  if (w.tick >= b.until) { const temper = TEMPER[f.warrior], tired = f.stamina < 30, r = random(w); b.side = random(w) < 0.5 ? 1 : -1; b.plan = tired && d < 4 ? 'retreat' : d > temper.distance + 2.5 ? 'approach' : r < s.drive * 0.62 ? 'pressure' : r < 0.8 ? 'circle' : 'wait'; b.until = w.tick + 24 + Math.floor(random(w) * 46); b.guarding = random(w) < s.block * 1.5 * temper.guard; }
  // Waiting close to someone is done behind a guard.
  if ((b.plan === 'wait' || b.plan === 'retreat') && d < 3 && f.stamina > 20 && b.guarding) out.buttons |= BTN.block;
  const want = b.plan === 'pressure' ? 1.25 : TEMPER[f.warrior].distance; let fwd = 0, side = 0;
  if (b.plan === 'approach' || b.plan === 'pressure') { fwd = d > want ? 1 : 0; side = d < 5 ? b.side * 0.25 : 0; } else if (b.plan === 'retreat') { fwd = -1; side = b.side * 0.5; } else if (b.plan === 'circle') { fwd = clamp((d - want) * 0.6, -0.7, 0.8); side = b.side * 0.8; }
  // Walk around stone rather than into it.
  if (fwd > 0 && !clearLine(w, f.x, f.z, t.x, t.z)) side = b.side; const r = Math.hypot(f.x, f.z); let x = dir.x * fwd - dir.z * side, z = dir.z * fwd + dir.x * side; if (r > 13.5) { x -= (f.x / r) * 0.9; z -= (f.z / r) * 0.9; } const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } out.mx = x; out.mz = z; if (b.plan === 'approach' && d > 7 && f.stamina > 40) out.buttons |= BTN.sprint;
}
