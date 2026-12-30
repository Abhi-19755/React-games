import type { Combatant } from '../characters/Combatant';
import type { CombatEngine } from '../combat/CombatEngine';
import { BOSSES, ENEMIES, enemyStats, SKILL, type BossId, type BossInfo, type EnemyId, type EnemyInfo } from '../data/enemies';
import type { Difficulty, Vec3 } from '../data/types';
import { BossController } from './BossController';
import { AttackDirector, EnemyBrain, Observer } from './EnemyAI';

export interface Foe { actor: Combatant; info: EnemyInfo; brain: EnemyBrain; boss: BossController | null; /** Ticks since it died. */ gone: number }
const BODY_TICKS = 260;

/** Creates enemies, runs their brains and clears away the fallen. */
export class EnemyController {
  readonly foes: Foe[] = [];
  private readonly observer: Observer; private readonly director: AttackDirector;
  constructor(private readonly engine: CombatEngine, private readonly player: Combatant, readonly difficulty: Difficulty) { this.observer = new Observer(engine, player); this.director = new AttackDirector(SKILL[difficulty].attackers); }
  get alive() { return this.foes.filter((f) => f.actor.alive).length; }
  get boss() { return this.foes.find((f) => f.boss && f.actor.alive) ?? null; }

  spawn(id: EnemyId, at: Vec3, level: number, alert = true): Foe { return this.make(ENEMIES[id], at, level, alert, false); }
  spawnBoss(id: BossId, at: Vec3, level: number): Foe {
    const info: BossInfo = BOSSES[id], foe = this.make(info, at, level, true, true); foe.boss = new BossController(foe.brain, info, { ...at }, (n) => this.reinforce(info.summons ?? ['soldier'], n, level)); return foe;
  }
  private make(info: EnemyInfo, at: Vec3, level: number, alert: boolean, boss: boolean): Foe {
    const skill = SKILL[this.difficulty], actor = this.engine.add({ name: info.name, role: boss ? 'boss' : 'enemy', team: 2, model: info.model, weapon: info.weapon, scale: info.scale, stats: enemyStats(info, level, skill.health), position: at, yaw: Math.atan2(this.player.position.x - at.x, this.player.position.z - at.z), abilities: info.abilities, resist: info.resist, controlResist: boss ? 0.6 : info.scale > 1.15 ? 0.3 : 0, level });
    const foe: Foe = { actor, info, brain: new EnemyBrain(this.engine, actor, this.player, info.temper, skill, this.observer, this.director, alert), boss: null, gone: 0 }; this.foes.push(foe); return foe;
  }
  private reinforce(ids: readonly EnemyId[], count: number, level: number) {
    // Reinforcements are a pressure tool, not a flood.
    for (let i = 0; i < count && this.alive < 4; i++) { const a = this.engine.random() * Math.PI * 2, x = this.player.position.x + Math.sin(a) * 11, z = this.player.position.z + Math.cos(a) * 11; this.spawn(ids[Math.floor(this.engine.random() * ids.length)], { x, y: this.engine.ground(x, z, this.player.position.y) + 0.1, z }, level); }
  }
  step() {
    this.observer.record();
    for (let i = this.foes.length - 1; i >= 0; i--) { const f = this.foes[i]; if (f.actor.alive) { if (f.boss) f.boss.think(); else f.brain.think(); } else { f.brain.think(); if (++f.gone > BODY_TICKS) { this.engine.remove(f.actor); this.foes.splice(i, 1); } } }
  }
  /** Stands everyone down, for scenes. */
  hush() { for (const f of this.foes) Object.assign(f.actor.intent, { moveX: 0, moveZ: 0, block: false, sprint: false, heavyHeld: false }); }
  clear() { for (const f of this.foes) this.engine.remove(f.actor); this.foes.length = 0; }
  dispose() { this.observer.dispose(); this.clear(); }
}
