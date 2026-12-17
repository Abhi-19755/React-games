import { MAX_ENERGY, MAX_GUARD } from './combatState';
import { CharacterController, type Drive } from './CharacterController';
import { clamp, wrapAngle } from './math';
import type { PhysicsController } from './PhysicsController';
import type { ActionKind, CombatEvent, FighterDefinition, FighterState, HitSpec, MoveId, PlayerInput, Vec3 } from './types';

type Button = 'punch' | 'kick' | 'special' | 'ultimate' | 'jump' | 'low' | 'grab';
const BUTTONS: Button[] = ['ultimate', 'special', 'jump', 'low', 'grab', 'punch', 'kick'];
/** A press still counts this many ticks later, so combos do not need frame-perfect hands. */
const BUFFER = 11;
/** Raising the guard this recently turns a block into a parry. */
export const PARRY_WINDOW = 8;
const DODGE = { length: 26, from: 2, to: 17, speed: 9.5, cooldown: 12 };
/** Longer and safer than a dodge, but it ends with a moment where you can be caught. */
const ROLL = { length: 38, from: 3, to: 25, speed: 8.6, cooldown: 24, rise: 25 };
const DOWN = 34, RISE = 26, GUARD_BREAK = 80, PARRIED = 40, AIR_LANDING = 6, DIVE_LANDING = 15;
const TICK = 1 / 60;

/** One combatant: a CharacterController plus the rules about what it may do right now. */
export class Fighter {
  readonly mover: CharacterController;
  private ticks = 0;
  private length = 0;
  private buffer = new Map<Button, number>();
  private held = new Set<Button>();
  private jumping = false;
  private hitstop = 0;
  private dodgeCooldown = 0;
  private sinceBlocked = 999;
  private dodgeYaw = 0;
  private blockTicks = 0;
  /** Hit windows of the current move that already connected. */
  readonly spent = new Set<number>();
  private contact = false;
  /** Vertical speed ready for the next throw. Each juggle hit lifts less. */
  private juggles = 0;
  /** Ticks of protection left after a boss enrages. */
  private ward = 0;

  constructor(physics: PhysicsController, readonly definition: FighterDefinition, spawn: { position: Vec3; yaw: number }, readonly index: number) {
    this.mover = new CharacterController(physics, definition, spawn);
  }
  get state(): FighterState { return this.mover.state; }
  get move() { const m = this.state.combat.move; return m ? this.definition.moves[m] : null; }
  get moveTicks() { return this.ticks; }
  /** Damage multiplier, including a boss's second wind. */
  get power() { const { combat, boss } = this.definition; return combat.power * (boss && this.state.combat.enraged ? boss.power : 1); }
  private get cooldown() { const { combat, boss } = this.definition; return combat.specialCooldown * (boss && this.state.combat.enraged ? boss.cooldown : 1); }
  get defeated() { return this.state.combat.health <= 0; }

  respawn() {
    this.mover.respawn(); this.ticks = this.length = this.hitstop = this.dodgeCooldown = this.blockTicks = this.juggles = this.ward = 0; this.sinceBlocked = 999;
    this.buffer.clear(); this.spent.clear(); this.contact = this.jumping = false;
  }
  save() {
    return {
      mover: this.mover.save(), combat: { ...this.state.combat }, buffer: [...this.buffer], held: [...this.held], spent: [...this.spent],
      n: [this.ticks, this.length, this.hitstop, this.dodgeCooldown, this.sinceBlocked, this.dodgeYaw, this.blockTicks, this.juggles, this.ward], flags: [this.jumping, this.contact] as [boolean, boolean],
    };
  }
  load(d: ReturnType<Fighter['save']>) {
    this.mover.load(d.mover); Object.assign(this.state.combat, d.combat); this.buffer = new Map(d.buffer); this.held = new Set(d.held);
    this.spent.clear(); d.spent.forEach((i) => this.spent.add(i));
    [this.ticks, this.length, this.hitstop, this.dodgeCooldown, this.sinceBlocked, this.dodgeYaw, this.blockTicks, this.juggles, this.ward] = d.n; [this.jumping, this.contact] = d.flags;
  }
  freeze(ticks: number) { this.hitstop = Math.max(this.hitstop, ticks); }

  private act(action: ActionKind, length = 0, move: MoveId | null = null) {
    const c = this.state.combat;
    Object.assign(c, { action, move, actionTime: 0, actionLength: length * TICK, actionId: c.actionId + 1 });
    this.ticks = 0; this.length = length; this.spent.clear(); this.contact = false;
    if (action === 'free') { c.comboHits = 0; c.comboDamage = 0; this.juggles = 0; }
  }
  private pressed(b: Button) { const age = this.buffer.get(b); return age !== undefined && age <= BUFFER; }
  private take(b: Button) { const ok = this.pressed(b); this.buffer.delete(b); return ok; }
  private begin(id: MoveId, events: CombatEvent[]) {
    this.act('attack', this.definition.moves[id].total, id);
    events.push({ type: 'move', fighter: this.index, move: id });
  }

  step(input: PlayerInput, foe: Fighter | undefined, events: CombatEvent[]) {
    const s = this.state, c = s.combat;
    // Edges are read even while frozen, so a press during impact freeze is not lost.
    for (const b of BUTTONS) {
      if (input[b] && !this.held.has(b)) this.buffer.set(b, 0);
      else if (this.buffer.has(b)) this.buffer.set(b, this.buffer.get(b)! + 1);
      if (input[b]) this.held.add(b); else this.held.delete(b);
    }
    c.frozen = this.hitstop > 0;
    if (c.frozen) { this.hitstop--; return; }

    c.specialCooldown = Math.max(0, c.specialCooldown - TICK);
    if (this.dodgeCooldown > 0) this.dodgeCooldown--;
    if (this.ward > 0) this.ward--;
    if (++this.sinceBlocked > 70 && c.action !== 'stunned') c.guard = Math.min(MAX_GUARD, c.guard + 32 * TICK);

    const toFoe = foe && !foe.defeated ? Math.atan2(foe.state.position.x - s.position.x, foe.state.position.z - s.position.z) : undefined;
    if (c.action === 'free' || c.action === 'block') this.decide(input, toFoe, foe, events);
    else if (c.action === 'attack') this.followUp(events);
    // Come out of a roll straight into a low kick.
    else if (c.action === 'roll' && this.ticks >= ROLL.rise && (this.pressed('low') || this.pressed('kick'))) { this.take('low'); this.take('kick'); if (toFoe !== undefined) s.yaw = toFoe; this.dodgeCooldown = ROLL.cooldown; this.begin('low', events); }

    const drive = this.drive(input, toFoe, foe);
    this.mover.step({ ...input, jump: this.jumping }, TICK, drive);
    if (!input.jump || s.velocity.y <= 0) this.jumping = false;
    this.advance(events);
  }

  private decide(input: PlayerInput, toFoe: number | undefined, foe: Fighter | undefined, events: CombatEvent[]) {
    const s = this.state, c = s.combat, dir = Math.hypot(input.moveX, input.moveZ) > 0.2;
    if (s.grounded) {
      if (c.energy >= MAX_ENERGY && this.take('ultimate')) { c.energy = 0; foe?.freeze(34); this.heal(this.definition.moves.ultimate.heal ?? 0); return this.begin('ultimate', events); }
      if (c.specialCooldown <= 0 && this.take('special')) { c.specialCooldown = this.cooldown; return this.begin('special', events); }
    }
    if (this.pressed('jump')) {
      // Space with a direction dodges. Sprinting, or standing still, jumps.
      if (dir && !input.run && s.grounded) {
        if (this.dodgeCooldown <= 0) {
          this.take('jump'); this.act('dodge', DODGE.length); this.dodgeYaw = Math.atan2(input.moveX, input.moveZ);
          const rel = wrapAngle(this.dodgeYaw - s.yaw), side = Math.abs(rel);
          c.dodge = side < Math.PI / 4 ? 'F' : side > (Math.PI * 3) / 4 ? 'B' : rel > 0 ? 'L' : 'R';
          events.push({ type: 'dodge', fighter: this.index, position: { ...s.position } }); return;
        }
      } else if (this.mover.canJump && c.action === 'free') { this.take('jump'); this.jumping = true; return; }
    }
    if (this.take('low')) {
      if (!s.grounded) return this.begin('dive', events);
      if (!dir) { this.square(toFoe); return this.begin('low', events); }
      if (input.run) { this.square(toFoe); return this.begin('slide', events); }
      if (this.dodgeCooldown <= 0) {
        this.act('roll', ROLL.length); this.dodgeYaw = Math.atan2(input.moveX, input.moveZ); s.yaw = this.dodgeYaw;
        events.push({ type: 'dodge', fighter: this.index, position: { ...s.position } }); return;
      }
    }
    if (s.grounded && this.take('grab')) { this.square(toFoe); return this.begin('throw', events); }
    for (const b of ['punch', 'kick'] as const) if (this.take(b)) {
      this.square(toFoe);
      return this.begin(!s.grounded ? 'air' : input.run ? (b === 'punch' ? 'hp' : 'hk') : b === 'punch' ? 'p1' : 'k1', events);
    }
    if (input.block && s.grounded) { if (c.action !== 'block') { this.act('block'); this.blockTicks = 0; } else this.blockTicks++; }
    else if (c.action === 'block') this.act('free');
  }

  /** Snaps most of the way round to the opponent as an attack begins. */
  private square(toFoe: number | undefined) { const s = this.state; if (toFoe !== undefined) s.yaw = wrapAngle(s.yaw + clamp(wrapAngle(toFoe - s.yaw), -0.9, 0.9)); }

  private followUp(events: CombatEvent[]) {
    const m = this.move!, c = this.state.combat, out = m.hits.length ? m.hits[m.hits.length - 1].to : Infinity;
    if (this.ticks < out) return;
    // Specials and ultimates cancel a strike only if it touched something.
    if (this.contact && m.id !== 'special' && m.id !== 'ultimate' && this.state.grounded) {
      if (c.energy >= MAX_ENERGY && this.take('ultimate')) { c.energy = 0; this.heal(this.definition.moves.ultimate.heal ?? 0); return this.begin('ultimate', events); }
      if (c.specialCooldown <= 0 && this.take('special')) { c.specialCooldown = this.cooldown; return this.begin('special', events); }
    }
    for (const b of ['punch', 'kick'] as const) { const next = m.chain?.[b]; if (next && this.take(b)) return this.begin(next, events); }
  }

  private drive(input: PlayerInput, toFoe: number | undefined, foe: Fighter | undefined): Drive {
    const s = this.state, c = s.combat, v = s.velocity;
    switch (c.action) {
      case 'free': {
        const running = input.run && Math.hypot(input.moveX, input.moveZ) > 0.05;
        if (toFoe === undefined || running || !s.grounded) return { control: 1, brake: 0 };
        // Squared up to the opponent, backing off and circling are a little slower than advancing.
        const ahead = Math.cos(Math.atan2(input.moveX, input.moveZ) - toFoe);
        return { control: ahead > 0.6 ? 1 : 0.82, brake: 0, yaw: toFoe };
      }
      case 'block': return { control: 0.38, brake: 0, yaw: toFoe ?? s.yaw };
      case 'dodge': {
        const speed = DODGE.speed * (1 - (this.ticks / DODGE.length) ** 2);
        v.x = Math.sin(this.dodgeYaw) * speed; v.z = Math.cos(this.dodgeYaw) * speed;
        return { control: 0, brake: 0, yaw: toFoe ?? s.yaw };
      }
      case 'roll': {
        const k = this.ticks / ROLL.length, speed = k < 0.66 ? ROLL.speed : ROLL.speed * Math.max(0, 1 - (k - 0.66) * 3);
        v.x = Math.sin(this.dodgeYaw) * speed; v.z = Math.cos(this.dodgeYaw) * speed;
        return { control: 0, brake: 0, yaw: k > 0.72 && toFoe !== undefined ? toFoe : this.dodgeYaw, turnRate: 16 };
      }
      case 'attack': {
        const m = this.move!, first = m.hits[0]?.from ?? m.projectiles?.[0]?.at ?? 10;
        for (const mo of m.motion ?? []) {
          if (mo.up && this.ticks === mo.from) this.mover.launch(mo.up);
          if (this.ticks < mo.from || this.ticks >= mo.to) continue;
          let speed = mo.speed, yaw = s.yaw;
          if (mo.home && foe && toFoe !== undefined) {
            yaw = toFoe;
            const gap = Math.hypot(foe.state.position.x - s.position.x, foe.state.position.z - s.position.z) - this.definition.body.radius - foe.definition.body.radius - 0.25;
            speed = clamp(gap / 0.12, 0, speed);
          }
          v.x = Math.sin(yaw) * speed; v.z = Math.cos(yaw) * speed;
          return { control: 0, brake: 0, yaw: mo.home ? yaw : s.yaw };
        }
        // Aim can follow the opponent during the wind-up, never once the strike is out.
        return { control: 0, brake: 34, yaw: this.ticks < first - 3 && toFoe !== undefined ? toFoe : s.yaw, turnRate: 6 };
      }
      case 'launched': return { control: 0, brake: 0, yaw: s.yaw };
      default: return { control: 0, brake: 17, yaw: s.yaw };
    }
  }

  private advance(events: CombatEvent[]) {
    const s = this.state, c = s.combat;
    this.ticks++; c.actionTime += TICK;
    const t = this.ticks, done = this.length > 0 && t >= this.length, inv = this.move?.invulnerable;
    const drop = c.move === 'air' ? AIR_LANDING : c.move === 'dive' ? DIVE_LANDING : 0;
    if (c.action === 'attack' && drop && s.grounded && this.length - t > drop) { this.length = t + drop; c.actionLength = this.length * TICK; this.spent.add(0); }
    else if (c.action === 'launched' && s.grounded) {
      events.push({ type: 'land', fighter: this.index, position: { ...s.position } });
      if (this.defeated) this.act('ko'); else { const { comboHits, comboDamage } = c; this.act('down', DOWN); Object.assign(c, { comboHits, comboDamage }); }
    } else if (c.action === 'down' && done) this.act('rise', RISE);
    else if (c.action === 'stunned' && done) { c.guard = MAX_GUARD; this.act('free'); }
    else if (c.action === 'roll' && done) { this.dodgeCooldown = ROLL.cooldown; this.act('free'); }
    else if (c.action === 'dodge' && done) { this.dodgeCooldown = DODGE.cooldown; this.act('free'); }
    else if (done && (c.action === 'attack' || c.action === 'hit' || c.action === 'rise')) this.act('free');
    else if (done && c.action === 'blockstun') { this.act('block'); this.blockTicks = PARRY_WINDOW + 1; }
    c.invulnerable = this.ward > 0 || c.action === 'down' || c.action === 'rise' || c.action === 'ko' || (c.action === 'dodge' && t >= DODGE.from && t < DODGE.to) || (c.action === 'roll' && t >= ROLL.from && t < ROLL.to)
      || (c.action === 'attack' && !!inv && t >= inv[0] && t < inv[1]);
  }

  private heal(n: number) { const c = this.state.combat; c.health = Math.min(c.maxHealth, c.health + n); }
  gain(n: number) { const c = this.state.combat; c.energy = Math.min(MAX_ENERGY, c.energy + n); }
  connected() { this.contact = true; }

  /** Applies a hit that reached this fighter. Returns what it turned into. */
  receive(hit: Omit<HitSpec, 'from' | 'to' | 'shape'>, attacker: Fighter, from: Vec3, position: Vec3, events: CombatEvent[]): 'ignored' | 'hit' | 'blocked' {
    const s = this.state, c = s.combat, ids = { attacker: attacker.index, target: this.index, position, weight: hit.weight };
    // Someone already beaten cannot be beaten again on the way down.
    if (this.defeated) return 'ignored';
    if (c.invulnerable) {
      if (c.action === 'dodge' || c.action === 'roll') events.push({ type: 'evade', fighter: this.index, position });
      return 'ignored';
    }
    const dx = s.position.x - from.x, dz = s.position.z - from.z, d = Math.hypot(dx, dz) || 1, ax = dx / d, az = dz / d;
    const shove = (k: number) => { s.velocity.x = ax * hit.push * k; s.velocity.z = az * hit.push * k; };
    const facing = -(Math.sin(s.yaw) * ax + Math.cos(s.yaw) * az);
    const stop = hit.weight === 'light' ? 4 : hit.weight === 'medium' ? 7 : 11;

    if (hit.grab) {
      if (!s.grounded || c.action === 'hit' || c.action === 'launched' || c.action === 'blockstun') return 'ignored';
      // Two throws at once cancel out.
      if (c.move === 'throw') { for (const f of [this, attacker]) f.act('hit', 20); events.push({ type: 'block', ...ids }); return 'blocked'; }
    } else if ((c.action === 'block' || c.action === 'blockstun') && facing > 0.25) {
      if (c.action === 'block' && this.blockTicks <= PARRY_WINDOW) {
        events.push({ type: 'parry', ...ids }); this.gain(12); this.freeze(12); attacker.freeze(12);
        if (from === attacker.state.position && attacker.state.combat.move !== 'ultimate') { attacker.act('hit', PARRIED); attacker.state.combat.heavyHit = false; }
        return 'blocked';
      }
      c.health = Math.max(1, c.health - hit.damage * attacker.power * 0.12);
      c.guard -= hit.guardDamage; this.sinceBlocked = 0; shove(0.7); this.freeze(stop - 1); attacker.freeze(stop - 1); this.gain(hit.damage * 0.4); attacker.gain(hit.damage * 0.5);
      if (c.guard <= 0) { c.guard = 0; this.act('stunned', GUARD_BREAK); events.push({ type: 'guardbreak', ...ids }); }
      else { this.act('blockstun', 8 + Math.round(hit.damage * 0.9)); events.push({ type: 'block', ...ids }); }
      return 'blocked';
    }

    const move = this.move, armor = move?.armor, counter = c.action === 'attack' && !!move?.hits.length && this.ticks < move.hits[0].from;
    const armored = ((!!armor && this.ticks >= armor[0] && this.ticks < armor[1]) || (c.enraged && c.action === 'attack')) && (hit.weight === 'light' || hit.weight === 'medium');
    // Long combos hit softer, so a good opening hurts without ending the fight.
    const scale = Math.max(0.35, 1 - 0.09 * c.comboHits), damage = hit.damage * attacker.power * scale * (counter ? 1.2 : 1) * (armored ? 0.7 : 1);
    c.health = Math.max(0, c.health - damage);
    if (c.health < 0.05) c.health = 0;
    c.comboHits++; c.comboDamage += damage;
    if (hit.weight !== 'ultimate') attacker.gain(damage * 1.35);
    this.gain(damage * 0.9); this.freeze(stop); attacker.freeze(stop);
    events.push({ type: 'hit', ...ids, damage, counter, combo: c.comboHits, armored });
    if (this.defeated) { events.push({ type: 'ko', fighter: this.index, position }); shove(1); this.mover.launch(Math.max(hit.lift, 5)); this.act('launched'); return 'hit'; }
    const boss = this.definition.boss;
    if (boss && !c.enraged && c.health <= c.maxHealth * boss.at) {
      c.enraged = true; c.energy = Math.max(c.energy, 50); this.ward = 60; this.act('free'); c.invulnerable = true;
      if (attacker.state.grounded) { attacker.act('hit', 34); attacker.state.combat.heavyHit = true; }
      attacker.state.velocity.x = -ax * 9; attacker.state.velocity.z = -az * 9;
      events.push({ type: 'enrage', fighter: this.index, position: { ...s.position } });
      return 'hit';
    }
    if (armored) return 'hit';

    const { comboHits, comboDamage } = c, airborne = !s.grounded || c.action === 'launched';
    shove(1); s.yaw = Math.atan2(-ax, -az); c.heavyHit = hit.weight !== 'light';
    if (hit.lift > 0 || airborne) {
      this.mover.launch(Math.max(2.2, (hit.lift || 4) * 0.78 ** this.juggles)); const j = this.juggles + 1; this.act('launched'); this.juggles = j;
    } else this.act('hit', hit.stun + (counter ? 6 : 0));
    c.comboHits = comboHits; c.comboDamage = comboDamage;
    return 'hit';
  }
}
