import { ComboCounter, followUp, InputBuffer, type BufferedAction } from '../combat/ComboSystem';
import { CombatStateMachine } from '../combat/CombatStateMachine';
import type { CombatEngine } from '../combat/CombatEngine';
import { Guard } from '../combat/ParrySystem';
import { StatusEffects } from '../combat/StatusEffectSystem';
import { CooldownManager } from '../abilities/CooldownManager';
import { ABILITIES, ABILITY_ORDER, type AbilityId } from '../data/abilities';
import type { CharacterId } from '../data/assets';
import { ACTION_TICKS, MOVES, moveLength, moveOf } from '../data/moves';
import type { Element, MoveKey, MoveSpec, Vec3, WeaponId } from '../data/types';
import type { Body } from '../physics/PhysicsWorld';
import type { Stats } from './CharacterStats';
import { TICK } from '../core/GameLoop';
import { approach, clamp, wrapAngle } from '../shared/math';

/** What a fighter wants to do this tick. The player's keyboard and the enemy AI both speak only this language. */
export interface Intent {
  moveX: number; moveZ: number; sprint: boolean; block: boolean; aim: boolean; heavyHeld: boolean;
  /** Where free-aimed shots go. */
  aimYaw: number; aimPitch: number;
  /** Enemy to face and to steer attacks towards. */
  target: number | null; locked: boolean;
}
export const idleIntent = (): Intent => ({ moveX: 0, moveZ: 0, sprint: false, block: false, aim: false, heavyHeld: false, aimYaw: 0, aimPitch: 0, target: null, locked: false });

export type ActKind = 'move' | 'cast' | 'dodge' | 'roll' | 'guardHit' | 'parry' | 'hit' | 'stagger' | 'launched' | 'down' | 'rise' | 'dead' | 'pose';
export interface Act {
  kind: ActKind; clip: string; length: number; t: number; rate: number; id: number;
  move?: MoveSpec; ability?: AbilityId; charge?: number; victim?: number; yaw?: number; counter?: boolean;
  /** Overrides movement while it lasts, in m/s along `yaw`. */
  drive?: { from: number; to: number; speed: number; yaw?: number };
  invulnerable?: [number, number]; armor?: boolean; done?: () => void;
}
export interface Barrier { amount: number; max: number; ticks: number; kind: 'fire' | 'stone' | 'celestial' | 'ice' }
export type Role = 'player' | 'enemy' | 'boss' | 'dummy';
export interface CombatantSpec {
  name: string; role: Role; team: number; model: CharacterId; weapon: WeaponId; stats: Stats; scale?: number; weaponPower?: number; position: Vec3; yaw: number; level?: number;
  abilities?: readonly AbilityId[]; resist?: Partial<Record<Element, number>>; /** 0..1 resistance to being frozen or stunned. */ controlResist?: number;
}
export const RADIUS = 0.36, HEIGHT = 1.84;
const DODGE = { cost: 16, from: 2, to: 17, speed: 9.8 }, ROLL = { cost: 22, from: 3, to: 25, speed: 7.6 }, JUMP = { cost: 8, speed: 9.2 };
const GRAVITY = 26, SPRINT = 1.55, SPRINT_COST = 11, CHAIN_GRACE = 16;

/** One fighter: movement, the action it is performing, and everything it can gain or lose. */
export class Combatant {
  readonly id: number; readonly name: string; readonly role: Role; readonly team: number; readonly model: CharacterId; readonly scale: number; readonly level: number;
  readonly resist: Partial<Record<Element, number>>; readonly radius: number; readonly height: number; readonly spawn: Vec3;
  readonly machine = new CombatStateMachine(); readonly buffer = new InputBuffer(); readonly guard = new Guard(); readonly combo = new ComboCounter(); readonly cooldowns = new CooldownManager();
  readonly status: StatusEffects; readonly body: Body; readonly intent = idleIntent();
  weapon: WeaponId; weaponPower: number; stats: Stats; abilities: readonly AbilityId[];
  health: number; stamina: number; energy: number; posture: number; barrier: Barrier | null = null;
  readonly position: Vec3; readonly velocity: Vec3 = { x: 0, y: 0, z: 0 }; yaw: number; grounded = true; airTicks = 0;
  act: Act | null = null;
  /** Ticks of impact freeze left. */
  freeze = 0;
  /** Set while posture is broken, which opens the fighter to an execution. */
  broken = false;
  /** Hits taken without recovering. Combos scale down with it, and it ends in a moment of safety. */
  punished = 0; ward = 0;
  infinite = false;
  private actId = 1; private chain: { move: MoveSpec; left: number } | null = null; private sinceGuard = 999; private sinceSpend = 0; private stride = 0; private moveReady = new Map<MoveKey, number>(); private struck = new Set<number>();
  private exhausted = false;
  /** Impulses such as knockback fade; steering does not touch them. */
  private readonly push = { x: 0, z: 0 };

  constructor(readonly engine: CombatEngine, id: number, spec: CombatantSpec) {
    this.id = id; this.name = spec.name; this.role = spec.role; this.team = spec.team; this.model = spec.model; this.weapon = spec.weapon; this.scale = spec.scale ?? 1; this.level = spec.level ?? 1;
    this.stats = spec.stats; this.weaponPower = spec.weaponPower ?? 1; this.resist = spec.resist ?? {}; this.status = new StatusEffects(spec.controlResist ?? 0); this.abilities = spec.abilities ?? ABILITY_ORDER[spec.weapon];
    this.health = spec.stats.health; this.stamina = spec.stats.stamina; this.energy = spec.role === 'player' ? spec.stats.energy * 0.5 : spec.stats.energy; this.posture = spec.stats.posture;
    this.radius = RADIUS * this.scale; this.height = HEIGHT * this.scale; this.position = { ...spec.position }; this.spawn = { ...spec.position }; this.yaw = spec.yaw;
    this.body = engine.physics.createBody(this.radius, this.height, spec.position);
  }
  get alive() { return this.health > 0; }
  get free() { return this.act === null && !this.status.disabled && this.alive; }
  get move() { return this.act?.move ?? null; }
  get tick() { return Math.floor(this.act?.t ?? 0); }
  get blocking() { return this.guard.raised && (this.act === null || this.act.kind === 'guardHit'); }
  get aiming() { return this.weapon === 'bow' && this.intent.aim && (this.act === null || !!this.act.move?.arrows) && this.alive; }
  get sprinting() { return this.act === null && this.intent.sprint && !this.exhausted && !this.guard.raised && this.grounded && Math.hypot(this.velocity.x, this.velocity.z) > this.stats.moveSpeed; }
  get speed() { return Math.hypot(this.velocity.x, this.velocity.z); }
  get target(): Combatant | null { const t = this.intent.target === null ? undefined : this.engine.actor(this.intent.target); return t?.alive ? t : null; }
  get invulnerable() { const a = this.act; return this.ward > 0 || this.status.has('immune') || (!!a?.invulnerable && a.t >= a.invulnerable[0] && a.t < a.invulnerable[1]); }
  get centre(): Vec3 { return { x: this.position.x, y: this.position.y + this.height * 0.58, z: this.position.z }; }
  facing(p: Vec3) { const dx = p.x - this.position.x, dz = p.z - this.position.z, d = Math.hypot(dx, dz) || 1; return (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / d; }
  yawTo(p: Vec3) { return Math.atan2(p.x - this.position.x, p.z - this.position.z); }
  distanceTo(o: { position: Vec3 }) { return Math.hypot(o.position.x - this.position.x, o.position.z - this.position.z); }
  press(a: BufferedAction) { this.buffer.press(a); }

  // ---- resources ----
  spendStamina(n: number): boolean {
    if (this.infinite || n <= 0) return true;
    // One last action is always allowed, then you must catch your breath.
    if (this.stamina <= 0 || this.exhausted) { if (this.role === 'player') this.engine.bus.emit('denied', { reason: 'stamina' }); return false; }
    this.stamina -= n; this.sinceSpend = 0; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; } return true;
  }
  heal(n: number) { if (!this.alive) return; const was = this.health; this.health = Math.min(this.stats.health, this.health + n); if (this.health > was) this.engine.bus.emit('heal', { actor: this.id, amount: Math.round(this.health - was) }); }
  gainEnergy(n: number) { this.energy = clamp(this.energy + n, 0, this.stats.energy); }

  // ---- actions ----
  begin(kind: ActKind, clip: string, length: number, extra: Partial<Act> = {}): Act {
    this.act = { kind, clip, length, t: 0, rate: 1, id: this.actId++, ...extra }; this.struck.clear(); return this.act;
  }
  end() { const a = this.act; this.act = null; if (a?.kind === 'move' && a.move) this.chain = { move: a.move, left: CHAIN_GRACE }; if (a?.kind === 'stagger') { this.broken = false; this.posture = this.stats.posture; } a?.done?.(); }
  startMove(key: MoveKey, extra: Partial<Act> = {}): boolean {
    const m = MOVES[this.weapon][key]; if (!m) return false;
    if ((this.moveReady.get(key) ?? 0) > this.engine.now || !this.spendStamina(m.stamina)) return false;
    const state = m.kind === 'heavy' ? 'HEAVY_ATTACK' : this.chain || this.act?.kind === 'move' ? 'COMBO' : 'ATTACK';
    if (!this.machine.enter(state)) return false;
    this.moveReady.set(key, this.engine.now + m.cooldown); this.chain = null;
    this.begin('move', m.clip, moveLength(m), { move: m, rate: this.stats.attackSpeed * this.status.attackSpeed, charge: 0, ...extra });
    this.aim(1.3); this.engine.bus.emit('swing', { actor: this.id, weapon: this.weapon, key, heavy: m.kind !== 'light' }); return true;
  }
  /** Turns towards whoever the attack is meant for, by at most `most` radians. */
  aim(most: number) {
    const t = this.target ?? this.engine.assist(this), want = t && (this.intent.locked || !this.aiming) ? this.yawTo(t.position) : this.aiming || (this.weapon === 'bow' && this.role === 'player') ? this.intent.aimYaw : Math.hypot(this.intent.moveX, this.intent.moveZ) > 0.2 ? Math.atan2(this.intent.moveX, this.intent.moveZ) : this.yaw;
    this.yaw = wrapAngle(this.yaw + clamp(wrapAngle(want - this.yaw), -most, most));
  }
  knock(x: number, z: number) { this.push.x += x; this.push.z += z; }
  halt() { this.push.x = this.push.z = 0; }
  launch(up: number) { this.velocity.y = up; this.grounded = false; }

  stagger(ticks: number, broken: boolean) {
    if (!this.alive) return; this.machine.enter('STAGGER'); this.broken = broken; this.begin('stagger', 'stagger', ticks); this.chain = null;
  }
  die() {
    this.health = 0; this.machine.enter('DEAD'); this.barrier = null; this.status.clear(); this.broken = false; this.begin('dead', 'death', ACTION_TICKS.death, { t: 0 });
    this.engine.physics.setSolid(this.body, false);
  }
  revive(at: Vec3) {
    this.health = this.stats.health; this.stamina = this.stats.stamina; this.posture = this.stats.posture; this.act = null; this.barrier = null; this.status.clear(); this.machine.reset(); this.buffer.clear(); this.guard.reset(); this.exhausted = this.broken = false; this.halt();
    this.engine.physics.setSolid(this.body, true); this.teleport(at);
  }
  teleport(p: Vec3) { Object.assign(this.position, p); this.velocity.x = this.velocity.y = this.velocity.z = 0; this.engine.physics.teleport(this.body, p); }

  private dodge(roll: boolean): boolean {
    const d = roll ? ROLL : DODGE, cost = d.cost * (this.status.has('windCloak') ? 0.5 : 1) * (this.stats.agility > 1 ? 0.92 : 1);
    if (!this.machine.can('DODGE') || !this.grounded || !this.spendStamina(cost)) return false;
    this.machine.enter('DODGE');
    const moving = Math.hypot(this.intent.moveX, this.intent.moveZ) > 0.2, yaw = moving ? Math.atan2(this.intent.moveX, this.intent.moveZ) : this.yaw + (roll ? 0 : Math.PI);
    const rel = wrapAngle(yaw - this.yaw), side = Math.abs(rel), dir = side < Math.PI / 4 ? 'F' : side > (Math.PI * 3) / 4 ? 'B' : rel > 0 ? 'L' : 'R', extra = this.status.has('windCloak') ? 5 : 0;
    if (roll) this.yaw = yaw;
    this.begin(roll ? 'roll' : 'dodge', roll ? 'roll' : `dodge${dir}`, roll ? ACTION_TICKS.roll : ACTION_TICKS.dodge, { yaw, invulnerable: [d.from, d.to + extra] });
    this.engine.bus.emit('dodge', { actor: this.id, at: { ...this.position } }); return true;
  }

  step() {
    const e = this.engine;
    this.buffer.tick(); this.combo.tick(); this.machine.tick();
    if (this.freeze > 0) { this.freeze--; return; }
    if (this.ward > 0) this.ward--;
    if (this.barrier && --this.barrier.ticks <= 0) e.endBarrier(this, false);
    this.status.tick({ damage: (n, el, src) => e.damageOverTime(this, n, el, src), heal: (n) => this.heal(n) });
    this.cooldowns.tick();
    if (this.alive) this.recover();
    const held = this.intent.block && this.alive && (this.act === null || this.act.kind === 'guardHit') && this.grounded && !this.status.disabled;
    this.guard.tick(held);
    if (this.chain && --this.chain.left <= 0) this.chain = null;
    if (this.alive && !this.status.disabled) this.decide();
    this.locomote(); if (!this.status.disabled) this.advance();
    if (this.act === null && this.alive) this.settle();
  }
  private recover() {
    this.sinceSpend++; this.sinceGuard++;
    if (this.sinceSpend > 34) { this.stamina = Math.min(this.stats.stamina, this.stamina + (this.guard.raised ? 12 : 30) * TICK); if (this.stamina > 26) this.exhausted = false; }
    if (this.sinceGuard > 110 && !this.broken) this.posture = Math.min(this.stats.posture, this.posture + 22 * TICK);
    this.gainEnergy((this.role === 'player' ? 1.6 : 2.4) * TICK);
    if (this.infinite) { this.stamina = this.stats.stamina; this.energy = this.stats.energy; this.exhausted = false; }
    if (this.act === null && this.punished > 0 && this.machine.ticks > 20) this.punished = 0;
  }
  /** Names the resting state from how fast the fighter is moving. */
  private settle() {
    const v = this.speed;
    this.machine.enter(!this.grounded ? 'JUMP' : this.guard.raised ? 'BLOCK' : v < 0.3 ? 'IDLE' : v < 3 ? 'WALK' : v < this.stats.moveSpeed * 1.2 ? 'RUN' : 'SPRINT');
  }
  private decide() {
    const a = this.act, b = this.buffer, e = this.engine;
    if (a?.kind === 'down' && a.t > 12 && b.take('dodge', 'roll')) { this.machine.enter('RECOVERY'); this.begin('rise', 'rise', ACTION_TICKS.rise, { rate: 1.7, invulnerable: [0, 99] }); return; }
    const m = a?.move, casting = a?.kind === 'cast' && a.ability ? ABILITIES[a.ability] : null;
    const open = a === null || a.kind === 'guardHit' || a.kind === 'parry' || (m ? a.t >= m.cancel : casting ? a.t >= casting.at + 10 && !casting.ultimate : (a.kind === 'dodge' && a.t >= 19) || (a.kind === 'roll' && a.t >= 28));
    // A swing that has not started yet can still be abandoned for a dodge.
    const bail = open || (!!m && m.kind !== 'execution' && a!.t < m.startup * 0.45);
    if (bail && b.peek('dodge')) { if (this.dodge(false)) { b.take('dodge'); return; } }
    if (bail && b.peek('roll')) { if (this.dodge(true)) { b.take('roll'); return; } }
    if (!open) return;
    if (!m || a!.t >= m.cancel) { const slot = b.takeAbility(); if (slot !== null && e.abilities.cast(this, slot)) return; }
    if (this.grounded && a === null && b.take('jump')) { if (this.spendStamina(JUMP.cost)) { this.launch(JUMP.speed); this.machine.enter('JUMP'); e.bus.emit('jump', { actor: this.id, at: { ...this.position } }); return; } }
    if (b.peek('light')) {
      const victim = this.grounded && this.role === 'player' ? e.executable(this) : null;
      if (victim) { b.take('light'); return e.execute(this, victim); }
      if (this.guard.riposte > 0 && this.grounded) { b.take('light'); this.guard.riposte = 0; this.startMove('riposte', { counter: true }); return; }
      const prev = m ?? this.chain?.move, next = prev ? followUp(prev, 'light') : null;
      if (m && !next) return;
      b.take('light'); this.startMove(!this.grounded ? 'air' : next ?? (this.sprinting ? 'dash' : 'l1')); return;
    }
    if (b.peek('heavy') && this.grounded) { const prev = m ?? this.chain?.move, next = prev ? followUp(prev, 'heavy') : null; if (m && !next) return; b.take('heavy'); this.startMove(next ?? (this.sprinting ? 'dash' : 'h1')); }
    else if (b.peek('heavy') && !this.grounded && a === null) { b.take('heavy'); this.startMove('air'); }
  }

  private locomote() {
    const i = this.intent, a = this.act, v = this.velocity, e = this.engine; let ix = Number.isFinite(i.moveX) ? i.moveX : 0, iz = Number.isFinite(i.moveZ) ? i.moveZ : 0; const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; }
    const wants = len > 0.08, slow = this.status.speed; let tx = 0, tz = 0, rate = 34, face: number | null = null, turn = 12;
    const canSteer = this.alive && !this.status.disabled && (a === null || a.kind === 'guardHit' || (a.kind === 'cast' && a.clip.endsWith('spinCast')) || (!!a.move?.arrows && this.aiming));
    const foe = this.target;
    if (canSteer) {
      const sprint = i.sprint && wants && !this.guard.raised && !this.exhausted && this.grounded && !this.aiming && a === null;
      if (sprint && !this.infinite) { this.stamina = Math.max(0, this.stamina - SPRINT_COST * TICK); this.sinceSpend = 0; if (this.stamina === 0) this.exhausted = true; }
      const locked = i.locked && foe && !sprint, strafe = locked || this.aiming;
      const top = this.stats.moveSpeed * slow * (this.guard.raised ? 0.42 : this.aiming ? 0.46 : sprint ? SPRINT : strafe ? 0.72 : 1) * (a ? 0.55 : 1);
      tx = ix * top; tz = iz * top; rate = this.grounded ? (wants ? 38 : 46) : 9;
      face = this.aiming && !(locked && foe) ? i.aimYaw : locked ? this.yawTo(foe.position) : wants ? Math.atan2(ix, iz) : null;
    } else if (a?.kind === 'dodge' || a?.kind === 'roll') {
      const k = a.t / a.length, d = a.kind === 'roll' ? ROLL : DODGE, sp = d.speed * (a.kind === 'roll' ? (k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) * 3.3)) : 1 - k * k) * (0.8 + 0.2 * this.stats.agility) * Math.max(0.5, slow);
      tx = Math.sin(a.yaw!) * sp; tz = Math.cos(a.yaw!) * sp; rate = 400; if (a.kind === 'dodge' && i.locked && foe) face = this.yawTo(foe.position);
    } else if (a?.move || a?.kind === 'cast') {
      const m = a.move, s = a.drive ?? m?.step, startup = m?.startup ?? 10;
      if (a.t < startup - 2 && (foe || this.weapon === 'bow')) { face = foe ? this.yawTo(foe.position) : i.aimYaw; turn = m?.arrows ? 14 : 6.5; }
      if (s && a.t >= s.from && a.t < s.to) {
        const yaw = a.drive?.yaw ?? this.yaw; let sp = s.speed * (m ? Math.min(1.2, a.rate) : 1);
        // Drive stops at striking distance instead of running through the opponent.
        if (foe && !a.drive?.yaw) { const gap = this.distanceTo(foe) - this.radius - foe.radius - (this.weapon === 'spear' ? 1.0 : 0.55) * this.scale; if (this.facing(foe.position) > 0.5) sp = clamp(gap * 9, 0, sp); }
        tx = Math.sin(yaw) * sp; tz = Math.cos(yaw) * sp; rate = 900;
      } else rate = this.grounded ? 40 : 3;
    } else rate = this.grounded ? 30 : 1.5;
    const dx = tx - v.x, dz = tz - v.z, gap = Math.hypot(dx, dz); if (gap > 1e-6) { const k = Math.min(1, (rate * TICK) / gap); v.x += dx * k; v.z += dz * k; }
    if (face !== null) this.yaw = wrapAngle(this.yaw + clamp(wrapAngle(face - this.yaw), -turn * TICK, turn * TICK));

    const jumped = v.y > 0; if (this.grounded && !jumped) v.y = 0; else v.y = Math.max(-38, v.y - GRAVITY * TICK);
    const falling = -v.y, ghost = !this.alive || a?.kind === 'dodge' || a?.kind === 'roll' || a?.kind === 'down' || (a?.kind === 'cast' && !!a.drive);
    const px = v.x + this.push.x, pz = v.z + this.push.z, r = e.physics.move(this.body, { x: px * TICK, y: v.y * TICK, z: pz * TICK }, this.grounded && !jumped, ghost);
    this.position.x += r.x; this.position.y += r.y; this.position.z += r.z;
    if (Math.hypot(this.push.x, this.push.z) > 0.01) { const f = approach(Math.hypot(this.push.x, this.push.z), 0, (this.grounded ? 26 : 5) * TICK) / Math.hypot(this.push.x, this.push.z); this.push.x *= f; this.push.z *= f; }
    // Running into something really stops you, and the run cycle with it.
    if (Math.hypot(px, pz) > 0.5 && !ghost) { const got = Math.hypot(r.x, r.z) / TICK, k = got / Math.hypot(px, pz); if (k < 0.55 && a === null) { v.x *= Math.max(k, 0.1); v.z *= Math.max(k, 0.1); } }
    if (v.y > 0 && r.y < v.y * TICK * 0.4) v.y = 0;
    const landed = r.grounded && !jumped && !this.grounded; this.grounded = r.grounded && !jumped; this.airTicks = this.grounded ? 0 : this.airTicks + 1;
    if (landed) this.touchdown(falling);
    if (this.grounded && a === null && this.speed > 1.2) { this.stride += this.speed * TICK; const step = 0.75 + this.speed * 0.13; if (this.stride > step) { this.stride = 0; e.bus.emit('step', { actor: this.id, at: { ...this.position } }); } }
    if (this.position.y < e.killY) { this.teleport(this.spawn); if (this.role === 'player') this.health = Math.max(1, this.health - this.stats.health * 0.15); }
  }
  private touchdown(speed: number) {
    if (speed > 3) this.engine.bus.emit('land', { actor: this.id, at: { ...this.position }, speed });
    if (this.act?.kind === 'launched') { this.machine.enter('KNOCKDOWN'); this.begin('down', 'down', ACTION_TICKS.down, { invulnerable: [22, 99] }); }
    else if (this.act === null && speed > 13 && this.alive) this.begin('pose', 'land', ACTION_TICKS.land);
    this.velocity.y = 0;
  }

  /** Moves the current action forward, tick by tick, so nothing is skipped when an attack is sped up. */
  private advance() {
    const a = this.act; if (!a) return;
    const m = a.move;
    if (m?.charge && this.intent.heavyHeld && a.t >= m.charge.at && a.t < m.charge.at + 1 && (a.charge ?? 0) < m.charge.max) { a.charge = (a.charge ?? 0) + 1; if (a.charge % 15 === 0) this.engine.bus.emit('charge', { actor: this.id, level: a.charge / m.charge.max }); return; }
    if (a.kind === 'launched' && a.t >= a.length - 1) { if (this.grounded && this.velocity.y <= 0) this.touchdown(0); return; }
    if (a.kind === 'move' && m?.kind === 'air' && a.t >= m.startup + m.active - 2 && !this.grounded && !m.arrows) return;
    const before = Math.floor(a.t); a.t += a.rate;
    for (let t = before + 1; t <= Math.floor(a.t) && this.act === a; t++) { if (m) this.engine.moveTick(this, a, m, t, this.struck); if (a.kind === 'cast') this.engine.abilities.tick(this, a, t); }
    if (this.act === a && a.t >= a.length) {
      if (a.kind === 'dead') { a.t = a.length; return; }
      if (a.kind === 'down') { this.machine.enter('RECOVERY'); this.begin('rise', 'rise', ACTION_TICKS.rise, { invulnerable: [0, 99] }); return; }
      if (a.kind === 'hit' && this.punished >= 5) { this.ward = 26; this.punished = 0; }
      this.end();
    }
  }
  struckBy(id: number) { return this.struck.has(id); }
  /** Called when a block, parry or hit resets how soon posture recovers. */
  strain() { this.sinceGuard = 0; }
  equip(w: WeaponId, power: number, abilities: readonly AbilityId[] = ABILITY_ORDER[w]) { if (!this.free) return false; this.weapon = w; this.weaponPower = power; this.abilities = abilities; this.cooldowns.reset(); this.chain = null; return true; }
  riposteSpec() { return moveOf(this.weapon, 'riposte'); }
}
