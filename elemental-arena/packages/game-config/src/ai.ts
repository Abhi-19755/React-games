import type { Difficulty, WarriorId } from './types';

export interface Skill {
  /** Ticks before the AI notices what an opponent has started to do. Never below human reaction. */
  react: number; reactSpread: number;
  /** Ticks between decisions. */
  think: number;
  /** Chances of answering an attack it has noticed. The rest of the time it is simply hit. */
  block: number; parry: number; dodge: number;
  /** Chance of continuing a combo after each blow, and of choosing the best option rather than a random one. */
  combo: number; wisdom: number;
  /** How quickly it takes the initiative. */
  drive: number; punish: number; ability: number; damage: number;
}
export const SKILL: Record<Difficulty, Skill> = {
  beginner: { react: 34, reactSpread: 16, think: 34, block: 0.14, parry: 0, dodge: 0.05, combo: 0.35, wisdom: 0.3, drive: 0.35, punish: 0.15, ability: 0.3, damage: 0.6 },
  intermediate: { react: 25, reactSpread: 12, think: 24, block: 0.32, parry: 0.03, dodge: 0.14, combo: 0.6, wisdom: 0.5, drive: 0.55, punish: 0.4, ability: 0.5, damage: 0.8 },
  advanced: { react: 19, reactSpread: 8, think: 17, block: 0.44, parry: 0.1, dodge: 0.22, combo: 0.78, wisdom: 0.7, drive: 0.72, punish: 0.65, ability: 0.7, damage: 0.95 },
  master: { react: 15, reactSpread: 6, think: 13, block: 0.48, parry: 0.2, dodge: 0.27, combo: 0.88, wisdom: 0.85, drive: 0.85, punish: 0.82, ability: 0.85, damage: 1 },
  legendary: { react: 13, reactSpread: 4, think: 10, block: 0.46, parry: 0.3, dodge: 0.3, combo: 0.95, wisdom: 0.95, drive: 0.95, punish: 0.95, ability: 0.95, damage: 1.05 },
};
/** What each warrior likes: preferred distance and leanings, multiplied into the utility scores. */
export const TEMPER: Record<WarriorId, { distance: number; melee: number; heavy: number; ranged: number; guard: number; air: number }> = {
  agni: { distance: 2.2, melee: 1.3, heavy: 1, ranged: 0.9, guard: 0.7, air: 0.8 }, varuna: { distance: 4.2, melee: 0.9, heavy: 0.8, ranged: 1.2, guard: 1.3, air: 0.6 },
  prithvi: { distance: 2.4, melee: 1.1, heavy: 1.5, ranged: 0.8, guard: 1, air: 0.3 }, vayu: { distance: 3, melee: 1.1, heavy: 0.8, ranged: 1.1, guard: 0.5, air: 1.7 }, vidyut: { distance: 3.4, melee: 1.15, heavy: 0.9, ranged: 1.15, guard: 0.7, air: 0.8 },
};
