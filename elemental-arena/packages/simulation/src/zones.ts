import { DT, REACTION_REST, reactionOf, RULES, ZONES, type Element, type ZoneKind } from '@ea/config';
import { strike } from './damage';
import { barSpace } from './geometry';
import { byId, flat } from './space';
import { apply } from './status';
import type { Fighter, GameEvent, World, Zone } from './types';

export function addZone(w: World, kind: ZoneKind, owner: { id: number; team: number }, x: number, z: number, r: number, life: number, o: Partial<Zone> = {}): Zone {
  const zone: Zone = { id: w.nextId++, kind, owner: owner.id, team: owner.team, x, z, r, half: 0, yaw: 0, age: 0, delay: 0, life: Math.round(life), vx: 0, vz: 0, reacted: false, big: false, ...o };
  // A few dozen patches are plenty; the oldest makes room.
  if (w.zones.length >= 48) w.zones.shift(); w.zones.push(zone); return zone;
}
export const inZone = (z: Zone, x: number, zz: number, margin = 0) => { if (!z.half) return Math.hypot(x - z.x, zz - z.z) < z.r + margin; const [u, v] = barSpace(x, zz, z); return Math.abs(u) < z.half + margin && Math.abs(v) < z.r + margin; };
const touching = (a: Zone, b: Zone) => { if (!a.half && !b.half) return Math.hypot(a.x - b.x, a.z - b.z) < (a.r + b.r) * 0.85; const bar = a.half ? a : b, disc = a.half ? b : a; if (disc.half) return inZone(bar, disc.x, disc.z, 0.6); const [u, v] = barSpace(disc.x, disc.z, bar); return Math.hypot(Math.max(0, Math.abs(u) - bar.half), Math.max(0, Math.abs(v) - bar.r)) < disc.r * 0.85; };
const resting = (w: World, x: number, z: number) => w.reactions.some((r) => Math.hypot(r.x - x, r.z - z) < 2.5);

/** Two elements meet at a zone. Returns true when something happened. `by` brought the second element and owns the result. */
export function meet(w: World, zone: Zone, element: Element, by: { id: number; team: number }, x: number, z: number, out: GameEvent[]): boolean {
  const own = ZONES[zone.kind].element; if (!own || zone.reacted || zone.age < zone.delay) return false; const r = reactionOf(own, element); if (!r || r.makes === 'absorb' || resting(w, x, z)) return false;
  zone.reacted = true; w.reactions.push({ x, z, left: REACTION_REST }); const f = byId(w, by.id); if (f) f.stats.reactions++;
  let radius = r.radius;
  if (r.makes === 'expand') { const flame = own === 'fire' ? zone : null; if (flame) { flame.r = flame.half ? flame.r * 1.7 : flame.r * r.radius; flame.half *= 1.25; flame.life += r.life; flame.big = true; radius = Math.max(flame.r, flame.half); } else { addZone(w, 'flame', by, x, z, 2.4, r.life, { reacted: true, big: true }); radius = 2.4; } }
  else { const cx = zone.half ? x : zone.x, cz = zone.half ? z : zone.z, drift = r.makes === 'mist' || r.makes === 'dust'; if (own !== 'fire' || r.makes !== 'steam' || !zone.half) zone.life = Math.min(zone.life, zone.age + 12); radius = Math.max(r.radius, zone.half ? 0 : zone.r); addZone(w, r.makes, by, cx, cz, radius, r.life, { reacted: true, vx: drift ? zone.vx * 0.3 + 0.35 : 0, vz: drift ? zone.vz * 0.3 + 0.2 : 0 }); }
  out.push({ type: 'reaction', id: r.id, name: r.name, x, z, r: radius, by: by.id });
  if (r.burst) for (const t of w.fighters) if (t.team !== by.team && Math.hypot(t.x - x, t.z - z) < radius + 0.4 && t.y < 1.6) strike(w, t, { by: by.id, team: by.team, damage: r.burst, element, elemental: 1, fromX: x, fromZ: z, knockback: 2.5, lift: 0, stun: 14, poise: 8, blockDamage: 6, heavy: false, source: r.id, x: t.x, y: t.y + 0.9, z: t.z }, out);
  return true;
}
/** Things a zone does to whoever stands in it, and what zones do to each other. */
export function stepZones(w: World, out: GameEvent[]) {
  for (const r of w.reactions) r.left--; w.reactions = w.reactions.filter((r) => r.left > 0);
  for (const z of w.zones) {
    z.age++; z.x += z.vx * DT; z.z += z.vz * DT; if (z.age < z.delay) continue; const spec = ZONES[z.kind], since = z.age - z.delay;
    if (z.kind === 'vacuum') drag(w, z);
    for (const f of w.fighters) {
      if (f.state === 'DEAD' || f.y > 1.1 && z.kind !== 'tornado' || !inZone(z, f.x, f.z, RULES.bodyRadius * 0.5)) continue; const hostile = f.team !== z.team || (spec.everyone ?? false);
      if (z.kind === 'updraft') { if (f.vy < 11 && f.state !== 'KNOCKDOWN' && (f.state === 'JUMP')) { f.vy = 11.5; f.grounded = false; } continue; }
      if (!hostile) continue;
      if (spec.slow) apply(f, 'slow', 6, spec.slow, z.owner); if (spec.status === 'wet') apply(f, 'wet', 90, 1, z.owner);
      if (spec.damage && since % spec.every === 1) { const team = f.team === z.team ? -9 : z.team; if (z.kind === 'tornado') continue; strike(w, f, { by: z.owner, team, damage: spec.damage, element: spec.element, elemental: 1, fromX: z.x, fromZ: z.z, knockback: 0, lift: 0, stun: 0, poise: 0, blockDamage: 0, heavy: false, source: z.kind, tick: true, x: f.x, y: f.y + 0.6, z: f.z }, out); if (f.hp > 0) { if (spec.status === 'burn') apply(f, 'burn', 90, 1, z.owner); if (spec.status === 'shock') apply(f, 'shock', 40, 1, z.owner); } }
    }
  }
  w.zones = w.zones.filter((z) => z.age < z.delay + z.life);
  for (let i = 0; i < w.zones.length; i++) for (let j = i + 1; j < w.zones.length; j++) { const a = w.zones[i], b = w.zones[j], ea = ZONES[a.kind].element, eb = ZONES[b.kind].element; if (!ea || !eb || ea === eb || a.reacted || b.reacted || !touching(a, b)) continue; const newer = a.age <= b.age ? a : b, older = newer === a ? b : a; if (older.age < 4) continue; if (meet(w, older, ZONES[newer.kind].element!, { id: newer.owner, team: newer.team }, (a.x + b.x) / 2, (a.z + b.z) / 2, out)) newer.reacted = true; }
}
function drag(w: World, z: Zone) { for (const f of w.fighters) { if (f.team === z.team || f.state === 'DEAD' || f.safe > 0) continue; const d = flat(f, z); if (d > z.r || d < 0.3) continue; const k = 7.5 * (0.45 + 0.55 * (1 - d / z.r)) * DT * (f.state === 'BLOCK' ? 0.5 : 1) * share(f); f.x += ((z.x - f.x) / d) * Math.min(k, d); f.z += ((z.z - f.z) / d) * Math.min(k, d); } }
const share = (f: Fighter) => RULES.control.share[Math.min(Math.max(0, f.control.count - 1), 3)];
/** Lightning fired at a stone wall is swallowed by it. */
export const absorbs = (element: Element) => element === 'lightning';
