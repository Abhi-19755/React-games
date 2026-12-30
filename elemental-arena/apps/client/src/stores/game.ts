import type { ArenaId, Difficulty, WarriorId } from '@ea/config';
import type { Fighter, Mode } from '@ea/simulation';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Session } from '../game/session';

export type Screen = 'boot' | 'title' | 'menu' | 'solo' | 'select' | 'arena' | 'online' | 'warriors' | 'record' | 'settings' | 'fight';
export type SoloMode = 'duel' | 'ladder' | 'survival' | 'team' | 'brawl' | 'training';
export interface Result { won: boolean; draw: boolean; mode: Mode; solo: SoloMode | null; online: boolean; stats: Fighter['stats'][]; warriors: WarriorId[]; names: string[]; teams: number[]; wins: Record<number, number>; wave: number; me: number; xp: number }
interface GameStore {
  screen: Screen; back: Screen; me: WarriorId; foe: WarriorId | 'random'; arena: ArenaId | 'random'; level: Difficulty; mode: SoloMode; session: Session | null; paused: boolean; result: Result | null; ladder: number; notice: string | null; teamSize: 2 | 3; online: boolean;
  go(s: Screen): void; set(p: Partial<GameStore>): void;
}
export const useGame = create<GameStore>()((set, get) => ({ screen: 'boot', back: 'menu', me: 'agni', foe: 'random', arena: 'temple', level: 'intermediate', mode: 'duel', session: null, paused: false, result: null, ladder: 0, notice: null, teamSize: 2, online: false, go: (screen) => set({ screen, back: get().screen }), set: (p) => set(p) }));

/** What this browser remembers about its player. Nothing here affects a fight. */
interface Record_ { name: string; matches: number; wins: number; bestCombo: number; bestWave: number; ladderBest: number; onlineWins: number; mastery: Record<string, number>; history: { at: number; me: WarriorId; foe: WarriorId; won: boolean; mode: string }[]; add(p: { me: WarriorId; foe: WarriorId; won: boolean; mode: string; combo: number; wave: number; xp: number; online: boolean; ladder: number }): void; rename(n: string): void }
export const useRecord = create<Record_>()(persist((set) => ({ name: 'Wanderer', matches: 0, wins: 0, bestCombo: 0, bestWave: 0, ladderBest: 0, onlineWins: 0, mastery: {}, history: [], rename: (n) => set({ name: n.trim().slice(0, 18) || 'Wanderer' }),
  add: (p) => set((s) => ({ matches: s.matches + 1, wins: s.wins + (p.won ? 1 : 0), onlineWins: s.onlineWins + (p.won && p.online ? 1 : 0), bestCombo: Math.max(s.bestCombo, p.combo), bestWave: Math.max(s.bestWave, p.wave), ladderBest: Math.max(s.ladderBest, p.ladder), mastery: { ...s.mastery, [p.me]: (s.mastery[p.me] ?? 0) + p.xp }, history: [{ at: Date.now(), me: p.me, foe: p.foe, won: p.won, mode: p.mode }, ...s.history].slice(0, 20) })) }), { name: 'elemental-arena-record', version: 1 }));
export const masteryLevel = (xp: number) => { let l = 1, need = 200; while (xp >= need && l < 50) { xp -= need; l++; need += 60; } return { level: l, into: xp / need }; };
