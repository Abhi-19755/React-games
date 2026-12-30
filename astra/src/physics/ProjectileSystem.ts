import { segmentDistance } from '../combat/HitboxSystem';
import { ObjectPool } from '../core/ObjectPool';
import type { Element, Vec3 } from '../data/types';
import type { PhysicsWorld } from './PhysicsWorld';

export type ProjectileKind = 'arrow' | 'crescent' | 'solar' | 'spear' | 'brahmastra' | 'venom' | 'fireball' | 'boulder' | 'spirit' | 'skyArrow' | 'skySpear';
export interface ProjectileSpec {
  kind: ProjectileKind; owner: number; team: number; position: Vec3; velocity: Vec3; radius: number; gravity: number; life: number; element: Element;
  damage: number; guard: number; knockback: number; lift?: number; pierce?: number; splash?: { radius: number; damage: number };
  /** Radians per second it may turn towards its target. */
  homing?: { target: number; turn: number };
  status?: { id: 'burn' | 'poison' | 'shock' | 'chill' | 'freeze' | 'stun' | 'root'; duration: number; power: number };
  chain?: { count: number; range: number; damage: number };
  /** Vertical half-size, for wide slashes. Defaults to `radius`. */
  charge?: number; heavy?: boolean; unblockable?: boolean;
}
export interface Projectile extends Omit<ProjectileSpec, 'pierce'> { id: number; index: number; pierce: number; age: number; travelled: number; previous: Vec3; hit: Set<number>; reflected: boolean }
export interface ProjectileTarget { id: number; team: number; alive: boolean; radius: number; height: number; position: Vec3 }
export type HitOutcome = 'hit' | 'ignored' | 'stopped' | 'reflected';
const zero = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** Everything that flies. Each one is swept from where it was to where it is, so fast arrows never skip a target. */
export class ProjectileSystem {
  private readonly pool: ObjectPool<Projectile>;
  private nextId = 1;
  private readonly a = zero(); private readonly b = zero(); private readonly point = zero();
  constructor(private readonly physics: PhysicsWorld, size = 96) {
    this.pool = new ObjectPool<Projectile>((index) => ({ id: 0, index, kind: 'arrow', owner: 0, team: 0, position: zero(), velocity: zero(), previous: zero(), radius: 0, gravity: 0, life: 0, element: 'physical', damage: 0, guard: 0, knockback: 0, pierce: 0, age: 0, travelled: 0, hit: new Set(), reflected: false }), size, (p) => p.hit.clear());
  }
  get active(): readonly Projectile[] { return this.pool.active; }

  spawn(s: ProjectileSpec): Projectile {
    const p = this.pool.acquire();
    Object.assign(p, { lift: 0, splash: undefined, homing: undefined, status: undefined, chain: undefined, charge: 0, heavy: false, unblockable: false }, s, { id: this.nextId++, pierce: s.pierce ?? 0, age: 0, travelled: 0, reflected: false, position: { ...s.position }, velocity: { ...s.velocity }, previous: { ...s.position } });
    return p;
  }
  /** Sends a projectile back where it came from, now on the reflector's side. */
  reflect(p: Projectile, owner: number, team: number, power = 1.25) {
    p.velocity.x *= -1; p.velocity.y *= -0.4; p.velocity.z *= -1; p.owner = owner; p.team = team; p.damage *= power; p.age = 0; p.reflected = true; p.homing = undefined; p.hit.clear();
  }

  step(dt: number, targets: readonly ProjectileTarget[], friendlyFire: boolean, onHit: (p: Projectile, t: ProjectileTarget, at: Vec3) => HitOutcome, onEnd: (p: Projectile, world: boolean) => void) {
    this.pool.sweep((p) => {
      p.age++; p.previous.x = p.position.x; p.previous.y = p.position.y; p.previous.z = p.position.z;
      if (p.homing) this.steer(p, targets, dt);
      p.velocity.y -= p.gravity * dt;
      const speed = Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z) || 1e-6, dist = speed * dt, dir = { x: p.velocity.x / speed, y: p.velocity.y / speed, z: p.velocity.z / speed };
      const free = this.physics.raycast(p.position, dir, dist + p.radius * 0.5), stopped = free < dist, travel = stopped ? free : dist;
      p.position.x += dir.x * travel; p.position.y += dir.y * travel; p.position.z += dir.z * travel; p.travelled += travel;

      // Nearest target first, so an arrow stops in the front rank.
      let done = false; const near: { t: ProjectileTarget; d: number; at: Vec3 }[] = [];
      for (const t of targets) {
        if (!t.alive || p.hit.has(t.id) || t.id === p.owner || (t.team === p.team && !friendlyFire)) continue;
        this.a.x = this.b.x = t.position.x; this.a.z = this.b.z = t.position.z; this.a.y = t.position.y + t.radius; this.b.y = t.position.y + t.height - t.radius;
        if (segmentDistance(p.previous, p.position, this.a, this.b, this.point) <= p.radius + t.radius) near.push({ t, d: Math.hypot(this.point.x - p.previous.x, this.point.z - p.previous.z), at: { ...this.point } });
      }
      near.sort((x, y) => x.d - y.d);
      for (const { t, at } of near) {
        const r = onHit(p, t, at);
        if (r === 'ignored') continue;
        if (r === 'reflected') return true;
        p.hit.add(t.id);
        if (r === 'stopped' || p.pierce-- <= 0) { p.position.x = at.x; p.position.y = at.y; p.position.z = at.z; done = true; break; }
      }
      if (done || stopped || p.age >= p.life) { onEnd(p, stopped); return false; }
      return true;
    });
  }
  private steer(p: Projectile, targets: readonly ProjectileTarget[], dt: number) {
    const t = targets.find((x) => x.id === p.homing!.target); if (!t?.alive) return;
    const speed = Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z), dx = t.position.x - p.position.x, dy = t.position.y + t.height * 0.55 - p.position.y, dz = t.position.z - p.position.z, d = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, p.homing!.turn * dt);
    const vx = p.velocity.x + ((dx / d) * speed - p.velocity.x) * k, vy = p.velocity.y + ((dy / d) * speed - p.velocity.y) * k, vz = p.velocity.z + ((dz / d) * speed - p.velocity.z) * k, n = speed / (Math.hypot(vx, vy, vz) || 1);
    p.velocity.x = vx * n; p.velocity.y = vy * n; p.velocity.z = vz * n;
  }
  clear() { this.pool.clear(); }
}
/** Launch direction that lands an arrow on a target despite gravity and the time it takes to get there. */
export function ballistic(from: Vec3, to: Vec3, targetVelocity: Vec3, speed: number, gravity: number, lead = 0.8): Vec3 {
  let t = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / speed; const aim = zero();
  for (let i = 0; i < 3; i++) {
    aim.x = to.x + targetVelocity.x * t * lead - from.x; aim.z = to.z + targetVelocity.z * t * lead - from.z; aim.y = to.y - from.y + 0.5 * gravity * t * t; t = Math.hypot(aim.x, aim.y, aim.z) / speed;
  }
  const n = Math.hypot(aim.x, aim.y, aim.z) || 1; return { x: (aim.x / n) * speed, y: (aim.y / n) * speed, z: (aim.z / n) * speed };
}
