import type { CombatSystem } from './CombatSystem';
import type { Fighter } from './Fighter';
import { seeded } from './random';
import { IDLE_INPUT, type ActionKind, type FighterId, type MoveId, type PlayerInput } from './types';

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

/** How good the opponent is. Nothing here bends the rules: it only presses buttons, and sees you late. */
interface Skill {
  /** Ticks between something happening and the AI knowing about it. */
  reaction: number;
  /** Chances to answer an attack it has seen coming. */
  block: number; parry: number; dodge: number;
  /** Chance to raise its guard on a hunch when you are close. */
  hunch: number;
  /** Ticks between decisions while nothing is happening. */
  pace: [number, number];
  /** Chance to carry on a combo, per link, and to cancel into a special. */
  link: number; cancel: number;
  /** Chance to punish a miss it has seen. */
  punish: number;
}
const SKILL: Record<Difficulty, Skill> = {
  easy: { reaction: 30, block: 0.12, parry: 0, dodge: 0.04, hunch: 0.03, pace: [75, 145], link: 0.25, cancel: 0.02, punish: 0.15 },
  normal: { reaction: 15, block: 0.48, parry: 0.06, dodge: 0.16, hunch: 0.14, pace: [22, 50], link: 0.75, cancel: 0.3, punish: 0.6 },
  hard: { reaction: 9, block: 0.66, parry: 0.22, dodge: 0.3, hunch: 0.24, pace: [9, 26], link: 0.96, cancel: 0.65, punish: 0.92 },
};

type Plan = 'close' | 'circle' | 'retreat' | 'strike' | 'heavy' | 'leap' | 'special' | 'wait' | 'low' | 'slide' | 'grab';
/** What the opponent likes to do, whatever the difficulty. */
interface Temper {
  /** Distance it feels comfortable at. */
  range: number;
  /** Relative appetite for each plan, near and far. */
  near: Partial<Record<Plan, number>>; far: Partial<Record<Plan, number>>;
  /** Multipliers on the skill's defensive chances. */
  block: number; dodge: number;
  /** Multiplier on cancelling into the special. Near 0 when that special is too slow to combo. */
  cancel: number;
  /** Gap at which its special works. */
  special: [number, number]; ultimate: number;
  combos: ('punch' | 'kick')[][];
  heavies: ('punch' | 'kick')[];
}
const TEMPER: Record<FighterId, Temper> = {
  // Patient counter-fighter: holds the middle distance and waits for a mistake.
  kiln: {
    range: 2.1, near: { strike: 5, circle: 2, retreat: 1.6, heavy: 1, wait: 1.4, low: 1.2, grab: 0.8 }, far: { close: 4, circle: 2, special: 3, wait: 1, slide: 0.6 },
    block: 1.25, dodge: 0.8, cancel: 1, special: [2, 7.5], ultimate: 3.5, combos: [['punch', 'punch', 'punch'], ['punch', 'punch', 'kick'], ['kick', 'kick']], heavies: ['punch', 'kick'],
  },
  // Bruiser: walks you down and trusts his armour.
  dolmen: {
    range: 1.2, near: { strike: 4, heavy: 3.2, circle: 0.6, wait: 0.5, grab: 1.8, low: 0.6 }, far: { close: 7, special: 2.4, heavy: 0.3 },
    block: 0.6, dodge: 0.45, cancel: 0, special: [2.2, 7], ultimate: 4.2, combos: [['punch', 'punch', 'punch'], ['punch', 'kick', 'kick'], ['kick', 'punch']], heavies: ['punch', 'punch', 'kick'],
  },
  // Skirmisher: never still, darts in from the side and leaves.
  quillon: {
    range: 2.6, near: { strike: 4.5, circle: 3, retreat: 2.2, leap: 1.2, heavy: 1.1, low: 1.6, grab: 0.5 }, far: { close: 4, circle: 3, special: 2.6, leap: 1.6, slide: 2 },
    block: 0.6, dodge: 2, cancel: 1, special: [1.8, 4.6], ultimate: 4.5, combos: [['punch', 'punch', 'kick'], ['kick', 'kick'], ['punch', 'kick', 'punch']], heavies: ['kick', 'kick', 'punch'],
  },
  // Keeps his distance, fills it with arcs, and buries anyone who rushes.
  voltgrave: {
    range: 3.6, near: { strike: 4, heavy: 2, retreat: 2.4, circle: 1, grab: 1.4, low: 0.8 }, far: { special: 4.5, circle: 2, close: 2.6, wait: 0.8 },
    block: 1, dodge: 1, cancel: 0.4, special: [2.2, 10], ultimate: 3.8, combos: [['punch', 'punch', 'kick'], ['punch', 'punch', 'punch'], ['kick', 'punch']], heavies: ['punch', 'kick'],
  },
};

interface Sighting { action: ActionKind; actionId: number; move: MoveId | null; ticks: number; gap: number }

/** Plays one fighter through PlayerInput, exactly as a person or a remote client would. */
export class EnemyAI {
  private readonly random: () => number;
  private readonly skill: Skill;
  private readonly temper: Temper;
  private readonly seen: Sighting[] = [];
  private plan: Plan = 'wait';
  private until = 0;
  private side = 1;
  private tick = 0;
  /** Buttons left in the current string, and the move id we are waiting to see before pressing the next. */
  private string: ('punch' | 'kick')[] = [];
  private pressedFor = -1;
  private answered = -1;
  private guardUntil = 0;
  private stepUntil = 0;
  private dodgeSide = 0;
  private rolling = false;
  /** Ticks spent pushing against something without getting anywhere. */
  private blocked = 0;
  private struck = false;

  constructor(private readonly me: Fighter, private readonly foe: Fighter, private readonly combat: CombatSystem, readonly difficulty: Difficulty, seed = 1) {
    this.random = seeded(seed * 7919 + me.index); this.skill = SKILL[difficulty]; this.temper = TEMPER[me.definition.id];
  }
  private chance(p: number) { return this.random() < p; }
  private between([a, b]: [number, number]) { return Math.round(a + (b - a) * this.random()); }

  think(): PlayerInput {
    const out = { ...IDLE_INPUT }, { me, foe, skill, temper } = this, s = me.state, c = s.combat, f = foe.state;
    this.tick++;
    const dx = f.position.x - s.position.x, dz = f.position.z - s.position.z, centre = Math.hypot(dx, dz) || 1, fx = dx / centre, fz = dz / centre;
    const gap = centre - me.definition.body.radius - foe.definition.body.radius;
    // Memory: act on what was true `reaction` ticks ago.
    this.seen.push({ action: f.combat.action, actionId: f.combat.actionId, move: f.combat.move, ticks: foe.moveTicks, gap });
    if (this.seen.length > skill.reaction + 1) this.seen.shift();
    const view = this.seen[0];
    const walk = (ahead: number, left: number) => { out.moveX = fx * ahead + fz * left; out.moveZ = fz * ahead - fx * left; };
    if (foe.defeated) return out;

    if (c.action === 'attack') { this.carryOn(out, gap); return out; }
    if (c.action === 'hit' || c.action === 'launched' || c.action === 'down' || c.action === 'stunned' || c.action === 'ko') {
      this.string = []; this.plan = 'wait'; this.until = this.tick; this.struck = true; return out;
    }
    if (c.action === 'rise' || c.action === 'dodge' || c.action === 'roll') return out;
    if (this.struck) { this.struck = false; if (this.chance(skill.hunch * 2.2 * temper.block)) this.guardUntil = this.tick + 24; }

    this.defend(view, gap);
    if (this.stepUntil > this.tick) { walk(this.dodgeSide ? 0.1 : -1, this.dodgeSide); if (this.rolling) out.low = true; else out.jump = true; return out; }
    if (this.guardUntil > this.tick) { out.block = true; this.string = []; return out; }

    // Openings come before plans: a broken guard, a whiffed heavy, someone landing in front of you.
    const open = view.action === 'stunned' || (view.action === 'attack' && this.whiffed(view));
    if (open && gap < 2.2 && this.answered !== view.actionId + 0.5) {
      this.answered = view.actionId + 0.5;
      if (this.chance(skill.punish)) this.begin(view.action === 'stunned' && this.chance(0.6) ? 'heavy' : 'strike');
    }
    // Someone hiding behind their guard is asking to be thrown.
    if ((view.action === 'block' || view.action === 'blockstun') && gap < 1.4 && this.plan !== 'grab' && this.answered !== view.actionId + 0.25) { this.answered = view.actionId + 0.25; if (this.chance(skill.punish * 0.6)) this.begin('grab'); }
    const prone = view.action === 'down' || view.action === 'launched' || view.action === 'rise';
    if (prone && this.plan !== 'retreat' && this.plan !== 'circle') { this.string = []; this.begin(this.chance(0.5) ? 'retreat' : 'circle'); }
    if (c.energy >= 100 && gap < temper.ultimate && !prone && view.action !== 'dodge' && this.chance(view.action === 'stunned' || view.action === 'hit' ? 0.3 : 0.014)) { out.ultimate = true; return out; }
    if (this.tick >= this.until) this.choose(gap);

    const reach = me.definition.moves.p1.hits[0].shape, near = (reach.kind === 'front' ? reach.reach : 1.2) - me.definition.body.radius - 0.05;
    switch (this.plan) {
      case 'close': walk(gap > temper.range - 0.5 ? 1 : 0, 0); out.run = gap > 4.5; if (gap < near + 0.25) this.begin('strike'); break;
      case 'circle': walk(gap > temper.range + 0.5 ? 0.6 : gap < temper.range - 0.7 ? -0.5 : 0, this.side); break;
      case 'retreat': walk(-1, this.side * 0.4); break;
      case 'strike': if (gap > near) { walk(1, 0); out.run = gap > 3.2; } else this.press(out, this.string[0]); break;
      case 'heavy': if (gap > near + 0.35) { walk(1, 0); out.run = true; } else { out.run = true; this.press(out, this.string[0]); } break;
      case 'low': if (gap > near + 0.2) walk(1, 0); else out.low = this.tick % 4 < 2; break;
      case 'slide': walk(1, 0); out.run = true; if (gap < 2.7) out.low = this.tick % 4 < 2; break;
      case 'grab': if (gap > near - 0.18) walk(1, 0); else out.grab = this.tick % 4 < 2; break;
      case 'leap':
        // A running jump, then a kick on the way down.
        if (s.grounded) { walk(1, 0); out.run = true; out.jump = gap < 3 && gap > 0.8; } else { walk(1, 0); out.run = true; if (s.velocity.y < 1.5 && gap < (this.side > 0 ? 2.4 : 1.5)) out[this.side > 0 ? 'low' : 'kick'] = this.tick % 4 < 2; if (s.velocity.y < -1 && gap > 2) this.until = this.tick; }
        break;
      case 'special': out.special = c.specialCooldown <= 0 && this.tick % 4 < 2; if (c.specialCooldown > 0) this.until = this.tick; break;
      case 'wait': break;
    }
    // Walked into a ledge or a wreck: hop over it.
    this.blocked = s.grounded && Math.hypot(out.moveX, out.moveZ) > 0.5 && Math.hypot(s.velocity.x, s.velocity.z) < 0.5 && gap > 0.5 ? this.blocked + 1 : s.grounded ? 0 : this.blocked;
    if (this.blocked > 16) { out.run = true; out.jump = true; out.moveX = fx; out.moveZ = fz; if (this.blocked > 22) this.blocked = 0; }
    return out;
  }

  /** Presses for two ticks, releases for two, so every press is a fresh edge. */
  private press(out: PlayerInput, b: 'punch' | 'kick' | undefined) { if (b && this.tick % 4 < 2) out[b] = true; }

  private begin(plan: Plan) {
    const t = this.temper; this.plan = plan; this.side = this.chance(0.5) ? 1 : -1;
    this.until = this.tick + (plan === 'strike' || plan === 'heavy' || plan === 'leap' || plan === 'low' || plan === 'slide' || plan === 'grab' ? 75 : plan === 'close' ? 60 : this.between(this.skill.pace) + (plan === 'circle' ? 24 : 0));
    this.string = plan === 'strike' ? [...t.combos[Math.floor(this.random() * t.combos.length)]] : plan === 'heavy' ? [t.heavies[Math.floor(this.random() * t.heavies.length)]] : [];
    this.pressedFor = -1;
  }

  private choose(gap: number) {
    const t = this.temper, menu = { ...(gap < t.range + 0.7 ? t.near : t.far) };
    if (this.me.state.combat.specialCooldown > 0 || gap < t.special[0] || gap > t.special[1]) delete menu.special;
    const list = Object.entries(menu) as [Plan, number][]; let r = this.random() * list.reduce((n, [, w]) => n + w, 0);
    for (const [p, w] of list) if ((r -= w) <= 0) return this.begin(p);
    this.begin('wait');
  }

  /** Mid-attack: decide once per strike whether the string continues. */
  private carryOn(out: PlayerInput, gap: number) {
    const { me, skill } = this, id = me.state.combat.actionId, m = me.move!;
    if (this.pressedFor !== id) {
      this.pressedFor = id; this.string.shift();
      if (this.string.length && !this.chance(skill.link)) this.string = [];
    }
    const hit = m.hits[0]; if (!hit || me.moveTicks < hit.to - 2) return;
    if (me.spent.size && this.string.length === 0 && me.state.combat.specialCooldown <= 0 && m.id !== 'special' && m.id !== 'ultimate' && gap > 0 && this.chance(skill.cancel * this.temper.cancel * 0.12)) out.special = true;
    // Do not swing at air: drop the string if it was out of reach.
    if (gap > 2.1) this.string = [];
    this.press(out, this.string[0]);
    if (!this.string.length) { this.plan = 'wait'; this.until = this.tick; }
  }

  private whiffed(v: Sighting) { const m = v.move && this.foe.definition.moves[v.move]; return !!m && m.hits.length > 0 && v.ticks > m.hits[m.hits.length - 1].to; }

  private defend(view: Sighting, gap: number) {
    const { skill, temper, me, foe } = this;
    for (const p of this.combat.projectiles) {
      if (p.owner === me.index || this.answered === -p.id) continue;
      const d = Math.hypot(p.position.x - me.state.position.x, p.position.z - me.state.position.z), eta = d / p.spec.speed * 60;
      if (p.age < skill.reaction || eta > 16) continue;
      this.answered = -p.id;
      if (this.chance(skill.dodge * 1.6 * temper.dodge)) this.sidestep(1); else if (this.chance(skill.block * temper.block)) this.guardUntil = this.tick + 26;
      return;
    }
    if (view.action === 'attack' && view.move && this.answered !== view.actionId) {
      const m = foe.definition.moves[view.move], first = m.hits[0]; if (!first) return;
      const reach = first.shape.kind === 'front' ? first.shape.reach : first.shape.radius;
      if (gap > reach + 0.9) return;
      this.answered = view.actionId;
      const left = first.from - foe.moveTicks;
      if (left > 2 && left < 9 && this.chance(skill.parry)) { this.guardUntil = this.tick + left + 8; return; }
      // No guard stops a throw. Step out of it or take it.
      if (first.grab) { if (this.chance(skill.punish * 0.7)) this.sidestep(0); return; }
      // A blow that would break the guard, or nearly, is one to step away from.
      if (first.guardDamage > Math.min(45, me.state.combat.guard - 5) && this.chance(skill.punish)) { this.sidestep(this.chance(0.5) ? 1 : 0); return; }
      if (this.chance(Math.min(0.75, skill.dodge * temper.dodge))) { this.sidestep(this.chance(0.6) ? 1 : 0); return; }
      if (this.chance(Math.min(0.9, skill.block * temper.block))) this.guardUntil = this.tick + m.total - foe.moveTicks + 10;
    } else if (view.action !== 'attack' && gap < 1.1 && this.guardUntil < this.tick && this.plan !== 'strike' && this.plan !== 'heavy' && this.chance((skill.hunch * temper.block) / 28)) this.guardUntil = this.tick + this.between([16, 40]);
  }
  private sidestep(sideways: number) { this.stepUntil = this.tick + 3; this.dodgeSide = sideways ? (this.chance(0.5) ? 1 : -1) : 0; this.rolling = this.chance(0.4); this.string = []; }
}
