import type { Act, Barrier, Combatant } from '../characters/Combatant';
import type { CombatEngine, HitStatus } from '../combat/CombatEngine';
import type { StatusId } from '../combat/StatusEffectSystem';
import { ABILITIES, type AbilityId, type AbilityInfo } from '../data/abilities';
import type { Element, Vec3 } from '../data/types';
import type { AreaLook, AreaShape, AreaSpec } from '../physics/CollisionManager';
import type { ProjectileSpec } from '../physics/ProjectileSystem';
import { BOW } from './bow';
import { GADHA } from './gadha';
import { SPEAR } from './spear';
import { SWORD } from './sword';

/** What a power does. `cast` runs when the gesture starts, `fire` when it completes, `tick` on every tick between. */
export interface AbilityBehaviour { cast?(c: Cast): void; fire(c: Cast): void; tick?(c: Cast, t: number): void }
export type AbilityBook = Record<string, AbilityBehaviour>;
const BOOK: Record<AbilityId, AbilityBehaviour> = { ...SWORD, ...GADHA, ...BOW, ...SPEAR };
type AreaInput = Partial<Omit<AreaSpec, 'owner' | 'team' | 'shape'>> & { shape: AreaShape; look: AreaLook; damage: number };

/** The toolbox abilities are written with. Everything here goes through the same rules as ordinary attacks. */
export class Cast {
  constructor(readonly engine: CombatEngine, readonly self: Combatant, readonly info: AbilityInfo, readonly act: Act) {}
  get target() { return this.self.target; }
  /** Direction the player is pushing, or null when standing still. */
  get steer(): number | null { const i = this.self.intent; return Math.hypot(i.moveX, i.moveZ) > 0.2 ? Math.atan2(i.moveX, i.moveZ) : null; }
  /** A point in front of the caster, resting on the ground. */
  ahead(distance: number, side = 0): Vec3 { const { position: p, yaw } = this.self, x = p.x + Math.sin(yaw) * distance + Math.cos(yaw) * side, z = p.z + Math.cos(yaw) * distance - Math.sin(yaw) * side; return { x, y: this.engine.ground(x, z, p.y), z }; }
  /** The target's feet, or a point ahead when there is no target or it is out of range. */
  aimPoint(range: number): Vec3 { const t = this.target; return t && this.self.distanceTo(t) <= range ? { ...t.position } : this.ahead(Math.min(range, 10)); }
  projectile(s: Pick<ProjectileSpec, 'kind' | 'radius' | 'life' | 'damage'> & Partial<ProjectileSpec> & { speed: number; spread?: number }) {
    const { speed, spread = 0, ...rest } = s, gravity = rest.gravity ?? 0, position = rest.position ?? this.engine.muzzle(this.self, 0.9, 0.72);
    const velocity = rest.velocity ?? this.engine.shot(this.self, position, speed, gravity, spread);
    this.engine.bus.emit('shoot', { actor: this.self.id, at: position, element: rest.element ?? this.info.element });
    return this.engine.projectiles.spawn({ guard: 14, knockback: 3, element: this.info.element, ...rest, gravity, position, velocity, owner: this.self.id, team: this.self.team });
  }
  area(s: AreaInput) { const { position, yaw } = this.self; return this.engine.area({ position, yaw, element: this.info.element, delay: 0, duration: 1, interval: 0, guard: 16, knockback: 3, ...s, owner: this.self.id, team: this.self.team }); }
  buff(id: StatusId, seconds: number, power = 1) { this.self.status.add({ id, duration: Math.round(seconds * 60), power, source: this.self.id }); this.engine.bus.emit('status', { actor: this.self.id, status: id, on: true }); }
  barrier(kind: Barrier['kind'], amount: number, seconds: number) { const scaled = amount * (0.7 + 0.3 * this.self.weaponPower); this.self.barrier = { kind, amount: scaled, max: scaled, ticks: Math.round(seconds * 60) }; this.engine.bus.emit('status', { actor: this.self.id, status: 'barrier', on: true }); }
  /** Rushes forward for `ticks`, hitting everything on the way. */
  dash(speed: number, ticks: number, o: { yaw?: number; invulnerable?: boolean; from?: number } = {}) { const t = this.act.t, from = o.from ?? t; this.act.drive = { from, to: from + ticks, speed, yaw: o.yaw }; if (o.invulnerable) this.act.invulnerable = [from, from + ticks + 3]; }
  /** Moves instantly, stopping short of walls and never into the ground. */
  blink(yaw: number, distance: number, element: Element): Vec3 {
    const { self, engine } = this, from = { ...self.position }, dir = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) }, free = Math.max(0, engine.physics.spherecast({ x: from.x, y: from.y + 1.1, z: from.z }, dir, 0.4, distance) - 0.2);
    const x = from.x + dir.x * free, z = from.z + dir.z * free, to = { x, y: engine.ground(x, z, from.y + 1.5) + 0.05, z };
    // A ledge too high or a drop too deep cancels the step rather than leaving the caster inside it.
    if (Math.abs(to.y - from.y) > 4) return from;
    self.teleport(to); engine.bus.emit('teleport', { actor: self.id, from, to, element }); return from;
  }
  after(ticks: number, run: () => void) { this.engine.after(ticks, () => { if (this.engine.actors.includes(this.self)) run(); }); }
  status(id: HitStatus['id'], seconds: number, power = 1): HitStatus { return { id, duration: Math.round(seconds * 60), power }; }
  random(lo: number, hi: number) { return lo + (hi - lo) * this.engine.random(); }
}

export class AbilitySystem {
  private readonly casts = new WeakMap<Act, Cast>();
  /** Slots the player has not earned yet. */
  locked: (a: Combatant, slot: number) => boolean = () => false;
  constructor(private readonly engine: CombatEngine) {}

  /** Why a slot cannot be used right now, or null when it can. */
  blocked(a: Combatant, slot: number): 'locked' | 'cooldown' | 'energy' | 'stamina' | null {
    const id = a.abilities[slot]; if (!id || this.locked(a, slot)) return 'locked'; const info = ABILITIES[id];
    return !a.cooldowns.ready(id) ? 'cooldown' : a.energy < info.energy ? 'energy' : a.stamina <= 0 && info.stamina > 0 ? 'stamina' : null;
  }
  cast(a: Combatant, slot: number): boolean {
    const why = this.blocked(a, slot); if (why) { if (a.role === 'player') this.engine.bus.emit('denied', { reason: why }); return false; }
    const id = a.abilities[slot], info = ABILITIES[id]; if (!a.grounded || !a.machine.enter('CAST') || !a.spendStamina(info.stamina)) return false;
    if (!a.infinite) a.energy -= info.energy; a.cooldowns.start(id, a.infinite ? Math.min(1, info.cooldown) : info.cooldown);
    a.aim(info.kind === 'offense' ? Math.PI : 0);
    // Powers use the gestures of whatever weapon is in hand, so a boss with a mace can still throw a spear of light.
    const act = a.begin('cast', `${a.weapon}_${info.clip}`, info.length, { ability: id, armor: info.ultimate, invulnerable: info.ultimate ? [6, info.at] : undefined }), c = new Cast(this.engine, a, info, act); this.casts.set(act, c);
    BOOK[id].cast?.(c); this.engine.bus.emit('ability', { actor: a.id, ability: id, at: { ...a.position }, yaw: a.yaw, ultimate: info.ultimate }); return true;
  }
  tick(a: Combatant, act: Act, t: number) { const c = this.casts.get(act); if (!c || c.self !== a) return; const b = BOOK[c.info.id]; b.tick?.(c, t); if (t === c.info.at) b.fire(c); }
}
