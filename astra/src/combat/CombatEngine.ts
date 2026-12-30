import { AbilitySystem } from '../abilities/AbilitySystem';
import { Combatant, type Act, type CombatantSpec } from '../characters/Combatant';
import { EventBus } from '../core/EventBus';
import { TICK } from '../core/GameLoop';
import { ACTION_TICKS, WEAPON_SPAN } from '../data/moves';
import type { Element, MoveSpec, Vec3 } from '../data/types';
import { areaContains, CollisionManager, type Area, type AreaSpec } from '../physics/CollisionManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { ballistic, ProjectileSystem, type HitOutcome, type Projectile } from '../physics/ProjectileSystem';
import { seeded } from '../shared/random';
import { computeDamage } from './DamageSystem';
import { sweepWeapon, weaponSegment } from './HitboxSystem';
import { RIPOSTE_TICKS } from './ParrySystem';
import type { StatusId } from './StatusEffectSystem';
import { assistTarget } from './TargetingSystem';

export interface HitStatus { id: Extract<StatusId, 'burn' | 'poison' | 'shock' | 'chill' | 'freeze' | 'stun' | 'root'>; duration: number; power: number }
export interface Hit {
  source: 'melee' | 'projectile' | 'area'; damage: number; guard: number; knockback: number; lift?: number; element: Element; heavy?: boolean; unblockable?: boolean;
  /** Where the blow comes from, for facing and knockback, and where it lands, for effects. */
  from: Vec3; at: Vec3; status?: HitStatus; bonus?: number; charge?: number; counter?: boolean; pull?: number; execution?: boolean;
}
export type HitResult = 'missed' | 'hit' | 'blocked' | 'parried' | 'absorbed' | 'reflected';
export interface EngineOptions { friendlyFire: boolean; /** Multiplies damage the player takes. */ enemyDamage: number; seed: number; killY: number; maxAreas: number }
interface Task { at: number; run: () => void }
const ARROW_GRAVITY = 7;

/** The fight itself: who is in it, what each blow does, and everything in the air or on the ground. Fixed ticks, no rendering. */
export class CombatEngine {
  readonly bus = new EventBus(); readonly actors: Combatant[] = []; readonly areas: Area[] = [];
  readonly projectiles: ProjectileSystem; readonly solids: CollisionManager; readonly abilities: AbilitySystem;
  readonly options: EngineOptions; readonly random: () => number;
  now = 0;
  private tasks: Task[] = []; private nextId = 1; private nextArea = 1;

  constructor(readonly physics: PhysicsWorld, options: Partial<EngineOptions> = {}) {
    this.options = { friendlyFire: false, enemyDamage: 1, seed: 7, killY: -80, maxAreas: 96, ...options }; this.random = seeded(this.options.seed);
    this.projectiles = new ProjectileSystem(physics); this.solids = new CollisionManager(physics); this.abilities = new AbilitySystem(this);
  }
  get killY() { return this.options.killY; }
  add(spec: CombatantSpec): Combatant { const c = new Combatant(this, this.nextId++, spec); this.actors.push(c); this.bus.emit('spawn', { actor: c.id, at: { ...c.position } }); return c; }
  remove(c: Combatant) { const i = this.actors.indexOf(c); if (i >= 0) { this.actors.splice(i, 1); this.physics.removeBody(c.body); } }
  actor(id: number) { return this.actors.find((a) => a.id === id); }
  foes(of: { team: number }) { return this.actors.filter((a) => a.team !== of.team && a.alive); }
  /** Runs something later in simulation time, so slow motion and pausing hold it back too. */
  after(ticks: number, run: () => void) { this.tasks.push({ at: this.now + Math.max(1, Math.round(ticks)), run }); }
  assist(self: Combatant) {
    const i = self.intent, yaw = self.weapon === 'bow' && self.role === 'player' ? i.aimYaw : Math.hypot(i.moveX, i.moveZ) > 0.2 ? Math.atan2(i.moveX, i.moveZ) : self.yaw;
    return assistTarget(self, this.actors, yaw, self.weapon === 'bow' ? 38 : self.weapon === 'spear' ? 6 : 5);
  }

  step() {
    this.now++;
    if (this.tasks.length) { const due = this.tasks.filter((t) => t.at <= this.now); if (due.length) { this.tasks = this.tasks.filter((t) => t.at > this.now); due.forEach((t) => t.run()); } }
    for (const a of this.actors) a.step();
    this.physics.step(); this.solids.step();
    this.projectiles.step(TICK, this.actors, this.options.friendlyFire, (p, t, at) => this.projectileHit(p, t.id, at), (p, world) => this.projectileEnd(p, world));
    this.stepAreas();
  }

  // ---- melee ----
  /** Called once for every tick of an attack, including skipped ones when it is sped up. */
  moveTick(a: Combatant, act: Act, m: MoveSpec, tick: number, struck: Set<number>) {
    const charge = m.charge ? ((act.charge ?? 0) / m.charge.max) * m.charge.bonus : 0;
    if (m.arrows && tick === m.arrows.at) this.looseArrows(a, m, charge, act);
    if (m.kind === 'execution') { if (tick === m.startup + 2 && !m.arrows) this.finish(a, act, m); return; }
    if (!m.arrows && tick >= m.startup && tick < m.startup + m.active) {
      const now = { position: a.position, yaw: a.yaw, scale: a.scale }, was = { position: { x: a.position.x - a.velocity.x * TICK, y: a.position.y - a.velocity.y * TICK, z: a.position.z - a.velocity.z * TICK }, yaw: a.yaw, scale: a.scale };
      for (const t of this.actors) {
        if (t === a || !t.alive || struck.has(t.id) || (t.team === a.team && !this.options.friendlyFire) || a.distanceTo(t) > 7 * a.scale) continue;
        const low = { x: t.position.x, y: t.position.y + t.radius, z: t.position.z }, down = t.act?.kind === 'down', high = { x: t.position.x, y: t.position.y + (down ? 0.4 : t.height - t.radius), z: t.position.z };
        const touch = sweepWeapon(m, tick, was, now, { a: low, b: high, radius: t.radius }); if (!touch) continue;
        const outer = a.weapon === 'spear' && touch.outer, ember = a.weapon === 'sword' && a.combo.hits % 4 === 3;
        const r = this.strike(a, t, { source: 'melee', damage: m.damage * (outer ? 1.2 : 1), guard: m.guard * (a.weapon === 'gadha' ? 1.25 : 1), knockback: m.knockback, lift: m.lift, element: m.kind === 'light' ? 'physical' : weaponElement(a.weapon), heavy: m.kind !== 'light', from: a.position, at: touch.point, charge, counter: act.counter, status: ember ? { id: 'burn', duration: 180, power: 6 } : outer ? { id: 'chill', duration: 90, power: 1 } : undefined });
        if (r !== 'missed') struck.add(t.id);
        if (r === 'parried') return;
      }
      const base = { x: 0, y: 0, z: 0 }, tip = { x: 0, y: 0, z: 0 };
      if (weaponSegment(m, tick, now, base, tip)) { this.smash(tip, 0.35, m.damage); if (m.slam && tick === m.startup + m.active - 1) this.slam(a, m, tip, charge); }
    }
  }
  private slam(a: Combatant, m: MoveSpec, tip: Vec3, charge: number) {
    const s = m.slam!, at = { x: tip.x, y: a.position.y, z: tip.z }; this.bus.emit('slam', { actor: a.id, at, radius: s.radius, element: weaponElement(a.weapon) });
    this.area({ owner: a.id, team: a.team, position: at, yaw: a.yaw, shape: { kind: 'circle', radius: s.radius * a.scale }, look: 'none', element: 'earth', delay: 0, duration: 1, interval: 0, damage: s.damage * (1 + charge), guard: 14, knockback: 3, height: 1.2 });
    this.smash(at, s.radius, s.damage * 3);
  }
  /** Damages walls and breakable props. */
  smash(at: Vec3, radius: number, amount: number) { const r = this.solids.damage(at, radius, amount); for (const b of r.props) this.bus.emit('break', { id: b.id, at: { ...b.position }, kind: b.kind }); for (const w of r.walls) this.bus.emit('break', { id: w.id, at: { ...w.position }, kind: `${w.kind}Wall` }); }

  // ---- executions ----
  executable(a: Combatant): Combatant | null {
    let best: Combatant | null = null, near = 2.7;
    for (const t of this.foes(a)) { const d = a.distanceTo(t) - t.radius; if (t.broken && t.act?.kind === 'stagger' && t.act.length - t.act.t > 14 && d < near && a.facing(t.position) > 0.3) { near = d; best = t; } }
    return best;
  }
  execute(a: Combatant, victim: Combatant) {
    a.yaw = a.yawTo(victim.position); victim.yaw = victim.yawTo(a.position);
    if (!a.startMove('exec', { victim: victim.id, invulnerable: [0, 200] })) return;
    // The victim is held until the blow lands.
    if (victim.act) { victim.act.length = 200; victim.act.t = 24; }
    this.bus.emit('execution', { attacker: a.id, target: victim.id, at: victim.centre });
  }
  private finish(a: Combatant, act: Act, m: MoveSpec) {
    const v = act.victim === undefined ? undefined : this.actor(act.victim); if (!v?.alive) return;
    if (v.act?.kind === 'stagger') { v.act.length = 40; v.act.t = 30; }
    this.strike(a, v, { source: 'melee', damage: v.role === 'boss' ? m.damage : Math.max(m.damage, v.stats.health * 4), guard: 0, knockback: m.knockback, lift: v.role === 'boss' ? 0 : 5, element: weaponElement(a.weapon), heavy: true, unblockable: true, from: a.position, at: v.centre, execution: true });
    a.heal(a.stats.health * 0.06);
  }

  // ---- arrows ----
  /** Point a shot should leave from. */
  muzzle(a: Combatant, forward = 0.75, up = 0.8): Vec3 { return { x: a.position.x + Math.sin(a.yaw) * forward * a.scale, y: a.position.y + a.height * up, z: a.position.z + Math.cos(a.yaw) * forward * a.scale }; }
  /** Velocity towards the target, or along the camera when nothing is targeted. */
  shot(a: Combatant, from: Vec3, speed: number, gravity: number, spreadDeg = 0, lead = 0.8): Vec3 {
    const t = a.target, free = a.role === 'player' && a.aiming && !a.intent.locked; let v: Vec3;
    if (t && !free) v = ballistic(from, t.centre, t.velocity, speed, gravity, lead);
    else {
      const yaw = a.role === 'player' && a.weapon === 'bow' ? a.intent.aimYaw : a.yaw, pitch = a.aiming ? a.intent.aimPitch : 0;
      // Aim at whatever is under the crosshair, not parallel to it.
      const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) }, eye = { x: a.position.x, y: a.position.y + a.height * 0.92, z: a.position.z }, d = Math.max(12, this.physics.raycast(eye, dir, 70));
      v = ballistic(from, { x: eye.x + dir.x * d, y: eye.y + dir.y * d, z: eye.z + dir.z * d }, { x: 0, y: 0, z: 0 }, speed, gravity, 0);
    }
    if (!spreadDeg) return v; const s = Math.sin((spreadDeg * Math.PI) / 180), c = Math.cos((spreadDeg * Math.PI) / 180); return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
  }
  private looseArrows(a: Combatant, m: MoveSpec, charge: number, act: Act) {
    const s = m.arrows!, victim = act.victim === undefined ? undefined : this.actor(act.victim);
    if (victim) { this.finish(a, act, m); this.bus.emit('shoot', { actor: a.id, at: this.muzzle(a), element: 'celestial' }); return; }
    for (let i = 0; i < s.count; i++) {
      const from = this.muzzle(a), velocity = this.shot(a, from, s.speed * (1 + charge * 0.2), ARROW_GRAVITY, (i - (s.count - 1) / 2) * s.spread);
      this.projectiles.spawn({ kind: 'arrow', owner: a.id, team: a.team, position: from, velocity, radius: 0.1, gravity: ARROW_GRAVITY, life: 200, element: charge > 0.7 ? 'wind' : 'physical', damage: m.damage, guard: m.guard, knockback: m.knockback * (1 + charge), charge, heavy: m.kind === 'heavy', pierce: charge > 1 ? 1 : 0 });
    }
    this.bus.emit('shoot', { actor: a.id, at: this.muzzle(a), element: 'wind' });
  }
  private projectileHit(p: Projectile, id: number, at: Vec3): HitOutcome {
    const t = this.actor(id), owner = this.actor(p.owner) ?? null; if (!t) return 'ignored';
    if (t.status.has('deflect') && !p.unblockable) { this.projectiles.reflect(p, t.id, t.team); this.bus.emit('reflect', { target: t.id, at }); return 'reflected'; }
    const far = owner?.weapon === 'bow' && p.travelled > 14 ? 1.3 : 1;
    const r = this.strike(owner, t, { source: 'projectile', damage: p.damage * far, guard: p.guard, knockback: p.knockback, lift: p.lift, element: p.element, heavy: p.heavy, unblockable: p.unblockable, from: { x: at.x - p.velocity.x, y: at.y, z: at.z - p.velocity.z }, at, status: p.status, charge: p.charge }, p.reflected);
    if (r === 'missed') return 'ignored';
    if (r === 'parried' || r === 'reflected') { this.projectiles.reflect(p, t.id, t.team, 1.5); return 'reflected'; }
    if (r === 'hit' && p.chain) this.chain(owner, t, p.chain.count, p.chain.range, p.chain.damage, p.element);
    return r === 'blocked' ? 'stopped' : 'hit';
  }
  private projectileEnd(p: Projectile, world: boolean) {
    this.bus.emit('impact', { at: { ...p.position }, element: p.element, radius: p.splash?.radius ?? 0 }); if (world) this.smash(p.position, 0.4, p.damage);
    if (p.splash) {
      this.area({ owner: p.owner, team: p.team, position: { ...p.position, y: p.position.y - 1 }, yaw: 0, shape: { kind: 'circle', radius: p.splash.radius }, look: 'none', element: p.element, delay: 0, duration: 1, interval: 0, damage: p.splash.damage, guard: 20, knockback: 6, height: 4, heavy: true, status: p.status }); this.smash(p.position, p.splash.radius, p.splash.damage);
    }
  }
  /** Lightning that jumps from one enemy to the next. */
  chain(owner: Combatant | null, from: Combatant, count: number, range: number, damage: number, element: Element) {
    const seen = new Set([from.id]); let last = from;
    for (let i = 0; i < count; i++) {
      const next = this.actors.filter((x) => x.alive && x.team === from.team && !seen.has(x.id) && x.distanceTo(last) < range).sort((x, y) => x.distanceTo(last) - y.distanceTo(last))[0]; if (!next) break;
      seen.add(next.id); this.bus.emit('teleport', { actor: -1, from: last.centre, to: next.centre, element });
      this.strike(owner, next, { source: 'area', damage, guard: 10, knockback: 2, element, from: last.position, at: next.centre, status: { id: 'shock', duration: 180, power: 1 } }); last = next;
    }
  }

  // ---- areas ----
  area(s: AreaSpec): Area { if (this.areas.length >= this.options.maxAreas) this.areas.shift(); const a: Area = { ...s, position: { ...s.position }, id: this.nextArea++, age: 0, struck: new Map(), fired: false }; this.areas.push(a); return a; }
  ground(x: number, z: number, near: number) { return this.physics.floor(x, z, near + 6); }
  private stepAreas() {
    for (let i = this.areas.length - 1; i >= 0; i--) {
      const a = this.areas[i], owner = this.actor(a.owner), age = a.age++ - a.delay;
      if (a.follow && owner) { Object.assign(a.position, owner.position); a.yaw = owner.yaw; }
      if (age < 0) continue;
      if (!a.fired) { a.fired = true; if (a.look !== 'none') this.bus.emit('strike', { at: { ...a.position }, element: a.element, radius: a.shape.kind === 'line' ? a.shape.width : a.shape.radius }); if (a.damage > 0 && a.shape.kind === 'circle') this.smash(a.position, a.shape.radius, a.damage); }
      for (const t of this.actors) {
        if (!t.alive || (t.id === a.owner && !a.hitsOwner) || (t.team === a.team && !this.options.friendlyFire && !(a.hitsOwner && t.id === a.owner))) continue;
        const last = a.struck.get(t.id); if (last !== undefined && (a.interval === 0 || age - last < a.interval)) continue;
        if (!areaContains(a, age, t.position, t.radius)) continue;
        if (a.damage <= 0 && !a.status) { if (a.knockback) { a.struck.set(t.id, age); const d = t.distanceTo(a) || 1; t.knock(((t.position.x - a.position.x) / d) * a.knockback, ((t.position.z - a.position.z) / d) * a.knockback); } continue; }
        const r = this.strike(owner ?? null, t, { source: 'area', damage: a.damage, guard: a.guard, knockback: a.knockback, lift: a.lift, element: a.element, heavy: a.heavy, unblockable: a.unblockable, from: a.position, at: t.centre, status: a.status, pull: a.pull });
        if (r !== 'missed') a.struck.set(t.id, age);
      }
      if (age >= a.duration) this.areas.splice(i, 1);
    }
  }

  // ---- what a hit does ----
  /** Every source of damage goes through here, so every defence works against every attack it should. */
  strike(a: Combatant | null, t: Combatant, h: Hit, alreadyReflected = false): HitResult {
    if (!t.alive) return 'missed';
    const at = h.at, ids = { attacker: a?.id ?? -1, target: t.id, at };
    if (!h.execution && t.invulnerable) {
      if (t.status.has('immune')) { this.bus.emit('immune', { target: t.id, at }); return 'absorbed'; }
      if (t.act?.kind === 'dodge' || t.act?.kind === 'roll') { this.bus.emit('evade', { actor: t.id, at }); if (t.role === 'player') t.gainEnergy(2); } return 'missed';
    }
    const dx = t.position.x - h.from.x, dz = t.position.z - h.from.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, facing = -(Math.sin(t.yaw) * nx + Math.cos(t.yaw) * nz), melee = h.source === 'melee';
    // Stances that answer the next attack.
    if (!h.execution && !alreadyReflected && t.status.has('reflectNext')) {
      t.status.remove('reflectNext'); this.bus.emit('reflect', { target: t.id, at }); this.slow(0.3, 24);
      if (melee && a) { this.strike(t, a, { ...h, damage: h.damage * 1.5, from: t.position, at: a.centre, element: 'fire', unblockable: true, heavy: true }, true); if (a.alive && a.role !== 'boss') a.stagger(50, false); } return 'reflected';
    }
    if (melee && a && !h.execution && t.status.has('counterStance') && facing > -0.2) {
      t.status.remove('counterStance'); t.act = null; t.yaw = t.yawTo(a.position); this.bus.emit('parry', ids); this.slow(0.35, 18); a.halt(); a.freeze = Math.max(a.freeze, 14); t.startMove('riposte', { counter: true }); return 'parried';
    }
    if (melee && !h.execution && !h.unblockable && t.status.has('spearGuard') && facing > 0) { this.bus.emit('block', { ...ids, perfect: true }); a?.knock(-nx * 3, -nz * 3); if (a) a.freeze = 6; return 'blocked'; }

    const verdict = h.execution ? 'none' : t.guard.judge(facing, h.unblockable);
    if (verdict === 'parry') {
      this.bus.emit('parry', ids); t.guard.riposte = RIPOSTE_TICKS; t.gainEnergy(10); t.machine.enter('PARRY'); t.begin('parry', `${t.weapon}_parry`, ACTION_TICKS.parry); t.freeze = 5; if (t.role === 'player' || a?.role === 'player') this.slow(0.28, 34);
      if (melee && a) { a.halt(); a.posture -= 30 + h.guard; if (a.posture <= 0) this.breakGuard(a); else if (a.role === 'boss') { a.act = null; a.stagger(34, false); } else a.stagger(52, false); } return 'parried';
    }
    if (verdict === 'perfect') { this.bus.emit('block', { ...ids, perfect: true }); t.guard.riposte = RIPOSTE_TICKS * 0.6; t.gainEnergy(4); t.freeze = 4; if (melee && a) a.freeze = Math.max(a.freeze, 7); return 'blocked'; }

    const roll = this.random(), stats = a?.stats, base = { base: h.damage, strength: stats?.strength ?? 1, weaponPower: a?.weaponPower ?? 1, critChance: (stats?.critChance ?? 0) + (h.execution ? 1 : 0), critDamage: h.execution ? 1 : stats?.critDamage ?? 1.5, defense: t.stats.defense, taken: t.status.taken * (t.role === 'player' ? this.options.enemyDamage : 1), comboHits: h.execution ? 0 : t.punished, counter: h.counter, charge: h.charge, bonus: h.bonus, backstab: melee && facing < -0.45, element: h.element, resist: t.resist, roll };
    if (verdict === 'block') {
      const { amount } = computeDamage({ ...base, blocked: true }); t.health = Math.max(1, t.health - amount); t.strain(); t.spendStamina(h.guard * 0.55); t.posture -= h.guard * (t.stamina <= 0 ? 2 : 1); t.knock(nx * h.knockback * 0.5, nz * h.knockback * 0.5); t.freeze = 3; if (a && melee) a.freeze = Math.max(a.freeze, 3);
      if (t.posture <= 0) { this.breakGuard(t); return 'blocked'; }
      t.begin('guardHit', `${t.weapon}_guardHit`, ACTION_TICKS.guardHit); this.bus.emit('block', { ...ids, perfect: false }); return 'blocked';
    }

    const { amount, crit } = computeDamage(base); let left = amount;
    if (t.barrier && !h.execution) {
      const soak = Math.min(t.barrier.amount, left); t.barrier.amount -= soak; left -= soak; this.bus.emit('absorb', { target: t.id, at }); const kind = t.barrier.kind;
      if (kind === 'celestial') t.gainEnergy(soak * 0.33);
      if (melee && a) { if (kind === 'fire') a.status.add({ id: 'burn', duration: 180, power: 8, source: t.id }); if (kind === 'ice') a.status.add({ id: 'chill', duration: 150 }); }
      if (t.barrier.amount <= 0) this.endBarrier(t, true); if (left <= 0) return 'absorbed';
    }
    if (melee && a && t.status.has('thunderCounter') && !alreadyReflected) { this.bus.emit('teleport', { actor: -1, from: t.centre, to: a.centre, element: 'thunder' }); this.strike(t, a, { source: 'area', damage: 26, guard: 20, knockback: 3, element: 'thunder', heavy: true, from: t.position, at: a.centre, status: { id: 'stun', duration: 46, power: 1 } }, true); }

    t.health = Math.max(0, t.health - left); if (t.health < 0.05) t.health = 0;
    t.punished++; t.strain(); if (a) { a.combo.add(left); a.gainEnergy(left * (melee ? 0.22 : 0.12)); } t.gainEnergy(left * 0.08);
    if (h.status) { const on = t.status.add({ ...h.status, source: a?.id ?? -1 }); if (on) this.bus.emit('status', { actor: t.id, status: h.status.id, on: true }); }
    const killed = t.health <= 0;
    this.bus.emit('hit', { ...ids, damage: Math.max(1, Math.round(left)), crit: crit && !h.execution, heavy: !!h.heavy || crit, counter: !!h.counter, element: h.element, killed, combo: a?.combo.hits ?? 0 });
    const stop = h.execution ? 14 : h.heavy ? 8 : crit ? 7 : 4; t.freeze = Math.max(t.freeze, stop); if (a && melee) a.freeze = Math.max(a.freeze, stop);
    const steady = t.status.has('immovable') || t.status.has('ironBody'), shove = (h.pull ? -h.pull : h.knockback) * (t.role === 'boss' ? 0.25 : 1) * (steady ? 0 : 1);
    if (killed) { t.halt(); t.knock(nx * Math.max(2, shove), nz * Math.max(2, shove)); t.die(); this.bus.emit('death', { actor: t.id, at: { ...t.position }, byPlayer: a?.role === 'player' }); if (a?.role === 'player' && (t.role === 'boss' || !this.foes(a).length)) this.slow(0.25, 70); return 'hit'; }
    t.posture -= h.guard * (h.execution ? 0 : 0.4); if (t.posture <= 0 && !t.broken) { this.breakGuard(t); return 'hit'; }

    const m = t.move, now = t.act?.t ?? 0, armored = steady || t.status.unstoppable || t.act?.armor || (t.role === 'boss' && !h.execution) || (!!m?.armor && now >= m.armor[0] && now < m.armor[1] && !h.heavy) || (t.role === 'dummy' && t.act?.kind === 'pose');
    t.halt(); t.knock(nx * shove, nz * shove);
    if (armored || t.act?.kind === 'stagger' || t.act?.kind === 'down') return 'hit';
    if ((h.lift ?? 0) > 0 || !t.grounded) { t.launch(Math.max(3.2, (h.lift || 5) * 0.86 ** Math.max(0, t.punished - 1))); t.machine.enter('STAGGER'); t.yaw = Math.atan2(-nx, -nz); t.begin('launched', 'launched', 28); return 'hit'; }
    t.machine.enter('STAGGER'); if (!h.pull) t.yaw = facing > -0.3 ? Math.atan2(-nx, -nz) : t.yaw; t.begin('hit', h.heavy ? 'hitHeavy' : t.punished % 2 ? 'hitA' : 'hitB', h.heavy ? ACTION_TICKS.hitHeavy : ACTION_TICKS.hitLight); return 'hit';
  }
  breakGuard(t: Combatant) { t.posture = 0; t.stagger(t.role === 'boss' ? 150 : t.role === 'player' ? 62 : 130, true); this.bus.emit('guardBreak', { target: t.id, at: t.centre }); }
  damageOverTime(t: Combatant, n: number, element: Element, source: number) {
    if (!t.alive || t.invulnerable) return; const amount = n * (1 - (t.resist[element] ?? 0)); if (amount <= 0) return; t.health = Math.max(0, t.health - amount); const killed = t.health <= 0;
    this.bus.emit('hit', { attacker: source, target: t.id, at: t.centre, damage: Math.max(1, Math.round(amount)), crit: false, heavy: false, counter: false, element, killed, combo: 0 });
    if (killed) { t.die(); this.bus.emit('death', { actor: t.id, at: { ...t.position }, byPlayer: this.actor(source)?.role === 'player' }); }
  }
  endBarrier(t: Combatant, broken: boolean) {
    const b = t.barrier; t.barrier = null; if (!b) return;
    if (b.kind === 'ice') this.area({ owner: t.id, team: t.team, position: t.position, yaw: 0, shape: { kind: 'circle', radius: 4 }, look: 'ice', element: 'ice', delay: 0, duration: 1, interval: 0, damage: broken ? 30 : 16, guard: 18, knockback: 6, status: { id: 'chill', duration: 180, power: 1 } });
    this.bus.emit('status', { actor: t.id, status: 'barrier', on: false });
  }
  slow(scale: number, ticks: number) { this.bus.emit('slowmo', { scale, ticks }); }
  /** Where the leading hand's weapon tip is during an attack, for effects. */
  span(a: Combatant) { return WEAPON_SPAN[a.weapon]; }
  dispose() { this.bus.clear(); this.projectiles.clear(); this.areas.length = 0; this.tasks = []; this.actors.length = 0; this.physics.dispose(); }
}
export const weaponElement = (w: Combatant['weapon']): Element => (w === 'sword' ? 'fire' : w === 'gadha' ? 'thunder' : w === 'bow' ? 'wind' : 'ice');

