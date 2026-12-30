import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Difficulty } from '../data/types';
import { ACTIONS, DEFAULT_BINDINGS, type Action, type Bindings } from '../core/InputManager';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export interface Settings { quality: Quality; adaptive: boolean; sensitivity: number; invertY: boolean; shake: number; master: number; music: number; effects: number; difficulty: Difficulty; friendlyFire: boolean; damageNumbers: boolean; bindings: Bindings }
export interface SettingsStore extends Settings { set(patch: Partial<Settings>): void; bind(action: Action, code: string): void; resetBindings(): void }
export const QUALITY: Record<Quality, { dpr: number; shadow: number; grass: number; far: number; props: number; ao: boolean; bloom: boolean; particles: number; lod: number; weather: number }> = {
  low: { dpr: 0.8, shadow: 1024, grass: 0, far: 0.55, props: 0.5, ao: false, bloom: true, particles: 1500, lod: 0.6, weather: 0.35 }, medium: { dpr: 1, shadow: 1536, grass: 9000, far: 0.8, props: 0.8, ao: false, bloom: true, particles: 3000, lod: 0.85, weather: 0.6 },
  high: { dpr: 1.25, shadow: 2048, grass: 22000, far: 1, props: 1, ao: true, bloom: true, particles: 5000, lod: 1, weather: 1 }, ultra: { dpr: 1.75, shadow: 4096, grass: 42000, far: 1.25, props: 1.3, ao: true, bloom: true, particles: 8000, lod: 1.4, weather: 1.4 },
};
/** First-run choice. Graphics built into the processor start lower; anyone can raise it in Settings. */
export function suggestQuality(gpu: string): Quality {
  if (/swiftshader|llvmpipe|basic render/i.test(gpu)) return 'low';
  if (/nvidia|geforce|quadro|radeon (rx|pro)|intel.*arc.*\b[ab]\d{3}|apple m\d/i.test(gpu)) return 'high';
  if (/intel|iris|uhd|radeon|vega|adreno|mali|powervr/i.test(gpu)) return 'medium';
  return 'high';
}
function detectGpu() {
  if (typeof document === 'undefined') return '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); return name;
  } catch { return ''; }
}
export const DEFAULTS: Settings = { quality: suggestQuality(detectGpu()), adaptive: true, sensitivity: 1, invertY: false, shake: 1, master: 0.8, music: 0.6, effects: 0.9, difficulty: 'warrior', friendlyFire: false, damageNumbers: true, bindings: DEFAULT_BINDINGS };
export const useSettings = create<SettingsStore>()(persist((set) => ({
  ...DEFAULTS, set: (patch) => set(patch),
  /** A key does one thing: binding it here removes it from wherever it was. */
  bind: (action, code) => set((s) => { const b = Object.fromEntries(ACTIONS.map((a) => [a, s.bindings[a].filter((c) => c !== code)])) as Bindings; b[action] = [code, ...b[action].slice(1)]; return { bindings: b }; }), resetBindings: () => set({ bindings: DEFAULT_BINDINGS }),
}), { name: 'astra-settings', version: 1, merge: (saved, now) => ({ ...now, ...(saved as Partial<Settings>), bindings: { ...DEFAULT_BINDINGS, ...(saved as Partial<Settings> | undefined)?.bindings } }) }));
