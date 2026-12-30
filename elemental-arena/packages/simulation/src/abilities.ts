import { abilityOf, ARENAS, HANDS, RULES, WARRIORS, type AbilitySpec } from '@ea/config';
import { clamp, wrapAngle } from '@ea/shared';
import { control, strike, type Blow } from './damage';
import { byId, chooseTarget, clearLine, facing, flat, foes, settle } from './space';
import { apply } from './status';
import { addStrike, damageProp, damageWall, shatter } from './strikes';
import type { Fighter, GameEvent, Shot, World } from './types';
import { addZone, meet } from './zones';

const blow = (f: Fighter, to: Fighter, o: Partial<Blow> & Pick<Blow, 'damage' | 'source'>): Blow => ({ by: f.id, team: f.team, element: WARRIORS[f.warrior].element, elemental: 0.5, fromX: f.x, fromZ: f.z, knockback: 3, lift: 0, stun: 22, poise: 20, blockDamage: 14, heavy: false, x: to.x, y: to.y + 1.1, z: to.z, ...o });
/** Ability point on the floor: where the locked opponent stands, or straight ahead, inside the arena and within reach. */
function aim(w: World, f: Fighter, reach: number, fallback: number) {
  const t = chooseTarget(w, f, reach + 3), d = facing(f); let x = t ? t.x : f.x + d.x * fallback, z = t ? t.z : f.z + d.z * fallback; const far = Math.hypot(x - f.x, z - f.z); if (far > reach) { x = f.x + ((x - f.x) / far) * reach; z = f.z + ((z - f.z) / far) * reach; }
  const edge = ARENAS[w.arena].radius - 0.5, r = Math.hypot(x, z); if (r > edge) { x *= edge / r; z *= edge / r; } return { x, z, target: t };
}
/** Where the throwing hand is at the moment of release, read from the animation itself. */
function palm(f: Fighter, slot: number) { const h = HANDS[f.warrior][slot], s = Math.sin(f.yaw), c = Math.cos(f.yaw), [x, y, z] = h; return { x: f.x + x * c + z * s, y: f.y + y, z: f.z - x * s + z * c }; }
function shoot(w: World, f: Fighter, kind: Shot['kind'], a: AbilitySpec, power: number, o: Partial<Shot> = {}): Shot {
  const n = a.n, p = palm(f, f.cast), t = chooseTarget(w, f, a.range + 6), d = facing(f); let dx = d.x, dy = 0, dz = d.z;
  if (t) { dx = t.x - p.x; dy = t.y + 1.05 - p.y; dz = t.z - p.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy = clamp(dy / l, -0.5, 0.5); dz /= l; }
  const s: Shot = { id: w.nextId++, kind, element: WARRIORS[f.warrior].element, owner: f.id, team: f.team, x: p.x, y: p.y, z: p.z, vx: dx * n.speed, vy: dy * n.speed, vz: dz * n.speed, radius: n.radius, age: 0, life: n.life, damage: n.damage * power, knockback: n.knockback ?? 3, hits: [], power, curve: 0, met: [], ...o }; w.shots.push(s); return s;
}
/** Spends full heat for a stronger ability. */
function heat(f: Fighter): number { const p = WARRIORS[f.warrior].passive; if (p.id !== 'burningSpirit' || f.spirit < p.n.max) return 1; f.spirit = 0; return 1 + p.n.bonus; }

/** The moment an ability takes effect. */
export function release(w: World, f: Fighter, out: GameEvent[]) {
  const a = abilityOf(f.warrior, f.cast), n = a.n, d = facing(f); let at = { x: f.x, z: f.z };
  switch (a.id) {
    case 'fireball': shoot(w, f, 'fireball', a, heat(f)); break;
    case 'flameDash': case 'airStep': f.hits = []; break;
    case 'infernoPunch': { const k = heat(f); out.push({ type: 'boom', kind: 'infernoPunch', by: f.id, x: f.x + d.x * 1.3, z: f.z + d.z * 1.3, r: n.range * 0.7 }); for (const t of foes(w, f.team)) { const r = flat(f, t); if (r > n.range || Math.abs(t.y - f.y) > 1.8 || (r > 0.7 && Math.abs(wrapAngle(Math.atan2(t.x - f.x, t.z - f.z) - f.yaw)) > n.arc)) continue; strike(w, t, blow(f, t, { damage: n.damage * k, knockback: n.knockback, stun: 36, poise: 70, heavy: true, melee: true, guardBreak: true, knockdown: true, source: a.id, hitStop: 11 }), out); apply(t, 'burn', 120, 1, f.id); } ahead(w, f, n.range, 40, out); break; }
    case 'fireWall': { at = { x: f.x + d.x * n.ahead, z: f.z + d.z * n.ahead }; addZone(w, 'fireWall', f, at.x, at.z, n.thick, n.life, { half: n.half, yaw: f.yaw, delay: 8 }); break; }
    case 'phoenixInferno': at = aim(w, f, n.reach, 7); addStrike(w, 'phoenix', f, at.x, at.z, n.radius, n.delay, out); break;

    case 'waterBlade': { const s = shoot(w, f, 'waterBlade', a, 1), side = f.id % 2 ? 1 : -1, t = chooseTarget(w, f, a.range), r = t ? flat(f, t) : 8, bend = n.curve * side, lead = clamp((bend * (r / n.speed)) / 2, -0.7, 0.7), c = Math.cos(-lead), k = Math.sin(-lead), vx = s.vx; s.vx = vx * c + s.vz * k; s.vz = -vx * k + s.vz * c; s.curve = bend; break; }
    case 'tidalShield': apply(f, 'shield', n.life, n.absorb, f.id); break;
    case 'aquaWhip': {
      let caught: Fighter | null = null, best = n.range; for (const t of foes(w, f.team)) { const dx = t.x - f.x, dz = t.z - f.z, u = dx * d.x + dz * d.z, v = Math.abs(dx * d.z - dz * d.x); if (u > 0 && u < best && v < n.width + RULES.bodyRadius && Math.abs(t.y - f.y) < 1.6 && clearLine(w, f.x, f.z, t.x, t.z)) { best = u; caught = t; } }
      at = { x: f.x + d.x * best, z: f.z + d.z * best }; out.push({ type: 'whip', by: f.id, to: caught?.id ?? -1, ...at });
      if (caught) { const r = strike(w, caught, blow(f, caught, { damage: n.damage, knockback: 0, stun: control(caught, n.stun), source: a.id }), out); if (r === 'hit' && caught.hp > 0) { const dist = flat(f, caught), go = Math.max(0, dist - n.pull); apply(caught, 'wet', n.wet, 1, f.id); if (caught.stun !== null) { caught.vx = -d.x * go * 6.2; caught.vz = -d.z * go * 6.2; } } }
      for (const z of w.zones) if (Math.abs((z.x - f.x) * d.z - (z.z - f.z) * d.x) < z.r + 0.4 && (z.x - f.x) * d.x + (z.z - f.z) * d.z > 0 && flat(f, z) < n.range) meet(w, z, 'water', f, z.x, z.z, out); break;
    }
    case 'frozenGround': { at = aim(w, f, n.reach, 4.5); addZone(w, 'ice', f, at.x, at.z, n.radius, n.life); for (const t of foes(w, f.team)) if (Math.hypot(t.x - at.x, t.z - at.z) < n.radius && t.y < 0.6) { const wet = t.statuses.some((s) => s.id === 'wet'); strike(w, t, blow(f, t, { damage: n.damage, knockback: 0, stun: 14, source: a.id, fromX: at.x, fromZ: at.z }), out); if (wet && t.hp > 0) apply(t, 'root', control(t, n.root), 1, f.id); } break; }
    case 'tidalPrison': at = aim(w, f, n.reach, 6); addStrike(w, 'prison', f, at.x, at.z, n.radius, n.delay, out); break;

    case 'rockLaunch': { const s = shoot(w, f, 'rock', a, 1, { knockback: n.knockback }), t = chooseTarget(w, f, a.range + 6), r = t ? flat(f, t) : 9, time = r / n.speed; s.vy = ((t ? t.y + 1 : 0.6) - s.y) / Math.max(0.2, time) + 0.5 * n.gravity * time; s.vy = clamp(s.vy, -8, 7); break; }
    case 'stoneWall': { at = { x: f.x + d.x * n.ahead, z: f.z + d.z * n.ahead }; w.walls = w.walls.filter((b) => b.owner !== f.id); const id = w.nextId++; w.walls.push({ id, owner: f.id, team: f.team, x: at.x, z: at.z, yaw: f.yaw, half: n.half, thick: n.thick, height: n.height, hp: n.health, age: 0, life: n.life, charged: 0 }); out.push({ type: 'wall', id, what: 'rise', x: at.x, z: at.z, yaw: f.yaw }); for (const t of w.fighters) settle(w, t, RULES.bodyRadius, -1); break; }
    case 'seismicSlam': addStrike(w, 'ring', f, f.x, f.z, n.radius, 0, out); out.push({ type: 'boom', kind: 'ring', by: f.id, x: f.x, z: f.z, r: n.radius }); addZone(w, 'rubble', f, f.x + d.x, f.z + d.z, n.rubble, n.rubbleLife); break;
    case 'stoneArmor': apply(f, 'stoneArmor', n.life, n.resist, f.id); break;
    case 'mountainBreaker': { at = aim(w, f, n.count * n.gap, 9); const yaw = Math.atan2(at.x - f.x, at.z - f.z) || f.yaw, e = { x: Math.sin(yaw), z: Math.cos(yaw) }; for (let i = 0; i < n.count; i++) { const r = 1.6 + i * n.gap, x = f.x + e.x * r, z = f.z + e.z * r; if (Math.hypot(x, z) < ARENAS[w.arena].radius + 0.5) addStrike(w, 'pillar', f, x, z, n.radius, n.first + i * n.every, out); } addStrike(w, 'quake', f, at.x, at.z, n.quakeRadius, n.first + n.count * n.every + n.quakeDelay, out); break; }

    case 'windSlash': shoot(w, f, 'windSlash', a, 1); break;
    case 'vacuumPull': { at = aim(w, f, n.reach, 5); addZone(w, 'vacuum', f, at.x, at.z, n.radius, n.life); for (const t of foes(w, f.team)) if (Math.hypot(t.x - at.x, t.z - at.z) < n.radius) control(t, 1); addStrike(w, 'vacuumPop', f, at.x, at.z, n.popRadius, n.life, out); break; }
    case 'cycloneKick': f.vy = Math.max(f.vy, 4.6); f.grounded = false; break;
    case 'celestialTornado': at = { x: f.x + d.x * 2.4, z: f.z + d.z * 2.4 }; addZone(w, 'tornado', f, at.x, at.z, n.radius, n.life); break;

    case 'lightningSpear': shoot(w, f, 'spear', a, 1); break;
    case 'flashStep': { const l = Math.hypot(f.dx, f.dz) || 1; blink(w, f, f.dx / l, f.dz / l, n.distance, out); break; }
    case 'chainLightning': {
      const hit: number[] = [], first = chooseTarget(w, f, n.range, f.yaw, n.arc); let from: { x: number; z: number } = f, next = first && flat(f, first) <= n.range && clearLine(w, f.x, f.z, first.x, first.z) ? first : null, damage = n.damage;
      while (next && hit.length < n.links) { hit.push(next.id); const t: Fighter = next; strike(w, t, blow(f, t, { damage, knockback: 2, stun: n.stun, fromX: from.x, fromZ: from.z, source: a.id }), out); for (const z of w.zones) if (flat(z, t) < z.r) meet(w, z, 'lightning', f, z.x, z.z, out); damage *= n.falloff; from = t; next = foes(w, f.team).filter((o) => !hit.includes(o.id) && flat(o, t) < n.jump && clearLine(w, t.x, t.z, o.x, o.z)).sort((p, q) => flat(p, t) - flat(q, t))[0] ?? null; }
      out.push({ type: 'chain', from: f.id, to: hit }); break;
    }
    case 'thunderJudgement': { at = aim(w, f, n.reach, 6); for (let i = 0; i < n.count; i++) { const k = i * 2.4, r = i === 0 ? 0 : 1.3 + (i % 3) * 1.1; addStrike(w, 'bolt', f, at.x + Math.sin(k) * r, at.z + Math.cos(k) * r, n.radius, n.delay + i * n.every, out); } addStrike(w, 'lastBolt', f, at.x, at.z, n.lastRadius, n.delay + n.count * n.every + n.lastDelay, out); break; }
    default: break;
  }
  out.push({ type: 'release', by: f.id, slot: f.cast, x: at.x, z: at.z });
}
/** Moves in small steps so a teleport can never end inside, or on the far side of, something solid. */
function blink(w: World, f: Fighter, dx: number, dz: number, distance: number, out: GameEvent[]) {
  const from = { x: f.x, z: f.z }, p = { x: f.x, y: f.y, z: f.z }; for (let i = 0; i < 24; i++) { const nx = p.x + (dx * distance) / 24, nz = p.z + (dz * distance) / 24, q = { x: nx, y: f.y, z: nz }; if (settle(w, q, RULES.bodyRadius, f.team) && Math.hypot(q.x - nx, q.z - nz) > 0.12) break; p.x = q.x; p.z = q.z; }
  f.x = p.x; f.z = p.z; f.vx = f.vz = 0; f.safe = Math.max(f.safe, 8); out.push({ type: 'blink', by: f.id, ...from, tx: p.x, tz: p.z });
}
/** Whatever an ability keeps doing while it lasts. */
export function during(w: World, f: Fighter, out: GameEvent[]) {
  const a = abilityOf(f.warrior, f.cast), n = a.n, t = f.t;
  if (a.id === 'infernoPunch' && t > a.release - 7 && t < a.release) { const d = facing(f); f.vx = d.x * n.step; f.vz = d.z * n.step; }
  if ((a.id === 'flameDash' || a.id === 'airStep') && t >= a.release && t < n.until) {
    f.vx = f.dx * n.speed; f.vz = f.dz * n.speed; f.vy = Math.max(0, f.vy * 0.5); if (a.id === 'airStep' && t >= n.safeFrom && t <= n.safeTo) f.safe = Math.max(f.safe, 1);
    if (a.id === 'flameDash') { if ((t - a.release) % n.trailEvery === 0) addZone(w, 'flame', f, f.x, f.z, n.trailRadius, n.trailLife); for (const o of foes(w, f.team)) if (!f.hits.includes(o.id) && flat(f, o) < 1.1 && Math.abs(o.y - f.y) < 1.4) { f.hits.push(o.id); f.landed = true; strike(w, o, blow(f, o, { damage: n.damage, knockback: 4, stun: 24, melee: true, source: a.id }), out); } }
  }
  if ((a.id === 'flameDash' || a.id === 'airStep') && t === n.until) { f.vx *= 0.3; f.vz *= 0.3; }
  if (a.id === 'cycloneKick' && t >= a.release && t <= n.until) {
    const go = facing(f); f.vx = go.x * n.speed; f.vz = go.z * n.speed; f.vy = Math.max(f.vy, t < n.until - 8 ? 0.35 : -2); const k = t - a.release;
    if (k % n.every === 0) { const last = t + n.every > n.until; for (const o of foes(w, f.team)) if (flat(f, o) < n.radius + RULES.bodyRadius && Math.abs(o.y - f.y) < 1.9) { f.landed = true; strike(w, o, blow(f, o, { damage: last ? n.last : n.damage, knockback: last ? 9 : 2.2, lift: last ? 5 : n.lift, stun: 18, poise: 12, blockDamage: 6, melee: true, source: a.id, hitStop: 2, knockdown: last }), out); } ahead(w, f, n.radius, 12, out); for (const z of w.zones) if (flat(f, z) < z.r + 1) meet(w, z, 'wind', f, z.x, z.z, out); }
  }
}
/** Celestial Tornado: walks after the nearest enemy, lifts whoever it reaches, and bursts when it dies down. */
export function stepTornados(w: World, out: GameEvent[]) {
  for (const z of w.zones) {
    if (z.kind !== 'tornado') continue; const f = byId(w, z.owner); if (!f) continue; const n = WARRIORS[f.warrior].ultimate.n, near = foes(w, z.team).sort((a, b) => flat(a, z) - flat(b, z))[0];
    if (near) { const d = flat(near, z) || 1; z.vx += ((near.x - z.x) / d) * 0.12; z.vz += ((near.z - z.z) / d) * 0.12; const v = Math.hypot(z.vx, z.vz); if (v > n.speed) { z.vx *= n.speed / v; z.vz *= n.speed / v; } } const edge = ARENAS[w.arena].radius - 0.5, r = Math.hypot(z.x, z.z); if (r > edge) { z.x *= edge / r; z.z *= edge / r; }
    if (z.age % n.every === 1) { for (const t of foes(w, z.team)) if (flat(t, z) < z.r && t.y < 5 && t.safe <= 0) { t.juggle = Math.min(t.juggle, 1); strike(w, t, blow(f, t, { damage: n.damage, knockback: -1.5, lift: n.lift, stun: 30, poise: 14, blockDamage: 9, fromX: z.x, fromZ: z.z, source: 'celestialTornado', hitStop: 1 }), out); } shatter(w, z.x, z.z, z.r * 0.7, 12, out); }
    if (z.age === z.life - 1) addStrike(w, 'tornadoBurst', f, z.x, z.z, n.burstRadius, 1, out);
  }
}
/** Breaks what stands in front of a heavy blow. */
export function ahead(w: World, f: Fighter, reach: number, damage: number, out: GameEvent[]) {
  const d = facing(f); w.props.forEach((p, i) => { const dx = p.x - f.x, dz = p.z - f.z, r = Math.hypot(dx, dz); if (p.hp > 0 && r < reach + p.r && (dx * d.x + dz * d.z) / (r || 1) > 0.5) damageProp(w, i, damage, d.x, d.z, out); });
  for (const b of [...w.walls]) if (b.team !== f.team && Math.hypot(b.x - f.x, b.z - f.z) < reach + 1.2) damageWall(w, b.id, damage, out);
}
export const gravityFree = (f: Fighter) => f.cast >= 0 && ['airStep', 'flameDash'].includes(abilityOf(f.warrior, f.cast).id) && f.t < abilityOf(f.warrior, f.cast).n.until;

