import type { Element, Vec3 } from '../data/types';
import type { ColliderHandle, PhysicsWorld, StaticShape } from './PhysicsWorld';

export type AreaShape =
  | { kind: 'circle'; radius: number }
  /** Grows from the centre. Only its moving edge hits, and only near the ground, so it can be jumped. */
  | { kind: 'ring'; radius: number; speed: number; width: number }
  | { kind: 'line'; length: number; width: number; /** Metres per second the crack travels; 0 strikes everywhere at once. */ speed: number }
  | { kind: 'cone'; radius: number; angle: number };
export type AreaLook = 'none' | 'warn' | 'fire' | 'crack' | 'quake' | 'thunder' | 'ice' | 'poison' | 'wind' | 'celestial' | 'lava' | 'spirit';
export interface AreaSpec {
  owner: number; team: number; position: Vec3; yaw: number; shape: AreaShape; look: AreaLook; element: Element;
  /** Ticks of warning before it does anything, then how long it lasts. */
  delay: number; duration: number;
  /** Ticks between hits on the same target. 0 hits each target once. */
  interval: number; damage: number; guard: number; knockback: number; lift?: number; height?: number; heavy?: boolean; unblockable?: boolean;
  status?: { id: 'burn' | 'poison' | 'shock' | 'chill' | 'freeze' | 'stun' | 'root'; duration: number; power: number };
  /** Moves with its owner. */
  follow?: boolean; pull?: number; hitsOwner?: boolean;
}
export interface Area extends AreaSpec { id: number; age: number; struck: Map<number, number>; fired: boolean }

/** Tests a flat shape against a standing body. `age` is ticks since the area became active. */
export function areaContains(a: Pick<Area, 'position' | 'yaw' | 'shape' | 'height'>, age: number, p: Vec3, radius: number): boolean {
  const dx = p.x - a.position.x, dz = p.z - a.position.z, d = Math.hypot(dx, dz), s = a.shape, rise = p.y - a.position.y;
  if (rise > (a.height ?? 3.2) || rise < -3.5) return false;
  if (s.kind === 'circle') return d <= s.radius + radius;
  if (s.kind === 'ring') { const r = Math.min(s.radius, (s.speed * age) / 60); return rise < 0.7 && r < s.radius + 0.01 && Math.abs(d - r) <= s.width / 2 + radius; }
  const f = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw), side = Math.abs(dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw));
  if (s.kind === 'line') return f > -radius && f < (s.speed ? Math.min(s.length, (s.speed * (age + 1)) / 60) : s.length) + radius && side <= s.width / 2 + radius;
  return d <= s.radius + radius && (d < radius + 0.6 || Math.acos(Math.max(-1, Math.min(1, f / (d || 1)))) <= s.angle / 2 + radius / d);
}

export type WallKind = 'earth' | 'ice';
export interface Wall { id: number; kind: WallKind; position: Vec3; yaw: number; half: Vec3; hp: number; age: number; life: number; team: number }
export interface Breakable { id: number; kind: string; position: Vec3; radius: number; height: number; hp: number; broken: boolean }

/** Owns solid things that come and go during a fight: raised walls and props that can be smashed. */
export class CollisionManager {
  readonly walls: Wall[] = [];
  readonly breakables: Breakable[] = [];
  private readonly handles = new Map<number, ColliderHandle>();
  private nextId = 1;
  constructor(private readonly physics: PhysicsWorld) {}

  raise(w: Omit<Wall, 'id' | 'age'>): Wall {
    const wall: Wall = { ...w, id: this.nextId++, age: 0 }; this.walls.push(wall);
    this.handles.set(wall.id, this.physics.addStatic({ kind: 'box', position: { x: w.position.x, y: w.position.y + w.half.y, z: w.position.z }, half: w.half, yaw: w.yaw })); return wall;
  }
  addBreakable(b: Omit<Breakable, 'id' | 'broken'>, shape: StaticShape): Breakable {
    const item: Breakable = { ...b, id: this.nextId++, broken: false }; this.breakables.push(item); this.handles.set(item.id, this.physics.addStatic(shape)); return item;
  }
  private drop(id: number) { const h = this.handles.get(id); if (h) { this.physics.removeStatic(h); this.handles.delete(id); } }
  /** Damages walls and props inside a circle and returns what broke. */
  damage(at: Vec3, radius: number, amount: number): { walls: Wall[]; props: Breakable[] } {
    const out = { walls: [] as Wall[], props: [] as Breakable[] };
    for (const w of this.walls) { const dx = at.x - w.position.x, dz = at.z - w.position.z, side = Math.abs(dx * Math.cos(w.yaw) - dz * Math.sin(w.yaw)), depth = Math.abs(dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw)); if (side < w.half.x + radius && depth < w.half.z + radius) { w.hp -= amount; if (w.hp <= 0) out.walls.push(w); } }
    for (const b of this.breakables) if (!b.broken && Math.hypot(b.position.x - at.x, b.position.z - at.z) < b.radius + radius && at.y < b.position.y + b.height + radius) { b.hp -= amount; if (b.hp <= 0) { b.broken = true; this.drop(b.id); out.props.push(b); } }
    for (const w of out.walls) this.remove(w); return out;
  }
  private remove(w: Wall) { this.drop(w.id); const i = this.walls.indexOf(w); if (i >= 0) this.walls.splice(i, 1); }
  step() { for (let i = this.walls.length - 1; i >= 0; i--) if (++this.walls[i].age >= this.walls[i].life) this.remove(this.walls[i]); }
  clearWalls() { while (this.walls.length) this.remove(this.walls[0]); }
}
