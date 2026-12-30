import { WARRIORS, type Element } from '@ea/config';
import { control, stun, strike, type Blow } from './damage';
import { byId } from './space';
import { apply, has } from './status';
import type { Fighter, GameEvent, Strike, World } from './types';
import { addZone, meet } from './zones';

export function addStrike(w: World, kind: Strike['kind'], owner: { id: number; team: number }, x: number, z: number, r: number, delay: number, out: GameEvent[]) { const s: Strike = { id: w.nextId++, kind, owner: owner.id, team: owner.team, x, z, r, delay: Math.round(delay), age: 0, hits: [] }; w.strikes.push(s); if (delay > 0) out.push({ type: 'warn', strike: { ...s } }); return s; }
const ELEMENT: Record<Strike['kind'], Element> = { phoenix: 'fire', prison: 'water', prisonBurst: 'water', pillar: 'earth', quake: 'earth', ring: 'earth', bolt: 'lightning', lastBolt: 'lightning', tornadoBurst: 'wind', geyser: 'fire', vacuumPop: 'wind' };

/** Announced blows count down, then land on whoever did not move. */
export function stepStrikes(w: World, out: GameEvent[]) {
  for (const s of [...w.strikes]) {
    s.age++;
    if (s.kind === 'ring') { ring(w, s, out); continue; }
    if (s.age < s.delay) continue; w.strikes = w.strikes.filter((o) => o !== s); land(w, s, out);
  }
}
const blow = (s: Strike, f: Fighter, o: Partial<Blow> & Pick<Blow, 'damage'>): Blow => ({ by: s.owner, team: s.team, element: ELEMENT[s.kind], elemental: 0.6, fromX: s.x, fromZ: s.z, knockback: 6, lift: 0, stun: 30, poise: 60, blockDamage: 34, heavy: true, source: s.kind, x: f.x, y: f.y + 0.9, z: f.z, ...o });
function land(w: World, s: Strike, out: GameEvent[]) {
  const owner = byId(w, s.owner), who = { id: s.owner, team: s.team }, inside = w.fighters.filter((f) => f.team !== s.team && f.state !== 'DEAD' && Math.hypot(f.x - s.x, f.z - s.z) < s.r + 0.25), n = owner ? WARRIORS[owner.warrior].ultimate.n : {};
  out.push({ type: 'boom', kind: s.kind, by: s.owner, x: s.x, z: s.z, r: s.r });
  for (const z of w.zones) if (Math.hypot(z.x - s.x, z.z - s.z) < s.r + (z.half || z.r) * 0.5) meet(w, z, ELEMENT[s.kind], who, z.x, z.z, out);
  switch (s.kind) {
    case 'phoenix': for (const f of inside) { strike(w, f, blow(s, f, { damage: n.damage, knockback: n.knockback, knockdown: true }), out); apply(f, 'burn', 180, 1, s.owner); } addZone(w, 'flame', who, s.x, s.z, s.r * 0.82, n.flameLife, { big: true }); shatter(w, s.x, s.z, s.r, 60, out); break;
    case 'prison':
      for (const f of inside) { if (f.y > 3) continue; const hit = strike(w, f, blow(s, f, { damage: n.damage, knockback: 0, unblockable: true }), out); if (hit !== 'hit' || (f.state as string) === 'DEAD') continue; const hold = control(f, n.hold); if (hold > 0) { stun(f, 'held', hold); apply(f, 'held', hold, 1, s.owner); f.grounded = false; f.vx = f.vz = 0; f.vy = 3; } apply(f, 'wet', 300, 1, s.owner); }
      addStrike(w, 'prisonBurst', who, s.x, s.z, n.waveRadius, n.hold - 4, out); break;
    case 'prisonBurst': for (const f of inside) { const near = !!has(f, 'held') || Math.hypot(f.x - s.x, f.z - s.z) < 5; strike(w, f, blow(s, f, { damage: near ? n.burst : n.burst * 0.5, knockback: n.knockback, knockdown: true }), out); } addZone(w, 'pool', who, s.x, s.z, 4.2, 360); break;
    case 'pillar': for (const f of inside) strike(w, f, blow(s, f, { damage: n.damage, knockback: 2.4, lift: n.lift, poise: 30, blockDamage: 14 }), out); addZone(w, 'rubble', who, s.x, s.z, 1.5, 240); break;
    case 'quake': for (const f of inside) strike(w, f, blow(s, f, { damage: n.quakeDamage, knockback: 7, knockdown: true, groundOnly: true, low: true }), out); shatter(w, s.x, s.z, s.r, 90, out); break;
    case 'bolt': for (const f of inside) { strike(w, f, blow(s, f, { damage: n.damage, knockback: 1.5, stun: 20, poise: 24, blockDamage: 12, heavy: false }), out); apply(f, 'shock', 60, 1, s.owner); } break;
    case 'lastBolt': for (const f of inside) strike(w, f, blow(s, f, { damage: n.lastDamage, knockback: 9, knockdown: true }), out); shatter(w, s.x, s.z, s.r * 0.6, 60, out); break;
    case 'tornadoBurst': for (const f of inside) strike(w, f, blow(s, f, { damage: n.burst, knockback: 11, lift: 6.5 }), out); break;
    case 'vacuumPop': { const a = owner ? WARRIORS[owner.warrior].abilities[2].n : { pop: 9 }; for (const f of inside) strike(w, f, blow(s, f, { damage: a.pop, knockback: 3, lift: 5.6, poise: 20, blockDamage: 12, heavy: false }), out); break; }
    case 'geyser': for (const f of w.fighters) if (f.state !== 'DEAD' && Math.hypot(f.x - s.x, f.z - s.z) < s.r + 0.2) { strike(w, f, blow(s, f, { damage: 12, knockback: 5, lift: 7, by: -1, team: -9 }), out); apply(f, 'burn', 120, 1, -1); } break;
    default: break;
  }
}
/** The seismic ring runs outward along the ground. Anyone in the air is missed. */
function ring(w: World, s: Strike, out: GameEvent[]) {
  const owner = byId(w, s.owner), n = owner ? WARRIORS[owner.warrior].abilities[2].n : null; if (!n) { w.strikes = w.strikes.filter((o) => o !== s); return; } const front = 0.6 + (n.speed * s.age) / 60, back = Math.max(0, front - 0.9);
  for (const f of w.fighters) { if (f.team === s.team || f.state === 'DEAD' || s.hits.includes(f.id)) continue; const d = Math.hypot(f.x - s.x, f.z - s.z); if (d > front + 0.3 || d < back - 0.3) continue; if (f.y > 0.35) continue; s.hits.push(f.id); strike(w, f, blow(s, f, { damage: n.damage, knockback: 4.5, lift: n.lift, blockDamage: 22, poise: 40 }), out); }
  for (const z of w.zones) if (Math.abs(Math.hypot(z.x - s.x, z.z - s.z) - front) < z.r * 0.6) meet(w, z, 'earth', { id: s.owner, team: s.team }, z.x, z.z, out);
  if (front >= s.r) { w.strikes = w.strikes.filter((o) => o !== s); shatter(w, s.x, s.z, s.r, 40, out); }
}
/** Damages everything breakable within reach. */
export function shatter(w: World, x: number, z: number, r: number, damage: number, out: GameEvent[]) { w.props.forEach((p, i) => { if (p.hp > 0 && p.breakable && Math.hypot(p.x - x, p.z - z) < r + p.r) damageProp(w, i, damage, p.x - x, p.z - z, out); }); }
export function damageProp(w: World, i: number, damage: number, dx: number, dz: number, out: GameEvent[]) { const p = w.props[i]; if (!p.breakable || p.hp <= 0) return; p.hp -= damage; if (p.hp > 0) out.push({ type: 'propHit', index: i, x: p.x, z: p.z }); else { p.hp = 0; const d = Math.hypot(dx, dz) || 1; out.push({ type: 'propBreak', index: i, kind: p.kind, x: p.x, z: p.z, dx: dx / d, dz: dz / d }); } }
export function damageWall(w: World, id: number, damage: number, out: GameEvent[]) { const b = w.walls.find((o) => o.id === id); if (!b) return; b.hp -= damage; const gone = b.hp <= 0; out.push({ type: 'wall', id, what: gone ? 'break' : 'hit', x: b.x, z: b.z, yaw: b.yaw }); if (gone) w.walls = w.walls.filter((o) => o !== b); }
