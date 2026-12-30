import type { BossInfo } from '../data/enemies';
import { ACTION_TICKS } from '../data/moves';
import type { Vec3 } from '../data/types';
import type { EnemyBrain } from './EnemyAI';
import { PATTERNS, type PatternContext } from './bossPatterns';

/** Runs a boss's phases on top of the ordinary enemy brain. Between patterns it fights like everyone else. */
export class BossController {
  phase = 0;
  private wait: number;
  private lastPattern = '';
  constructor(readonly brain: EnemyBrain, readonly info: BossInfo, private readonly home: Vec3, private readonly summon: (count: number) => void) { this.wait = info.phases[0].every * 40; }
  get phaseName() { return this.info.phases[this.phase].name; }

  think() {
    const b = this.brain, s = b.self, e = b.engine; b.think(); if (!s.alive || !b.foe.alive) return;
    const next = this.info.phases.findIndex((p, i) => i > this.phase && s.health <= s.stats.health * p.at && (this.info.phases[i + 1]?.at ?? 0) * s.stats.health < s.health);
    if (next > this.phase && s.act?.kind !== 'dead' && !s.broken) return this.shift(next);
    if (s.status.disabled || s.broken) return; if (this.wait > 0) { this.wait--; return; } if (!s.free) return;
    const phase = this.info.phases[this.phase], open = phase.patterns.filter((p) => p !== this.lastPattern), id = open[Math.floor(e.random() * open.length)] ?? phase.patterns[0], p = PATTERNS[id]; this.lastPattern = id;
    if (!s.machine.enter('CAST')) return; s.buffer.clear(); s.yaw = s.yawTo(b.foe.position);
    s.begin('pose', `${s.weapon}_${p.clip}`, Math.round(ACTION_TICKS[p.clip] * 1.5), { rate: 1 / 1.5, armor: true }); e.bus.emit('boss', { actor: s.id, kind: 'telegraph', phase: this.phase, name: p.name });
    const c: PatternContext = { engine: e, boss: s, foe: b.foe, phase: this.phase, home: this.home, summon: this.summon }; p.run(c); this.wait = phase.every * 60 / Math.min(1.35, 0.8 + b.skill.powers * 0.25);
  }
  /** Changing phase clears the air: it cannot be hurt, everyone nearby is thrown back, and it comes back angrier. */
  private shift(to: number) {
    const s = this.brain.self, e = this.brain.engine; this.phase = to; s.status.cleanse(); s.machine.enter('CAST'); s.begin('pose', `${s.weapon}_taunt`, ACTION_TICKS.taunt, { armor: true, invulnerable: [0, ACTION_TICKS.taunt] });
    s.status.add({ id: 'enrage', duration: 60 * 60 * 30 }); s.posture = s.stats.posture; this.wait = 110;
    e.area({ owner: s.id, team: s.team, position: s.position, yaw: 0, shape: { kind: 'circle', radius: 8 }, look: 'wind', element: 'wind', delay: 36, duration: 1, interval: 0, damage: 4, guard: 0, knockback: 14, height: 5 }); e.slow(0.35, 60); e.bus.emit('boss', { actor: s.id, kind: 'phase', phase: to, name: this.phaseName });
  }
}
