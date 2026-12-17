import type { Fighter } from './Fighter';
import type { PhysicsController } from './PhysicsController';
import { clamp } from './math';
import type { CombatEvent, HitShape, Projectile, Vec3 } from './types';

/** Finds who hit whom. Fighters decide what a hit does to them; this decides whether it landed. */
export class CombatSystem {
  readonly projectiles: Projectile[] = [];
  private nextId = 1;

  constructor(private readonly physics: PhysicsController) {}
  reset() { this.projectiles.length = 0; }

  save(fighters: readonly Fighter[]) {
    return { nextId: this.nextId, flying: this.projectiles.map((p) => {
      const moves = Object.values(fighters[p.owner].definition.moves), move = moves.find((m) => m.projectiles?.includes(p.spec))!;
      return { id: p.id, owner: p.owner, move: move.id, n: move.projectiles!.indexOf(p.spec), position: { ...p.position }, yaw: p.yaw, age: p.age };
    }) };
  }
  load(d: ReturnType<CombatSystem['save']>, fighters: readonly Fighter[]) {
    this.nextId = d.nextId;
    this.projectiles.splice(0, Infinity, ...d.flying.map(({ move, n, ...p }) => { const spec = fighters[p.owner].definition.moves[move].projectiles![n]; return { ...p, position: { ...p.position }, spec, kind: spec.kind }; }));
  }

  resolve(fighters: readonly Fighter[], events: CombatEvent[], dt: number) {
    // Gather first, apply second: two punches that land on the same tick trade, whoever is player one.
    const landed: (() => void)[] = [];
    for (const a of fighters) {
      const m = a.move;
      if (!m || a.state.combat.action !== 'attack' || a.state.combat.frozen) continue;
      const t = a.moveTicks;
      m.hits.forEach((hit, i) => {
        if (t < hit.from || t >= hit.to || a.spent.has(i)) return;
        for (const b of fighters) {
          if (b === a) continue;
          const at = touch(a, b, hit.shape);
          if (at) landed.push(() => {
            // Invulnerable targets do not use up the hit, so a late strike can still catch the end of a dodge.
            if (b.receive(hit, a, a.state.position, at, events) !== 'ignored') { a.spent.add(i); a.connected(); }
          });
        }
      });
      for (const p of m.projectiles ?? []) if (t === p.at) {
        const s = a.state, yaw = s.yaw + (p.angle * Math.PI) / 180, r = a.definition.body.radius + 0.3;
        const position = { x: s.position.x + Math.sin(yaw) * r, y: s.position.y + p.height, z: s.position.z + Math.cos(yaw) * r };
        this.projectiles.push({ id: this.nextId++, kind: p.kind, owner: a.index, position, yaw, age: 0, spec: p });
        events.push({ type: 'shoot', fighter: a.index, position: { ...position }, kind: p.kind });
      }
    }
    landed.forEach((f) => f());
    this.fly(fighters, events, dt);
  }

  private fly(fighters: readonly Fighter[], events: CombatEvent[], dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i], owner = fighters[p.owner];
      if (owner.state.combat.frozen) continue;
      const step = p.spec.speed * dt, dir = { x: Math.sin(p.yaw), y: 0, z: Math.cos(p.yaw) };
      let gone = ++p.age > p.spec.life || this.physics.raycast(p.position, dir, step + p.spec.radius) < step + p.spec.radius;
      p.position.x += dir.x * step; p.position.z += dir.z * step;
      for (const b of fighters) {
        if (gone || b === owner) continue;
        const f = b.state.position, body = b.definition.body, low = p.position.y - p.spec.height + p.spec.low, high = p.position.y + p.spec.radius;
        if (Math.hypot(f.x - p.position.x, f.z - p.position.z) > p.spec.radius + body.radius || high < f.y || low > f.y + body.height) continue;
        gone = b.receive(p.spec.hit, owner, { x: p.position.x - dir.x, y: p.position.y, z: p.position.z - dir.z }, { ...p.position }, events) !== 'ignored';
      }
      if (gone) { events.push({ type: 'fizzle', position: { ...p.position }, kind: p.kind }); this.projectiles.splice(i, 1); }
    }
  }
}

/** Where the strike meets the target's body, or null. */
function touch(a: Fighter, b: Fighter, shape: HitShape): Vec3 | null {
  const p = a.state.position, q = b.state.position, r = b.definition.body.radius, top = q.y + b.definition.body.height;
  const low = p.y + shape.low, high = p.y + shape.high;
  if (high < q.y || low > top) return null;
  const dx = q.x - p.x, dz = q.z - p.z, y = clamp((Math.max(low, q.y) + Math.min(high, top)) / 2, q.y + 0.2, top - 0.2);
  if (shape.kind === 'around') {
    const d = Math.hypot(dx, dz) || 1;
    return d > shape.radius + r ? null : { x: q.x - (dx / d) * r, y, z: q.z - (dz / d) * r };
  }
  const fx = Math.sin(a.state.yaw), fz = Math.cos(a.state.yaw), along = clamp(dx * fx + dz * fz, 0, shape.reach);
  const cx = p.x + fx * along, cz = p.z + fz * along, d = Math.hypot(q.x - cx, q.z - cz);
  if (d > shape.width + r || dx * fx + dz * fz < 0) return null;
  const n = Math.hypot(dx, dz) || 1;
  return { x: q.x - (dx / n) * r, y, z: q.z - (dz / n) * r };
}
