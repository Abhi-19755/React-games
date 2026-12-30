import type { Combatant } from '../characters/Combatant';
import type { CombatEngine } from '../combat/CombatEngine';
import { ABILITIES } from '../data/abilities';
import type { Skill, Temper } from '../data/enemies';
import { MOVES } from '../data/moves';
import type { Vec3 } from '../data/types';
import { areaContains } from '../physics/CollisionManager';
import { act, selector, sequence, utility, when, type Node } from './BehaviorTree';

/** What can be seen of a fighter from outside. */
interface Glimpse { x: number; z: number; attacking: boolean; heavy: boolean; left: number; recovering: boolean; reach: number; blocking: boolean; broken: boolean; helpless: boolean; health: number }
const MEMORY = 48;

/** The player's recent past and habits. One is shared by everyone fighting the same player. */
export class Observer {
  private readonly seen: Glimpse[] = [];
  /** 0..1 running estimates of how the player tends to fight. */
  blocks = 0.3; dodges = 0.3; aggression = 0.4;
  private readonly off: (() => void)[] = [];
  constructor(engine: CombatEngine, readonly subject: Combatant) {
    const learn = (k: 'blocks' | 'dodges' | 'aggression', to: number) => { this[k] += (to - this[k]) * 0.12; };
    this.off.push(engine.bus.on('block', (e) => { if (e.target === subject.id) { learn('blocks', 1); learn('dodges', 0); } }), engine.bus.on('parry', (e) => { if (e.target === subject.id) learn('blocks', 1); }), engine.bus.on('evade', (e) => { if (e.actor === subject.id) { learn('dodges', 1); learn('blocks', 0); } }), engine.bus.on('swing', (e) => { if (e.actor === subject.id) learn('aggression', 1); }), engine.bus.on('hit', (e) => { if (e.target === subject.id) { learn('blocks', 0.2); learn('dodges', 0.2); } }));
  }
  record() {
    const s = this.subject, m = s.move, t = s.act?.t ?? 0; this.aggression *= 0.9995;
    this.seen.push({ x: s.position.x, z: s.position.z, attacking: !!m && t < m.startup + m.active, heavy: !!m && m.kind !== 'light', left: m ? m.startup - t : 0, recovering: !!m && t >= m.startup + m.active && t < m.startup + m.active + m.recovery * 0.7, reach: m?.range ?? 0, blocking: s.blocking, broken: s.broken, helpless: s.status.disabled || s.act?.kind === 'stagger', health: s.health / s.stats.health });
    if (this.seen.length > MEMORY) this.seen.shift();
  }
  /** The world as it looked `delay` ticks ago. */
  ago(delay: number): Glimpse | undefined { return this.seen[Math.max(0, this.seen.length - 1 - Math.min(delay, MEMORY - 1))]; }
  dispose() { this.off.forEach((f) => f()); }
}
/** Hands out turns, so a crowd presses in without everyone swinging at once. */
export class AttackDirector {
  private readonly holders = new Map<number, number>();
  constructor(private readonly limit: number) {}
  request(id: number, now: number, ticks = 120): boolean { for (const [k, until] of this.holders) if (until < now) this.holders.delete(k); if (this.holders.has(id)) return true; if (this.holders.size >= this.limit) return false; this.holders.set(id, now + ticks); return true; }
  release(id: number) { this.holders.delete(id); }
  get active() { return this.holders.size; }
}

export class EnemyBrain {
  /** False until it notices the player: it patrols, and can be ambushed. */
  alert: boolean;
  rest = 0; chainLeft = 0; private idle = 0; private orbit = 1; private orbitLeft = 0; private judged = -1; private wary = 0; private hold = 0; private way: Vec3 | null = null; private wait = 0; private blockLeft = 0; private lastHealth: number; private riposteAt = -1;
  constructor(readonly engine: CombatEngine, readonly self: Combatant, readonly foe: Combatant, readonly temper: Temper, readonly skill: Skill, readonly observer: Observer, readonly director: AttackDirector, alert = true) {
    this.alert = alert; this.lastHealth = self.health; this.rest = 30 + this.random() * 60; this.orbit = this.random() < 0.5 ? -1 : 1;
  }
  random() { return this.engine.random(); }
  get distance() { return this.self.distanceTo(this.foe) - this.self.radius - this.foe.radius; }
  get view() { return this.observer.ago(this.skill.reaction); }
  private get reach() { const m = MOVES[this.self.weapon].l1!; return this.self.weapon === 'bow' ? 26 : m.range * this.self.scale - 0.5; }
  /** Moves towards a world direction. */
  private walk(x: number, z: number, sprint = false) { const l = Math.hypot(x, z) || 1, i = this.self.intent; i.moveX = x / l; i.moveZ = z / l; i.sprint = sprint; }
  private toFoe() { return { x: this.foe.position.x - this.self.position.x, z: this.foe.position.z - this.self.position.z }; }

  think() {
    const s = this.self, i = s.intent; i.moveX = i.moveZ = 0; i.sprint = i.block = i.heavyHeld = i.aim = false;
    if (!s.alive) { this.director.release(s.id); return; }
    if (s.health < this.lastHealth) { this.alert = true; if (this.random() < 0.3) this.wary = 40; } this.lastHealth = s.health;
    if (this.rest > 0) this.rest--; if (this.wary > 0) this.wary--; if (this.hold > 0) { this.hold--; i.heavyHeld = true; }
    if (!this.foe.alive) { i.locked = false; i.target = null; return; }
    i.target = this.alert ? this.foe.id : null; i.locked = this.alert; i.aimYaw = s.yawTo(this.foe.position); TREE(this);
  }

  // ---- senses ----
  /** Sees, hears, or eventually grows suspicious and comes looking. */
  notices() { if (++this.idle > 1100) return true; const d = s2(this), sees = this.self.facing(this.foe.position) > -0.1; return d < 8 || (d < 26 && sees) || (d < 34 && sees && this.foe.sprinting); }
  /** Standing in something that is about to go off. */
  danger() { return this.engine.areas.find((a) => a.team !== this.self.team && (a.damage > 0 || !!a.status) && a.age > this.skill.reaction * 0.7 && a.age < a.delay + a.duration && areaContains({ ...a, height: 6 }, Math.max(0, a.age - a.delay), this.self.position, this.self.radius + 0.4)); }
  incomingShot() { return this.engine.projectiles.active.find((p) => { if (p.team === this.self.team || p.age < this.skill.reaction * 0.5) return false; const dx = this.self.position.x - p.position.x, dz = this.self.position.z - p.position.z, v = Math.hypot(p.velocity.x, p.velocity.z) || 1, along = (dx * p.velocity.x + dz * p.velocity.z) / v; return along > 0 && along < v * 0.35 && Math.abs(dx * p.velocity.z - dz * p.velocity.x) / v < this.self.radius + p.radius + 0.3; }); }
  /** One decision per enemy attack, made when it is noticed. */
  threatened() { const v = this.view; if (!v?.attacking || this.distance > v.reach + 0.9) return false; const id = this.foe.act?.id ?? -1; if (id === this.judged) return false; this.judged = id; return true; }

  // ---- actions ----
  evade(away: Vec3) {
    const s = this.self, dx = s.position.x - away.x, dz = s.position.z - away.z, l = Math.hypot(dx, dz); const side = this.random() < 0.5 ? 1 : -1;
    if (l > 0.5) this.walk(dx + dz * side * 0.5, dz - dx * side * 0.5); else this.walk(Math.cos(s.yaw) * side, -Math.sin(s.yaw) * side); s.press('dodge');
  }
  defend() {
    const s = this.self, k = this.skill, eager = Math.min(0.96, k.defend + (this.observer.aggression - 0.4) * 0.35 * k.learning + (this.wary ? 0.2 : 0)); if (!s.free && s.act?.kind !== 'guardHit' && !s.blocking) return;
    if (this.random() > eager) return;
    const heavy = this.foe.move?.kind !== 'light';
    if (s.weapon !== 'bow' && this.random() < this.temper.guard * (heavy ? 0.6 : 1)) {
      // A parry needs the guard to go up just before contact, so the good ones wait.
      const contact = (this.foe.move?.startup ?? 0) - (this.foe.act?.t ?? 0); this.blockLeft = 34 + this.random() * 20; this.riposteAt = this.random() < k.parry && contact > 5 ? this.engine.now + Math.max(0, contact - 4) : -1;
    } else if (s.stamina > 24) this.evade(this.foe.position);
  }
  holdGuard() {
    if (this.blockLeft <= 0) return false; this.blockLeft--; if (this.riposteAt > this.engine.now) return true; this.self.intent.block = true;
    if (this.self.guard.riposte > 0 && this.random() < this.skill.punish) { this.blockLeft = 0; this.self.press('light'); } return true;
  }
  light() { this.chainLeft = Math.floor(this.random() * this.skill.combo * 1.25); this.self.press('light'); this.spend(1); }
  heavy() {
    this.self.press('heavy'); // Players who always dodge early meet a blow that is held back.
    if (this.random() < this.observer.dodges * this.skill.learning) this.hold = 14 + this.random() * 22; this.spend(1.3);
  }
  spend(k: number) { this.rest = this.skill.rest * 60 * k * (0.7 + 0.6 * this.random()) * (1.35 - this.temper.aggression * 0.5); }
  power(kind: 'offense' | 'defense'): number {
    // Best power that would actually reach, or -1.
    let best = -1, score = 0; const s = this.self, d = this.distance;
    s.abilities.forEach((id, slot) => { const a = ABILITIES[id]; if (a.kind !== kind || this.engine.abilities.blocked(s, slot)) return; const v = kind === 'offense' ? (d < a.range * 0.92 ? 0.6 + 0.4 * this.random() + (a.range > 6 && d > 5 ? 0.4 : 0) + (a.range < 5 && d < 3.5 ? 0.3 : 0) : 0) : 0.5 + this.random() * 0.5; if (v > score) { score = v; best = slot; } }); return best;
  }
  approach() {
    const s = this.self, d = this.distance, want = this.temper.distance * (this.director.request(s.id, this.engine.now) && this.rest < 30 ? 0.6 : 1), f = this.toFoe();
    if (--this.orbitLeft <= 0) { this.orbitLeft = 60 + this.random() * 110; if (this.random() < 0.5) this.orbit *= -1; }
    const spread = this.separation();
    if (d > want + 9 && s.weapon !== 'bow') return this.walk(f.x + spread.x * 2, f.z + spread.z * 2, d > 13);
    const l = Math.hypot(f.x, f.z) || 1, fx = f.x / l, fz = f.z / l, pull = Math.max(-1, Math.min(1, (d - want) / (s.weapon === 'bow' ? 5 : 1.6))), turn = this.orbit * this.temper.circling * (1 - Math.abs(pull) * 0.5), x = fx * pull + fz * turn + spread.x, z = fz * pull - fx * turn + spread.z;
    if (Math.hypot(x, z) > 0.16) this.walk(x, z);
  }
  /** Keeps allies from standing inside one another. */
  private separation() { let x = 0, z = 0; for (const o of this.engine.actors) { if (o === this.self || o.team !== this.self.team || !o.alive) continue; const dx = this.self.position.x - o.position.x, dz = this.self.position.z - o.position.z, d = Math.hypot(dx, dz); if (d < 3.4 && d > 0.01) { x += (dx / d) * (3.4 - d) * 0.5; z += (dz / d) * (3.4 - d) * 0.5; } } return { x, z }; }
  retreat() { const f = this.toFoe(); this.walk(-f.x + f.z * this.orbit * 0.4, -f.z - f.x * this.orbit * 0.4); }
  patrol() {
    const s = this.self; if (this.wait > 0) { this.wait--; return; }
    if (!this.way || Math.hypot(this.way.x - s.position.x, this.way.z - s.position.z) < 1.2) { const a = this.random() * Math.PI * 2, r = 3 + this.random() * 7; this.way = { x: s.spawn.x + Math.sin(a) * r, y: 0, z: s.spawn.z + Math.cos(a) * r }; this.wait = 60 + this.random() * 120; return; }
    const dx = this.way.x - s.position.x, dz = this.way.z - s.position.z, l = Math.hypot(dx, dz) || 1; s.intent.moveX = (dx / l) * 0.32; s.intent.moveZ = (dz / l) * 0.32;
  }
  get canHit() { return this.distance < this.reach; }
  get ready() { return this.rest <= 0 && this.self.free && this.director.request(this.self.id, this.engine.now); }
}
const s2 = (b: EnemyBrain) => b.self.distanceTo(b.foe);

const attackChoice = utility<EnemyBrain>([
  { score: (b) => (b.canHit && b.self.weapon !== 'bow' ? 0.5 + (b.view?.blocking ? -0.2 : 0.15) : b.self.weapon === 'bow' && b.distance < 30 ? 0.6 : 0), run: act((b) => b.light()) },
  // Guard breakers against people who turtle.
  { score: (b) => (b.canHit || (b.self.weapon === 'bow' && b.distance < 34) ? b.temper.heavy + (b.view?.blocking ? 0.3 : 0) + (b.view?.helpless ? 0.6 : 0) + b.observer.blocks * 0.35 * b.skill.learning : 0), run: act((b) => b.heavy()) },
  { score: (b) => (b.self.weapon !== 'bow' && b.distance > b.temper.distance && b.distance < 5.2 ? 0.35 * b.temper.aggression : 0), run: act((b) => { const f = b.foe.position, s = b.self.position; b.self.intent.moveX = f.x - s.x; b.self.intent.moveZ = f.z - s.z; b.self.intent.sprint = true; b.light(); }) },
  { score: (b) => (b.power('offense') >= 0 ? b.temper.powers * b.skill.powers * (0.55 + b.observer.dodges * 0.2) : 0), run: act((b) => { const slot = b.power('offense'); if (slot < 0) return 'failure'; b.self.press(`ability${slot}`); b.spend(1.4); return 'success'; }) },
]);
/** Priorities, highest first. */
const TREE: Node<EnemyBrain> = selector<EnemyBrain>(
  sequence(when((b) => !b.alert), act((b) => { if (b.notices()) { b.alert = true; return; } b.patrol(); return 'running'; }), act(() => 'running')),
  when((b) => b.self.status.disabled || b.self.act?.kind === 'stagger' || b.self.act?.kind === 'launched'),
  sequence(when((b) => b.self.free), when((b) => { const d = b.danger(); if (!d || b.random() > b.skill.defend * 0.2) return false; b.evade(d.position); return true; })),
  sequence(when((b) => b.self.free && !!b.incomingShot() && b.random() < b.skill.defend * 0.25), act((b) => { if (b.temper.guard > 0.3 && b.self.weapon !== 'bow') { b.self.intent.block = true; } else b.evade(b.foe.position); })),
  sequence(when((b) => b.threatened()), act((b) => { b.defend(); return 'failure'; })),
  when((b) => b.holdGuard()),
  // Keep a chain going only while it is working.
  sequence(when((b) => b.self.act?.kind === 'move'), act((b) => { const a = b.self.act!, m = a.move!; if (b.chainLeft > 0 && a.t >= m.startup + m.active && a.t < m.cancel + 2 && b.distance < 3.4 * b.self.scale) { b.chainLeft--; b.self.press(b.random() < b.temper.heavy * 0.7 ? 'heavy' : 'light'); } return 'running'; })),
  sequence(when((b) => b.self.free && !!b.view?.recovering && b.canHit && b.self.weapon !== 'bow' && b.random() < b.skill.punish * 0.06), act((b) => b.light())),
  sequence(when((b) => b.self.free && b.self.health < b.self.stats.health * 0.45 && b.random() < 0.012 * b.skill.powers), act((b) => { const slot = b.power('defense'); if (slot < 0) return 'failure'; b.self.press(`ability${slot}`); return 'success'; })),
  sequence(when((b) => b.self.weapon === 'bow' && b.distance < 4.5), act((b) => { const slot = b.power('defense'); if (b.self.free && slot >= 0 && b.random() < 0.05) b.self.press(`ability${slot}`); else if (b.ready && b.distance < 1.6) b.light(); else b.retreat(); })),
  sequence(when((b) => b.self.stamina < 18), act((b) => b.retreat())),
  sequence(when((b) => b.ready), attackChoice),
  act((b) => b.approach()),
);
