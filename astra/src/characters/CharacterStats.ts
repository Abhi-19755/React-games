import type { WarriorId, WeaponId } from '../data/types';

export interface Stats { health: number; stamina: number; energy: number; strength: number; agility: number; defense: number; attackSpeed: number; critChance: number; critDamage: number; moveSpeed: number; posture: number }
export interface ArmorLevels { helm: number; chest: number; guards: number }
export const MAX_UPGRADE = 5;
export const MAX_LEVEL = 30;

/** Experience needed to go from `level` to the next one. */
export const xpForLevel = (level: number) => Math.round(90 + 45 * level + 9 * level * level);
export function addExperience(level: number, xp: number, gained: number) {
  xp += Math.max(0, gained); let ups = 0;
  while (level < MAX_LEVEL && xp >= xpForLevel(level)) { xp -= xpForLevel(level); level++; ups++; }
  if (level >= MAX_LEVEL) xp = 0;
  return { level, xp, ups };
}
export const weaponPower = (upgrade: number) => 1 + 0.12 * upgrade;
export const upgradeCost = (next: number) => 60 * next * next + 40 * next;

/** A warrior's numbers at a given level and with a given set of armour. */
export function deriveStats(base: Stats, level: number, armor: ArmorLevels): Stats {
  const l = level - 1;
  return {
    ...base,
    health: Math.round(base.health * (1 + 0.045 * l) + armor.chest * 14), stamina: base.stamina + 1.2 * l + armor.guards * 4, energy: base.energy + l,
    strength: base.strength * (1 + 0.035 * l), defense: base.defense + 0.6 * l + armor.chest * 3 + armor.helm * 1.5 + armor.guards * 1.5,
    critChance: Math.min(0.5, base.critChance + 0.002 * l + armor.helm * 0.008), posture: base.posture + armor.helm * 6 + l,
  };
}
export interface Warrior { id: WarriorId; name: string; title: string; text: string; weapon: WeaponId; stats: Stats }
export const WARRIORS: Record<WarriorId, Warrior> = {
  swordsman: { id: 'swordsman', name: 'Aruneya', title: 'Swordsman', weapon: 'sword', text: 'A balanced fighter trained in the pit schools of the southern coast.', stats: { health: 220, stamina: 110, energy: 100, strength: 1.05, agility: 1.05, defense: 12, attackSpeed: 1.02, critChance: 0.1, critDamage: 1.6, moveSpeed: 5.4, posture: 100 } },
  gadhaWarrior: { id: 'gadhaWarrior', name: 'Mahabala', title: 'Gadha Warrior', weapon: 'gadha', text: 'A wrestler who learned to fight by moving stones. Slow, and very hard to stop.', stats: { health: 280, stamina: 120, energy: 90, strength: 1.2, agility: 0.88, defense: 20, attackSpeed: 0.94, critChance: 0.06, critDamage: 1.8, moveSpeed: 4.8, posture: 135 } },
  archer: { id: 'archer', name: 'Tarini', title: 'Archer', weapon: 'bow', text: 'Never where the last arrow came from.', stats: { health: 180, stamina: 125, energy: 115, strength: 0.96, agility: 1.22, defense: 7, attackSpeed: 1.08, critChance: 0.17, critDamage: 1.75, moveSpeed: 5.9, posture: 80 } },
  spearman: { id: 'spearman', name: 'Kesari', title: 'Spearman', weapon: 'spear', text: 'Keeps the whole fight at the length of his arm and one spear.', stats: { health: 210, stamina: 115, energy: 105, strength: 1.02, agility: 1.02, defense: 14, attackSpeed: 1, critChance: 0.1, critDamage: 1.65, moveSpeed: 5.3, posture: 105 } },
};
export const WARRIOR_IDS = Object.keys(WARRIORS) as WarriorId[];
