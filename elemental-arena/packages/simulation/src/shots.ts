import { DT, RULES, WARRIORS } from '@ea/config';
import { strike } from './damage';
import { pushFromBar, segmentDistance } from './geometry';
import { byId } from './space';
import { apply } from './status';
import { damageProp, damageWall, shatter } from './strikes';
import type { GameEvent, Shot, World } from './types';
import { absorbs, addZone, inZone, meet } from './zones';

/** Moves every projectile and settles what it meets: people, stone, and other elements on the ground. */
export function stepShots(w: World, rewind: (id: number, by: number) => { x: number; y: number; z: number } | null, out: GameEvent[]) {
  const live: Shot[] = [];
  for (const s of w.shots) {
    s.age++; const px = s.x, py = s.y, pz = s.z; if (s.kind === 'rock') s.vy -= 7 * DT;
    if (s.curve) { const c = Math.cos(s.curve * DT), n = Math.sin(s.curve * DT), vx = s.vx; s.vx = vx * c + s.vz * n; s.vz = -vx * n + s.vz * c; }
    s.x += s.vx * DT; s.y += s.vy * DT; s.z += s.vz * DT; let ended = false, hit = false;
    for (const f of w.fighters) {
      if (f.team === s.team || f.state === 'DEAD' || s.hits.includes(f.id)) continue; const p = rewind(f.id, s.owner) ?? f;
      if (segmentDistance(px, py, pz, s.x, s.y, s.z, p.x, p.y + 0.3, p.z, p.x, p.y + RULES.bodyHeight - 0.2, p.z) > s.radius + RULES.bodyRadius) continue;
      s.hits.push(f.id); const sp = Math.hypot(s.vx, s.vz) || 1, heavy = s.kind === 'rock' || s.power > 1.2, r = strike(w, f, { by: s.owner, team: s.team, damage: s.damage, element: s.element, elemental: 0.5, fromX: s.x - (s.vx / sp) * 2, fromZ: s.z - (s.vz / sp) * 2, knockback: s.knockback, lift: 0, stun: heavy ? 32 : 20, poise: heavy ? 44 : 16, blockDamage: heavy ? 22 : 11, heavy, knockdown: s.kind === 'rock', source: s.kind, x: s.x, y: s.y, z: s.z }, out);
      if (r === 'miss' || r === 'dodged') continue; hit = true; if (r === 'hit') { const a = byId(w, s.owner), n = a ? WARRIORS[a.warrior].abilities[0].n : {}; if (s.kind === 'fireball') apply(f, 'burn', n.burn, 1, s.owner); if (s.kind === 'waterBlade') apply(f, 'wet', n.wet, 1, s.owner); if (s.kind === 'spear') apply(f, 'shock', n.shock, 1, s.owner); }
      if (s.kind !== 'windSlash') { ended = true; break; }
    }
    for (const z of w.zones) if (!s.met.includes(z.id) && s.y < 2.4 && inZone(z, s.x, s.z)) { s.met.push(z.id); meet(w, z, s.element, { id: s.owner, team: s.team }, s.x, s.z, out); }
    if (!ended) ended = stone(w, s, px, py, pz, out);
    if (s.y < 0.1 || s.age >= s.life) ended = true;
    if (ended) end(w, s, hit, out); else live.push(s);
  }
  w.shots = live;
}
/** Checks the whole path of the tick in short steps, because a spear crosses more than the thickness of a wall. */
function stone(w: World, s: Shot, px: number, py: number, pz: number, out: GameEvent[]): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(s.x - px, s.z - pz) / 0.25));
  for (let k = 1; k <= n; k++) {
    const x = px + ((s.x - px) * k) / n, y = py + ((s.y - py) * k) / n, z = pz + ((s.z - pz) * k) / n;
    const i = w.props.findIndex((p) => p.hp > 0 && y <= p.h && Math.hypot(x - p.x, z - p.z) <= p.r + s.radius * 0.7); if (i >= 0) { s.x = x; s.y = y; s.z = z; damageProp(w, i, s.damage * (s.kind === 'rock' ? 3 : 1.6), s.vx, s.vz, out); return true; }
    for (const b of w.walls) { if ((b.team === s.team && b.age < 10) || y > b.height || !pushFromBar(x, z, s.radius * 0.6, b)) continue; s.x = x; s.y = y; s.z = z; if (absorbs(s.element)) { b.charged = 90; out.push({ type: 'wall', id: b.id, what: 'absorb', x: b.x, z: b.z, yaw: b.yaw }, { type: 'reaction', id: 'grounded', name: 'Grounded', x: b.x, z: b.z, r: 1, by: b.owner }); } else damageWall(w, b.id, s.damage * (s.kind === 'rock' ? 2.4 : 1), out); return true; }
  }
  return false;
}
function end(w: World, s: Shot, hit: boolean, out: GameEvent[]) {
  out.push({ type: 'shotEnd', kind: s.kind, x: s.x, y: Math.max(0.1, s.y), z: s.z, hit, power: s.power }); const f = byId(w, s.owner); if (!f) return; const n = WARRIORS[f.warrior].abilities[0].n, who = { id: s.owner, team: s.team };
  if (s.kind === 'fireball') { const r = n.splashRadius * (s.power > 1.2 ? 1.35 : 1); for (const t of w.fighters) if (!s.hits.includes(t.id) && t.team !== s.team && Math.hypot(t.x - s.x, t.z - s.z) < r + 0.3 && Math.abs(t.y + 0.9 - s.y) < r) strike(w, t, { by: s.owner, team: s.team, damage: n.splash * s.power, element: 'fire', elemental: 1, fromX: s.x, fromZ: s.z, knockback: 3, lift: 0, stun: 14, poise: 10, blockDamage: 5, heavy: false, source: 'fireballSplash', x: t.x, y: t.y + 0.9, z: t.z }, out); shatter(w, s.x, s.z, r * 0.6, 14, out); addZone(w, 'flame', who, s.x, s.z, n.flame * (s.power > 1.2 ? 1.3 : 1), n.flameLife); }
  if (s.kind === 'waterBlade') addZone(w, 'pool', who, s.x, s.z, n.pool, n.poolLife);
  if (s.kind === 'rock') addZone(w, 'rubble', who, s.x, s.z, n.rubble, n.rubbleLife);
}
