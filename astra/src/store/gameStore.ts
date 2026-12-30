import { create } from 'zustand';
import type { BossId } from '../data/enemies';
import type { RealmId } from '../data/types';

export type Screen = 'intro' | 'menu' | 'character' | 'weapon' | 'armory' | 'realms' | 'settings' | 'loading' | 'game';
export type Mode = 'story' | 'survival' | 'boss' | 'training';
export interface Launch { mode: Mode; realm: RealmId; chapter?: number; boss?: BossId }
export interface GameStore {
  screen: Screen; /** Where Back goes. */ from: Screen; launch: Launch | null; paused: boolean; /** Changes to force a fresh session. */ run: number; error: string | null; loading: { done: number; total: number; label: string };
  go(screen: Screen): void; start(launch: Launch): void; retry(): void; pause(on: boolean): void; leave(): void; fail(message: string): void; progress(done: number, total: number, label: string): void; ready(): void;
}
export const useGame = create<GameStore>((set, get) => ({
  screen: 'intro', from: 'menu', launch: null, paused: false, run: 0, error: null, loading: { done: 0, total: 1, label: '' },
  go: (screen) => set({ from: get().screen, screen }), start: (launch) => set((s) => ({ launch, screen: 'loading', paused: false, run: s.run + 1, error: null, loading: { done: 0, total: 1, label: 'Opening the way' } })), retry: () => { const l = get().launch; if (l) get().start(l); },
  pause: (paused) => set({ paused }), leave: () => set({ launch: null, screen: 'menu', paused: false }), fail: (error) => set({ error }), progress: (done, total, label) => set({ loading: { done, total, label } }), ready: () => set({ screen: 'game' }),
}));
