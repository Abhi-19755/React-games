import type { BossId, EnemyId } from './enemies';
import type { RealmId } from './types';

export interface Chapter { realm: RealmId; title: string; level: number; objective: string; waves: EnemyId[][]; boss: BossId; bossObjective: string; outro: string }
export const STORY: Chapter[] = [
  { realm: 'temple', title: 'The First Vow', level: 1, objective: 'Clear the guardians from the temple court', waves: [['soldier', 'soldier'], ['pikeman', 'soldier', 'soldier'], ['guardian', 'archer']], boss: 'shilaraja', bossObjective: 'Break the King Under the Stone', outro: 'The light in the cracks goes out. Far to the south, a golden city notices.' },
  { realm: 'kingdom', title: 'The Sun That Stayed', level: 4, objective: 'Fight through the royal terrace', waves: [['pikeman', 'pikeman', 'soldier'], ['swordWarrior', 'archer', 'soldier'], ['spearman', 'gadhaBrute']], boss: 'suvarna', bossObjective: 'End the reign of Suvarna Raja', outro: 'For the first time in nine lifetimes, evening comes to the kingdom.' },
  { realm: 'arena', title: 'The Sky Keeps Score', level: 8, objective: 'Win the crowd', waves: [['swordWarrior', 'spearman'], ['gadhaBrute', 'archer', 'spearman'], ['warden', 'swordWarrior', 'archer']], boss: 'vajrakaya', bossObjective: 'Defeat the Champion of the Storm', outro: 'The clouds open to let you leave. Below them there is a forest that is on no map.' },
  { realm: 'forest', title: 'No Way Home', level: 12, objective: 'Survive the spirits of the forest', waves: [['vetala', 'vetala'], ['vetala', 'archer', 'vetala'], ['rakshasa', 'vetala', 'vetala']], boss: 'kalavetala', bossObjective: 'Free the Mother of Lost Paths', outro: 'The trees let the morning in. The travellers walk out one by one, and point the way to the fire.' },
  { realm: 'destruction', title: 'The End of the Age', level: 17, objective: 'Cross the burning city', waves: [['rakshasa', 'swordWarrior', 'swordWarrior'], ['guardian', 'warden', 'archer'], ['rakshasa', 'rakshasa', 'gadhaBrute']], boss: 'agnisura', bossObjective: 'Put out the fire', outro: 'It is quiet. Under the ash, something green has already started.' },
];
const POOL: { from: number; list: EnemyId[] }[] = [{ from: 1, list: ['soldier', 'pikeman'] }, { from: 3, list: ['archer', 'swordWarrior'] }, { from: 5, list: ['spearman', 'vetala'] }, { from: 7, list: ['gadhaBrute', 'warden'] }, { from: 9, list: ['rakshasa', 'guardian'] }];
const BOSS_ORDER: BossId[] = ['shilaraja', 'suvarna', 'vajrakaya', 'kalavetala', 'agnisura'];
export interface SurvivalWave { enemies: EnemyId[]; boss: BossId | null; level: number }
/** Endless waves: more enemies, then better ones, then a boss every fifth. */
export function survivalWave(n: number, random: () => number): SurvivalWave {
  const level = 1 + Math.floor((n - 1) * 0.9);
  if (n % 5 === 0) return { enemies: n > 10 ? ['soldier'] : [], boss: BOSS_ORDER[(n / 5 - 1) % BOSS_ORDER.length], level };
  const open = POOL.filter((p) => p.from <= n).flatMap((p) => p.list), recent = open.slice(-6), count = Math.min(5, 2 + Math.floor(n / 4));
  return { enemies: Array.from({ length: count }, (_, i) => (i === 0 ? recent : open)[Math.floor(random() * (i === 0 ? recent : open).length)]), boss: null, level };
}
