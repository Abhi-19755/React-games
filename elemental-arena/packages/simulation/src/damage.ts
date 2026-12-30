import { abilityOf, ACTION, RULES, SKILL, WARRIORS, type Element } from '@ea/config';
import { clamp, wrapAngle } from '@ea/shared';
import { byId, facing } from './space';
import { apply, clear, has } from './status';
import type { Fighter, GameEvent, State, StunKind, World } from './types';

export interface Blow {
  by: number; team: number; damage: number; element: Element | null; /** Share of the damage that is elemental and leaks through a block. */ elemental: number;
  /** Where it came from, for blocking and knockback. */ fromX: number; fromZ: number; knockback: number; lift: number; stun: number; poise: number; blockDamage: number;
  heavy: boolean; knockdown?: boolean; guardBreak?: boolean; unblockable?: boolean; groundOnly?: boolean; /** Reaches someone lying down, once, for half. */ low?: boolean; melee?: boolean; source: string; hitStop?: number; x: number; y: number; z: number; /** Damage over time: no stun, no combo, no block. */ tick?: boolean;
}
export type Outcome = 'miss' | 'hit' | 'blocked' | 'parried' | 'dodged' | 'countered' | 'absorbed';

export function setState(f: Fighter, state: State, length = 0) { f.state = state; f.t = 0; f.length = length; if (state !== 'ATTACK' && state !== 'HEAVY_ATTACK') f.move = null; if (state !== 'CAST' && state !== 'ULTIMATE' && state !== 'DASH') f.cast = -1; if (state !== 'STAGGER') f.stun = null; f.hits = []; f.landed = false; f.charging = false; f.charge = 0; f.dodged = false; }
export function stun(f: Fighter, kind: StunKind, ticks: number) { const g = f.guard; setState(f, 'STAGGER', Math.max(1, Math.round(ticks))); f.stun = kind; if (kind === 'guardHit') f.guard = g; else f.guard = 0; f.buffer = null; }
export const gainUlt = (f: Fighter, n: number) => { if (f.state !== 'DEAD') f.ult = clamp(f.ult + n * WARRIORS[f.warrior].stats.ultGain, 0, RULES.ult.max); };

/** How long crowd control may last now. Each use inside the window is worth less, until it does nothing. */
export function control(f: Fighter, ticks: number): number { const share = RULES.control.share[Math.min(f.control.count, RULES.control.share.length - 1)]; f.control.count++; f.control.left = RULES.control.window; return Math.round(ticks * share); }
/** Light blows do not interrupt these moments. */
function armored(f: Fighter): boolean {
  if (has(f, 'stoneArmor')) return true; const m = f.move ? f.armor : null; if (m && f.t >= m[0] && f.t <= m[1]) return true;
  if (f.state === 'ULTIMATE') return true;
  if (f.state === 'CAST') { const n = abilityOf(f.warrior, f.cast).n; return n.armorFrom !== undefined && f.t >= n.armorFrom && f.t <= n.armorTo; }
  return false;
}

/** Everything that hurts a fighter goes through here, on the server as in the browser. */
export function strike(w: World, to: Fighter, b: Blow, out: GameEvent[]): Outcome {
  if (to.state === 'DEAD' || to.team === b.team || w.match.phase !== 'fight') return 'miss';
  if (b.groundOnly && to.y > 0.35) return 'miss';
  // Someone already thrown far enough is left to fall.
  if (!b.tick && to.stun === 'launched' && (to.juggle > RULES.juggle.max || to.combo.hits > RULES.comboMax)) return 'miss';
  const by = byId(w, b.by), foe = by && by.team !== to.team ? by : undefined;
  if (!b.tick) {
    if (to.safe > 0) { if (to.state === 'DODGE' && !to.dodged) { nearMiss(to, out); return 'dodged'; } return 'miss'; }
    if (to.state === 'KNOCKDOWN') { if (!b.low || to.dodged) return 'miss'; to.dodged = true; const d = b.damage * 0.5 * (1 - WARRIORS[to.warrior].stats.defence); hurt(to, d, b, out, foe); if (to.hp > 0) out.push({ type: 'hit', by: b.by, to: to.id, damage: d, element: b.element, x: b.x, y: 0.3, z: b.z, heavy: false, counter: false, source: b.source }); return 'hit'; }
    if (to.state === 'RECOVERY' && to.t < RULES.riseInvulnerable) return 'miss';
    // Thunder Counter waits for exactly this.
    if (to.state === 'CAST' && abilityOf(to.warrior, to.cast).id === 'thunderCounter' && to.t >= abilityOf(to.warrior, to.cast).release && to.t <= abilityOf(to.warrior, to.cast).n.until && foe && !b.unblockable) { counter(w, to, foe, out); return 'countered'; }
  }
  const angle = Math.atan2(b.fromX - to.x, b.fromZ - to.z), front = Math.abs(wrapAngle(angle - to.yaw)) < RULES.block.arc / 2 + 0.25, guarding = to.guard > 0 && (to.state === 'BLOCK' || to.stun === 'guardHit');
  if (guarding && front && !b.unblockable && !b.tick) {
    if (to.guard <= RULES.block.parryWindow && to.state === 'BLOCK') {
      setState(to, 'PARRY', RULES.parry.ticks); to.counter = RULES.parry.counterWindow; to.energy = Math.min(WARRIORS[to.warrior].stats.energy, to.energy + RULES.parry.energy); gainUlt(to, RULES.parry.ult); to.stats.parries++; to.freeze = Math.max(to.freeze, RULES.hitStop.parry);
      if (b.melee && foe) { foe.freeze = Math.max(foe.freeze, RULES.hitStop.parry); stun(foe, 'parried', RULES.parry.attackerStagger); foe.vx = foe.vz = 0; }
      out.push({ type: 'parry', by: to.id, to: b.by, x: b.x, y: b.y, z: b.z }); return 'parried';
    }
    const through = b.damage * (b.elemental * 0.5 + RULES.block.chip) * (1 - WARRIORS[to.warrior].stats.defence); to.hp = Math.max(1, to.hp - through); to.stamina -= b.blockDamage; to.staminaPause = RULES.staminaPause; to.stats.blocked++;
    push(to, b, 0.45); to.freeze = Math.max(to.freeze, RULES.hitStop.blocked); if (foe && b.melee) foe.freeze = Math.max(foe.freeze, RULES.hitStop.blocked);
    if (b.guardBreak || to.stamina <= 0) { to.stamina = Math.max(0, to.stamina); stun(to, 'guardBreak', RULES.guardBreak); out.push({ type: 'guardBreak', to: to.id, by: b.by }); if (!b.guardBreak) return 'blocked'; }
    else { stun(to, 'guardHit', b.heavy ? 14 : 9); out.push({ type: 'blocked', by: b.by, to: to.id, x: b.x, y: b.y, z: b.z, element: b.element }); return 'blocked'; }
  }
  let damage = b.damage, countered = false;
  if (!b.tick) {
    countered = ['ATTACK', 'HEAVY_ATTACK', 'CAST', 'ULTIMATE'].includes(to.state) && !armored(to); if (countered) damage *= RULES.counterBonus;
    damage *= Math.max(RULES.comboFloor, 1 - RULES.comboScaling * Math.max(0, to.combo.hits - 1));
  }
  const armor = has(to, 'stoneArmor'); damage *= (1 - WARRIORS[to.warrior].stats.defence) * (armor ? 1 - armor.power : 1); if (foe?.bot) damage *= SKILL[foe.bot].damage;
  if (w.match.sudden) damage *= 1.3;
  // Water conducts, and puts fires out.
  if (b.element === 'lightning' && has(to, 'wet')) damage *= 1.2; if (b.element === 'water') clear(to, 'burn'); if (b.element === 'fire' && !b.tick) clear(to, 'wet');
  const shield = has(to, 'shield');
  if (shield && !b.tick) { const taken = Math.min(shield.power, damage); shield.power -= taken; damage -= taken; const broke = shield.power <= 0.01; if (broke) clear(to, 'shield'); out.push({ type: 'absorbed', to: to.id, damage: taken, broke }); if (damage < 0.5) { if (foe && b.melee) foe.freeze = Math.max(foe.freeze, RULES.hitStop.blocked); push(to, b, 0.3); return 'absorbed'; } }
  hurt(to, damage, b, out, foe);
  if (b.tick || (to.state as State) === 'DEAD') { if (!b.tick) push(to, b, 1); return 'hit'; }
  out.push({ type: 'hit', by: b.by, to: to.id, damage, element: b.element, x: b.x, y: b.y, z: b.z, heavy: b.heavy, counter: countered, source: b.source });
  to.combo.hits++; to.combo.damage += damage; to.combo.since = 0; to.combo.by = b.by; if (foe) { foe.stats.hits++; foe.stats.best = Math.max(foe.stats.best, to.combo.hits); spirit(foe, to, b, out); }
  const stop = b.hitStop ?? (b.heavy ? RULES.hitStop.heavy : RULES.hitStop.light); to.freeze = Math.max(to.freeze, stop); if (foe && b.melee) foe.freeze = Math.max(foe.freeze, stop);
  react(to, b);
  return 'hit';
}
function hurt(to: Fighter, damage: number, b: Blow, out: GameEvent[], foe: Fighter | undefined) {
  const real = Math.min(to.hp, damage); to.hp -= damage; if (foe) { foe.stats.damage += real; gainUlt(foe, real * RULES.ult.dealt); } gainUlt(to, real * RULES.ult.taken);
  if (to.hp > 0) return; if (to.free) { to.hp = WARRIORS[to.warrior].stats.health; return; }
  to.hp = 0; to.statuses = []; setState(to, 'DEAD', ACTION.death); to.buffer = null; out.push({ type: 'ko', id: to.id, by: b.by });
}
function react(to: Fighter, b: Blow) {
  const stats = WARRIORS[to.warrior].stats, grounded = to.grounded && to.y < 0.05; to.poisePause = RULES.poisePause; to.poise -= b.poise;
  const broken = to.poise <= 0; if (broken) to.poise = stats.poise;
  if (armored(to) && !(broken && b.heavy) && !b.guardBreak) { push(to, b, 0.25); return; }
  const decay = Math.max(RULES.stunFloor, 1 - RULES.stunDecay * Math.max(0, to.combo.hits - 1)); clear(to, 'held');
  // A combo that has run its course ends on the floor, whatever hit last.
  const spent = to.combo.hits >= RULES.comboMax || to.juggle >= RULES.juggle.max;
  if (!grounded) { to.juggle++; const up = spent ? 1.5 : Math.max(b.lift, 4.4) * RULES.juggle.lift ** to.juggle; push(to, b, 0.7); to.vy = up; stun(to, 'launched', 240); return; }
  if (b.lift > 0 && !spent) { to.juggle++; push(to, b, 1); to.vy = b.lift; to.grounded = false; stun(to, 'launched', 240); return; }
  if (b.knockdown || spent) { push(to, b, 1); to.vy = 3.4; to.grounded = false; stun(to, 'launched', 240); return; }
  push(to, b, 1); if (broken) stun(to, 'stagger', RULES.stagger * decay); else stun(to, b.heavy ? 'hitHeavy' : to.combo.hits % 2 ? 'hitA' : 'hitB', b.stun * decay);
}
/** Knockback, along the line from where the blow came. */
export function push(to: Fighter, b: Pick<Blow, 'fromX' | 'fromZ' | 'knockback'>, share: number) {
  let dx = to.x - b.fromX, dz = to.z - b.fromZ, d = Math.hypot(dx, dz); if (d < 0.05) { const f = facing(to); dx = -f.x; dz = -f.z; d = 1; }
  const n = WARRIORS[to.warrior].passive; const k = b.knockback * share * (n.id === 'unbreakable' && to.grounded ? n.n.knockback : 1); to.vx = (dx / d) * k; to.vz = (dz / d) * k;
}
/** A dodge that slipped a blow which would otherwise have landed. Counts once per dodge. */
export function nearMiss(f: Fighter, out: GameEvent[]) { if (f.dodged) return; f.dodged = true; f.stats.dodges++; perfectDodge(f); out.push({ type: 'perfectDodge', by: f.id }); }
function perfectDodge(f: Fighter) {
  const p = WARRIORS[f.warrior].passive, max = WARRIORS[f.warrior].stats.energy; gainUlt(f, RULES.perfectDodge.ult);
  if (p.id === 'flowState') { f.energy = Math.min(max, f.energy + p.n.energy); apply(f, 'haste', p.n.haste, 0.18, f.id); } else f.energy = Math.min(max, f.energy + RULES.perfectDodge.energy);
}
/** Passives that grow with every hit. */
function spirit(f: Fighter, to: Fighter, b: Blow, out: GameEvent[]) {
  const p = WARRIORS[f.warrior].passive;
  if (p.id === 'burningSpirit') { f.spirit = Math.min(p.n.max, f.spirit + 1); f.spiritLeft = p.n.decay; }
  if (p.id === 'staticCharge') { if (f.spirit >= p.n.max && b.melee) { f.spirit = 0; hurt(to, p.n.damage, b, out, f); if ((to.state as State) !== 'DEAD') { apply(to, 'shock', 60, 1, f.id); out.push({ type: 'charged', by: f.id }); } } else f.spirit = Math.min(p.n.max, f.spirit + p.n.perHit); }
}
function counter(w: World, f: Fighter, foe: Fighter, out: GameEvent[]) {
  const n = abilityOf(f.warrior, 3).n, d = facing(foe), x = f.x, z = f.z; f.x = foe.x - d.x * 1.15; f.z = foe.z - d.z * 1.15; f.yaw = foe.yaw; f.vx = f.vz = 0; out.push({ type: 'blink', by: f.id, x, z, tx: f.x, tz: f.z }, { type: 'boom', kind: 'counter', by: f.id, x: foe.x, z: foe.z, r: 1.4 });
  setState(f, 'PARRY', 34); f.safe = 24; f.landed = true;
  strike(w, foe, { by: f.id, team: f.team, damage: n.damage, element: 'lightning', elemental: 1, fromX: f.x, fromZ: f.z, knockback: n.knockback, lift: 0, stun: control(foe, n.stun), poise: 40, blockDamage: 0, heavy: true, unblockable: true, source: 'thunderCounter', hitStop: 11, x: foe.x, y: foe.y + 1.2, z: foe.z }, out);
}
