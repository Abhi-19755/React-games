import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const ACTIONS = ['forward', 'back', 'left', 'right', 'light', 'block', 'lock', 'sprint', 'jump', 'dodge', 'heavy', 'a1', 'a2', 'a3', 'a4', 'ult', 'score', 'chat'] as const;
export type ActionId = (typeof ACTIONS)[number];
export type Bindings = Record<ActionId, string>;
export const DEFAULT_BINDINGS: Bindings = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', light: 'Mouse0', block: 'Mouse2', lock: 'Mouse1', sprint: 'ShiftLeft', jump: 'Space', dodge: 'ControlLeft', heavy: 'KeyF', a1: 'KeyQ', a2: 'KeyE', a3: 'KeyR', a4: 'KeyC', ult: 'KeyX', score: 'Tab', chat: 'Enter' };
export const ACTION_NAME: Record<ActionId, string> = { forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', light: 'Light attack', block: 'Block, or parry', lock: 'Target lock', sprint: 'Sprint', jump: 'Jump', dodge: 'Dodge', heavy: 'Heavy attack', a1: 'Ability 1', a2: 'Ability 2', a3: 'Ability 3', a4: 'Ability 4', ult: 'Ultimate', score: 'Scoreboard', chat: 'Chat' };
export type Preset = 'low' | 'medium' | 'high' | 'ultra' | 'custom';
export interface Graphics { scale: number; shadow: 0 | 1024 | 2048 | 4096; aa: boolean; bloom: boolean; ao: boolean; particles: number; distance: number; grass: number; adaptive: boolean; fps: 0 | 30 | 60 | 120 }
export const PRESETS: Record<Exclude<Preset, 'custom'>, Graphics> = {
  low: { scale: 0.7, shadow: 1024, aa: false, bloom: true, ao: false, particles: 1600, distance: 0.5, grass: 0, adaptive: true, fps: 0 }, medium: { scale: 0.9, shadow: 1024, aa: true, bloom: true, ao: false, particles: 3200, distance: 0.75, grass: 7000, adaptive: true, fps: 0 },
  high: { scale: 1.2, shadow: 2048, aa: true, bloom: true, ao: true, particles: 5500, distance: 1, grass: 20000, adaptive: true, fps: 0 }, ultra: { scale: 1.75, shadow: 4096, aa: true, bloom: true, ao: true, particles: 9000, distance: 1.3, grass: 40000, adaptive: false, fps: 0 },
};
export interface Settings {
  preset: Preset; graphics: Graphics; master: number; music: number; effects: number; ambient: number; muted: boolean; sensitivity: number; invertY: boolean; cameraDistance: number; stickDeadzone: number; bindings: Bindings;
  shake: number; reducedMotion: boolean; reducedFlash: boolean; uiScale: number; subtitles: boolean; damageNumbers: boolean; autoLock: boolean; showFps: boolean; overlay: boolean;
}
/** First-run choice. Graphics built into the processor start lower; anyone can raise it in Settings. */
export function suggestPreset(gpu: string): Exclude<Preset, 'custom'> { if (/swiftshader|llvmpipe|basic render/i.test(gpu)) return 'low'; if (/nvidia|geforce|quadro|radeon (rx|pro)|intel.*arc.*\b[ab]\d{3}|apple m\d/i.test(gpu)) return 'high'; if (/intel|iris|uhd|radeon|vega|adreno|mali|powervr/i.test(gpu)) return 'medium'; return 'high'; }
export function gpuName(): string { if (typeof document === 'undefined') return ''; try { const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info'), name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); return name; } catch { return ''; } }
const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, first = suggestPreset(gpuName());
export const DEFAULTS: Settings = { preset: first, graphics: PRESETS[first], master: 0.8, music: 0.55, effects: 0.9, ambient: 0.6, muted: false, sensitivity: 1, invertY: false, cameraDistance: 1, stickDeadzone: 0.18, bindings: DEFAULT_BINDINGS, shake: calm ? 0.3 : 1, reducedMotion: calm, reducedFlash: false, uiScale: 1, subtitles: true, damageNumbers: true, autoLock: true, showFps: false, overlay: false };
interface Store extends Settings { set(p: Partial<Settings>): void; choose(p: Exclude<Preset, 'custom'>): void; tune(g: Partial<Graphics>): void; bind(a: ActionId, code: string): void; resetBindings(): void }
export const useSettings = create<Store>()(persist((set) => ({
  ...DEFAULTS, set: (p) => set(p), choose: (preset) => set({ preset, graphics: PRESETS[preset] }), tune: (g) => set((s) => ({ preset: 'custom', graphics: { ...s.graphics, ...g } })),
  /** One key does one thing: taking a key that is in use swaps the two. */
  bind: (a, code) => set((s) => { const b = { ...s.bindings }, other = ACTIONS.find((k) => k !== a && b[k] === code); if (other) b[other] = b[a]; b[a] = code; return { bindings: b }; }), resetBindings: () => set({ bindings: DEFAULT_BINDINGS }),
}), { name: 'elemental-arena-settings', version: 1, merge: (saved, now) => { const s = (saved ?? {}) as Partial<Settings>; return { ...now, ...s, graphics: { ...now.graphics, ...s.graphics }, bindings: { ...DEFAULT_BINDINGS, ...s.bindings } }; } }));
const NAMES: Record<string, string> = { Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Space: 'Space', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', ShiftRight: 'Right Shift', ControlRight: 'Right Ctrl', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Enter', Tab: 'Tab' };
export const keyName = (code: string) => NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
