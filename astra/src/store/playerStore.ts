import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addExperience, deriveStats, MAX_UPGRADE, upgradeCost, WARRIORS, weaponPower, type ArmorLevels, type Stats } from '../characters/CharacterStats';
import { UNLOCK_LEVEL } from '../data/abilities';
import type { WarriorId, WeaponId } from '../data/types';

/** Everything that is saved between sessions. */
export interface Progress { started: boolean; warrior: WarriorId; weapon: WeaponId; level: number; xp: number; essence: number; weapons: Record<WeaponId, number>; armor: ArmorLevels; /** Next story chapter, 0-5. */ chapter: number; bestWave: number; bossesBeaten: string[]; tutorial: boolean }
export const NEW_GAME: Progress = { started: false, warrior: 'swordsman', weapon: 'sword', level: 1, xp: 0, essence: 0, weapons: { sword: 0, gadha: 0, bow: 0, spear: 0 }, armor: { helm: 0, chest: 0, guards: 0 }, chapter: 0, bestWave: 0, bossesBeaten: [], tutorial: false };
export type UpgradeTarget = { kind: 'weapon'; id: WeaponId } | { kind: 'armor'; id: keyof ArmorLevels };
interface PlayerStore extends Progress { begin(warrior: WarriorId, weapon: WeaponId): void; choose(patch: Partial<Pick<Progress, 'warrior' | 'weapon'>>): void; reward(xp: number, essence: number): number; upgrade(t: UpgradeTarget): boolean; finishChapter(index: number, boss: string): void; recordWave(n: number): void; reset(): void }

const upgradeLevel = (p: Progress, t: UpgradeTarget) => (t.kind === 'weapon' ? p.weapons[t.id] : p.armor[t.id]);
export const nextCost = (p: Progress, t: UpgradeTarget): number | null => { const l = upgradeLevel(p, t); return l >= MAX_UPGRADE ? null : upgradeCost(l + 1); };
/** Repairs a save from an older version or one edited by hand, so bad data cannot break the game. */
export function sanitize(raw: unknown): Progress {
  const s = (typeof raw === 'object' && raw ? raw : {}) as Partial<Progress>, int = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : d);
  const w = (s.weapons ?? {}) as Partial<Record<WeaponId, number>>, a = (s.armor ?? {}) as Partial<ArmorLevels>;
  return { started: !!s.started, warrior: s.warrior && s.warrior in WARRIORS ? s.warrior : 'swordsman', weapon: s.weapon && s.weapon in NEW_GAME.weapons ? s.weapon : 'sword', level: int(s.level, 1, 30, 1), xp: int(s.xp, 0, 1e6, 0), essence: int(s.essence, 0, 1e7, 0),
    weapons: { sword: int(w.sword, 0, MAX_UPGRADE, 0), gadha: int(w.gadha, 0, MAX_UPGRADE, 0), bow: int(w.bow, 0, MAX_UPGRADE, 0), spear: int(w.spear, 0, MAX_UPGRADE, 0) }, armor: { helm: int(a.helm, 0, MAX_UPGRADE, 0), chest: int(a.chest, 0, MAX_UPGRADE, 0), guards: int(a.guards, 0, MAX_UPGRADE, 0) },
    chapter: int(s.chapter, 0, 5, 0), bestWave: int(s.bestWave, 0, 9999, 0), bossesBeaten: Array.isArray(s.bossesBeaten) ? s.bossesBeaten.filter((x): x is string => typeof x === 'string') : [], tutorial: !!s.tutorial };
}
export const usePlayer = create<PlayerStore>()(persist((set, get) => ({
  ...NEW_GAME,
  begin: (warrior, weapon) => set({ ...NEW_GAME, bestWave: get().bestWave, started: true, warrior, weapon }), choose: (patch) => set(patch),
  reward: (xp, essence) => { const p = get(), r = addExperience(p.level, p.xp, xp); set({ level: r.level, xp: r.xp, essence: p.essence + Math.round(essence) }); return r.ups; },
  upgrade: (t) => { const p = get(), cost = nextCost(p, t); if (cost === null || p.essence < cost) return false; set({ essence: p.essence - cost, ...(t.kind === 'weapon' ? { weapons: { ...p.weapons, [t.id]: p.weapons[t.id] + 1 } } : { armor: { ...p.armor, [t.id]: p.armor[t.id] + 1 } }) }); return true; },
  finishChapter: (i, boss) => set((p) => ({ chapter: Math.max(p.chapter, i + 1), bossesBeaten: p.bossesBeaten.includes(boss) ? p.bossesBeaten : [...p.bossesBeaten, boss] })), recordWave: (n) => set((p) => ({ bestWave: Math.max(p.bestWave, n) })), reset: () => set({ ...NEW_GAME }),
}), { name: 'astra-save', version: 1, merge: (saved, now) => ({ ...now, ...sanitize(saved ?? now) }) }));
export const playerStats = (p: Progress): Stats => deriveStats(WARRIORS[p.warrior].stats, p.level, p.armor);
export const playerPower = (p: Progress, w: WeaponId) => weaponPower(p.weapons[w]);
export const slotUnlocked = (level: number, slot: number) => level >= UNLOCK_LEVEL[slot];
