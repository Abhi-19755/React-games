import type { Stats } from '../characters/CharacterStats';
import type { AbilityId } from './abilities';
import type { CharacterId } from './assets';
import type { Difficulty, Element, WeaponId } from './types';

/** How a fighter likes to fight. Skill comes from the difficulty instead, so the two can be tuned apart. */
export interface Temper {
  /** Distance it tries to hold between attacks, in metres. */
  distance: number;
  /** 0..1 appetite for attacking, circling, and defending by blocking rather than dodging. */
  aggression: number; circling: number; guard: number; heavy: number;
  /** Uses divine powers this eagerly. */
  powers: number;
}
export interface EnemyInfo {
  id: string; name: string; model: CharacterId; weapon: WeaponId; scale: number; health: number; damage: number; defense: number; speed: number; posture: number; attackSpeed?: number; critChance?: number;
  temper: Temper; abilities: readonly AbilityId[]; xp: number; essence: number; tint?: string; resist?: Partial<Record<Element, number>>; ghost?: boolean;
}
const T = (distance: number, aggression: number, circling: number, guard: number, heavy: number, powers: number): Temper => ({ distance, aggression, circling, guard, heavy, powers });
export const ENEMIES = {
  soldier: { id: 'soldier', name: 'Ancient Soldier', model: 'soldier', weapon: 'sword', scale: 1, health: 82, damage: 0.62, defense: 6, speed: 4.4, posture: 55, temper: T(3.4, 0.45, 0.5, 0.6, 0.15, 0), abilities: [], xp: 24, essence: 10 },
  pikeman: { id: 'pikeman', name: 'Ancient Pikeman', model: 'soldier', weapon: 'spear', scale: 1.02, health: 78, damage: 0.62, defense: 6, speed: 4.3, posture: 55, temper: T(4.4, 0.42, 0.55, 0.6, 0.12, 0), abilities: [], xp: 26, essence: 11 },
  swordWarrior: { id: 'swordWarrior', name: 'Fallen Swordsman', model: 'swordsman', weapon: 'sword', scale: 1.03, health: 135, damage: 0.8, defense: 11, speed: 5, posture: 85, temper: T(3.2, 0.62, 0.45, 0.45, 0.25, 0.4), abilities: ['agniSlash', 'blazingDash'], xp: 48, essence: 20, tint: '#ff3a1c' },
  gadhaBrute: { id: 'gadhaBrute', name: 'Gadha Brute', model: 'gadhaWarrior', weapon: 'gadha', scale: 1.14, health: 210, damage: 0.85, defense: 18, speed: 4.1, posture: 130, temper: T(3.3, 0.5, 0.25, 0.75, 0.5, 0.35), abilities: ['earthSplitter', 'mountainBreaker'], xp: 62, essence: 26, tint: '#ffae2c' },
  archer: { id: 'archer', name: 'Veiled Archer', model: 'archer', weapon: 'bow', scale: 1, health: 92, damage: 0.72, defense: 6, speed: 5.1, posture: 50, temper: T(15, 0.55, 0.7, 0.1, 0.3, 0.35), abilities: ['tripleArrow', 'shadowStep', 'poisonArrow'], xp: 44, essence: 18, tint: '#38ff9a' },
  spearman: { id: 'spearman', name: 'Oathbound Spearman', model: 'spearman', weapon: 'spear', scale: 1.02, health: 140, damage: 0.8, defense: 13, speed: 4.9, posture: 90, temper: T(4.6, 0.58, 0.5, 0.55, 0.2, 0.4), abilities: ['piercingStrike', 'lightningSpear'], xp: 50, essence: 21, tint: '#4aa0ff' },
  guardian: { id: 'guardian', name: 'Elite Guardian', model: 'guardian', weapon: 'gadha', scale: 1.24, health: 330, damage: 0.95, defense: 30, speed: 4, posture: 190, temper: T(3.6, 0.52, 0.2, 0.85, 0.5, 0.45), abilities: ['thunderSmash', 'earthSplitter', 'ironBody'], xp: 120, essence: 52, resist: { earth: 0.3, poison: 0.8 } },
  warden: { id: 'warden', name: 'Elite Warden', model: 'guardian', weapon: 'spear', scale: 1.2, health: 290, damage: 0.95, defense: 26, speed: 4.6, posture: 165, temper: T(4.8, 0.56, 0.4, 0.75, 0.3, 0.5), abilities: ['piercingStrike', 'spearCyclone', 'spearGuard'], xp: 115, essence: 50, resist: { ice: 0.4, poison: 0.8 } },
  rakshasa: { id: 'rakshasa', name: 'Rakshasa', model: 'rakshasa', weapon: 'gadha', scale: 1.36, health: 300, damage: 1, defense: 18, speed: 5.2, posture: 150, temper: T(3.4, 0.78, 0.3, 0.15, 0.55, 0.45), abilities: ['mountainBreaker', 'earthquake'], xp: 110, essence: 46, resist: { fire: 0.4 } },
  vetala: { id: 'vetala', name: 'Vetala', model: 'vetala', weapon: 'sword', scale: 1.12, health: 128, damage: 0.82, defense: 4, speed: 5.9, posture: 60, attackSpeed: 1.12, temper: T(5.5, 0.66, 0.85, 0.05, 0.15, 0.6), abilities: ['ashStep', 'agniSlash'], xp: 58, essence: 24, ghost: true, resist: { poison: 1, ice: 0.3 } },
} satisfies Record<string, EnemyInfo>;
export type EnemyId = keyof typeof ENEMIES;

export type BossPattern = 'crackFan' | 'boulderRain' | 'tripleQuake' | 'stoneRing' | 'sunLances' | 'summonGuard' | 'solarNova' | 'swordRain' | 'stormGrid' | 'leapStrike' | 'chasingStorm' | 'spiritSwarm' | 'poisonPools' | 'rootSnare' | 'phantomSteps' | 'meteorRain' | 'fireWaves' | 'lavaPillars' | 'eruption';
export interface BossInfo extends EnemyInfo { title: string; line: string; /** Health fractions at which it changes, and the patterns open to it in each phase. */ phases: { at: number; name: string; patterns: readonly BossPattern[]; /** Seconds between patterns. */ every: number }[]; summons?: readonly EnemyId[] }
export const BOSSES = {
  shilaraja: { id: 'shilaraja', name: 'Shilaraja', title: 'The King Under the Stone', line: 'You walk on my heart, little flame.', model: 'shilaraja', weapon: 'gadha', scale: 1.72, health: 1000, damage: 0.95, defense: 32, speed: 3.9, posture: 330, attackSpeed: 0.92, temper: T(4.6, 0.62, 0.15, 0.4, 0.55, 0.4), abilities: ['earthSplitter', 'thunderSmash', 'mountainBreaker'], xp: 420, essence: 200, resist: { earth: 0.5, poison: 0.7 },
    phases: [{ at: 1, name: 'The Weight of Ages', patterns: ['crackFan', 'boulderRain'], every: 13 }, { at: 0.62, name: 'The Stone Remembers', patterns: ['crackFan', 'tripleQuake', 'boulderRain'], every: 10 }, { at: 0.3, name: 'The Mountain Wakes', patterns: ['tripleQuake', 'stoneRing', 'boulderRain'], every: 7.5 }] },
  suvarna: { id: 'suvarna', name: 'Suvarna Raja', title: 'The King Who Will Not Set', line: 'Kneel, and I will let you watch the sunset. There has never been one.', model: 'suvarna', weapon: 'sword', scale: 1.4, health: 1250, damage: 0.95, defense: 26, speed: 5.3, posture: 300, temper: T(3.8, 0.7, 0.35, 0.65, 0.3, 0.55), abilities: ['agniSlash', 'blazingDash', 'infernoCyclone', 'solarBlade'], xp: 600, essence: 280, resist: { fire: 0.6 }, summons: ['soldier', 'pikeman'],
    phases: [{ at: 1, name: 'Royal Audience', patterns: ['sunLances', 'summonGuard'], every: 14 }, { at: 0.6, name: 'High Noon', patterns: ['sunLances', 'solarNova', 'summonGuard'], every: 10.5 }, { at: 0.28, name: 'The Last Sunset', patterns: ['swordRain', 'solarNova', 'sunLances'], every: 7.5 }] },
  vajrakaya: { id: 'vajrakaya', name: 'Vajrakaya', title: 'Champion of the Storm', line: 'The sky bet against you.', model: 'vajrakaya', weapon: 'spear', scale: 1.55, health: 1450, damage: 1, defense: 28, speed: 5.4, posture: 330, temper: T(5.2, 0.74, 0.4, 0.45, 0.3, 0.55), abilities: ['piercingStrike', 'lightningSpear', 'spearCyclone', 'lightningEscape'], xp: 800, essence: 360, resist: { lightning: 0.8, thunder: 0.8 },
    phases: [{ at: 1, name: 'First Thunder', patterns: ['stormGrid', 'leapStrike'], every: 12.5 }, { at: 0.62, name: 'The Eye', patterns: ['chasingStorm', 'leapStrike', 'stormGrid'], every: 9.5 }, { at: 0.3, name: 'Sky Without Mercy', patterns: ['chasingStorm', 'stormGrid', 'leapStrike'], every: 6.5 }] },
  kalavetala: { id: 'kalavetala', name: 'Kalavetala', title: 'Mother of Lost Paths', line: 'Stay. They all said they would leave, too.', model: 'kalavetala', weapon: 'bow', scale: 1.58, health: 1350, damage: 1, defense: 16, speed: 5.8, posture: 270, temper: T(14, 0.66, 0.75, 0.05, 0.35, 0.55), abilities: ['tripleArrow', 'poisonArrow', 'arrowRain', 'shadowStep'], xp: 1000, essence: 440, resist: { poison: 1, wind: 0.4 }, summons: ['vetala'],
    phases: [{ at: 1, name: 'Whispers', patterns: ['spiritSwarm', 'poisonPools'], every: 12 }, { at: 0.6, name: 'The Path Closes', patterns: ['rootSnare', 'phantomSteps', 'spiritSwarm', 'summonGuard'], every: 9.5 }, { at: 0.3, name: 'No Way Home', patterns: ['phantomSteps', 'poisonPools', 'spiritSwarm', 'rootSnare'], every: 6.5 }] },
  agnisura: { id: 'agnisura', name: 'Agnisura', title: 'The Fire That Was Asked For', line: 'I did not burn this world. It begged me to.', model: 'agnisura', weapon: 'gadha', scale: 2.05, health: 2100, damage: 1.1, defense: 34, speed: 4.8, posture: 420, temper: T(5.2, 0.78, 0.2, 0.3, 0.5, 0.5), abilities: ['mountainBreaker', 'earthquake', 'thunderSmash', 'infernoCyclone', 'solarBlade'], xp: 1600, essence: 700, resist: { fire: 0.9, earth: 0.4, ice: -0.25 }, summons: ['rakshasa'],
    phases: [{ at: 1, name: 'Ember', patterns: ['meteorRain', 'fireWaves'], every: 11.5 }, { at: 0.66, name: 'Blaze', patterns: ['lavaPillars', 'fireWaves', 'meteorRain', 'summonGuard'], every: 9 }, { at: 0.33, name: 'The End of the Age', patterns: ['eruption', 'lavaPillars', 'fireWaves', 'meteorRain'], every: 6 }] },
} satisfies Record<string, BossInfo>;
export type BossId = keyof typeof BOSSES;

export const enemyStats = (e: EnemyInfo, level: number, healthScale = 1): Stats => ({ health: Math.round(e.health * (1 + 0.09 * (level - 1)) * healthScale), stamina: 120, energy: 100, strength: e.damage * (1 + 0.05 * (level - 1)), agility: 1, defense: e.defense + level * 0.7, attackSpeed: e.attackSpeed ?? 0.92, critChance: e.critChance ?? 0.04, critDamage: 1.5, moveSpeed: e.speed, posture: e.posture });

/** Skill, by difficulty. Every value is something a person could do; none of it is hidden information. */
export interface Skill {
  /** Ticks before it notices what you did. */ reaction: number; /** Chance to answer an attack it has seen. */ defend: number; parry: number; /** Longest chain it will try. */ combo: number;
  /** Seconds of rest between its attacks. */ rest: number; /** Chance to punish a missed attack. */ punish: number; powers: number; /** Enemies allowed to attack at once. */ attackers: number; damage: number; health: number; /** How strongly it adapts to your habits. */ learning: number; xp: number;
}
export const SKILL: Record<Difficulty, Skill> = {
  beginner: { reaction: 34, defend: 0.16, parry: 0, combo: 1, rest: 2.5, punish: 0.2, powers: 0.4, attackers: 1, damage: 0.6, health: 0.8, learning: 0, xp: 0.8 },
  warrior: { reaction: 25, defend: 0.36, parry: 0.06, combo: 2, rest: 1.8, punish: 0.42, powers: 0.7, attackers: 2, damage: 0.85, health: 1, learning: 0.3, xp: 1 },
  master: { reaction: 18, defend: 0.55, parry: 0.16, combo: 3, rest: 1.25, punish: 0.65, powers: 1, attackers: 2, damage: 1.05, health: 1.15, learning: 0.6, xp: 1.25 },
  legendary: { reaction: 13, defend: 0.7, parry: 0.28, combo: 4, rest: 0.85, punish: 0.82, powers: 1.25, attackers: 3, damage: 1.3, health: 1.35, learning: 0.85, xp: 1.6 },
  divine: { reaction: 9, defend: 0.82, parry: 0.42, combo: 4, rest: 0.55, punish: 0.95, powers: 1.5, attackers: 3, damage: 1.6, health: 1.6, learning: 1, xp: 2 },
};
export const DIFFICULTIES = Object.keys(SKILL) as Difficulty[];
