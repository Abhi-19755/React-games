import { BTN } from '@ea/simulation';
import { type ActionId, useSettings } from '../../stores/settings';

const BIT: Partial<Record<ActionId, number>> = { light: BTN.light, block: BTN.block, sprint: BTN.sprint, jump: BTN.jump, dodge: BTN.dodge, heavy: BTN.heavy, a1: BTN.a1, a2: BTN.a2, a3: BTN.a3, a4: BTN.a4, ult: BTN.ult };
/** Xbox layout. */
const PAD: [number, number | 'lock' | 'pause'][] = [[0, BTN.jump], [1, BTN.dodge], [2, BTN.light], [3, BTN.heavy], [4, BTN.block], [10, BTN.sprint], [11, 'lock'], [9, 'pause'], [12, BTN.a1], [15, BTN.a2], [13, BTN.a3], [14, BTN.a4], [5, BTN.ult]];
export interface Intent { mx: number; mz: number; buttons: number }

/** Keyboard, mouse and gamepad, turned into one intent. Knows nothing about the game. */
export class InputDevice {
  /** Camera movement since it was last read, in radians. */
  lookX = 0; lookY = 0; wheel = 0; onLock: (dir: number) => void = () => undefined; onPause: () => void = () => undefined; onScore: (on: boolean) => void = () => undefined; onChat: () => void = () => undefined; usingPad = false; enabled = true;
  private readonly down = new Set<string>(); private tapped = 0; private readonly off: (() => void)[] = []; private padWas: boolean[] = []; private flick = 0; private locked = false; private ignoreMove = 0;
  constructor(private readonly target: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => { window.addEventListener(t, f as EventListener, o); this.off.push(() => window.removeEventListener(t, f as EventListener, o)); };
    on('keydown', (e) => { if (this.typing(e)) return; if (e.code === 'Escape') { if (document.pointerLockElement) document.exitPointerLock(); else this.onPause(); return; } if (this.active(e.code)) e.preventDefault(); if (!e.repeat) this.press(e.code); }); on('keyup', (e) => this.release(e.code));
    on('mousedown', (e) => { if (!this.enabled || !this.inside(e)) return; if (e.button === 1) e.preventDefault(); if (!document.pointerLockElement && !this.free) { this.capture(); return; } this.press(`Mouse${e.button}`); }); on('mouseup', (e) => this.release(`Mouse${e.button}`));
    on('mousemove', (e) => { if (!this.enabled || (!document.pointerLockElement && !this.free)) return; if (this.ignoreMove > 0) { this.ignoreMove--; return; } this.usingPad = false; const s = 0.0022 * useSettings.getState().sensitivity; this.lookX -= Math.max(-160, Math.min(160, e.movementX)) * s; this.lookY += Math.max(-160, Math.min(160, e.movementY)) * s; if (Math.abs(e.movementX) > 55 && performance.now() - this.flick > 380) { this.flick = performance.now(); this.onLock(-Math.sign(e.movementX)); } });
    on('wheel', (e) => { if (!this.enabled || !this.inside(e)) return; e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false }); on('contextmenu', (e) => { if (this.inside(e)) e.preventDefault(); }); on('blur', () => this.clear());
    const vis = () => { if (document.hidden) { this.clear(); this.onPause(); } }; document.addEventListener('visibilitychange', vis); this.off.push(() => document.removeEventListener('visibilitychange', vis));
    // Leaving pointer lock, by Escape or by switching windows, always opens the pause menu, so nobody is trapped or left fighting blind.
    const lock = () => { const now = !!document.pointerLockElement; if (this.locked && !now) { this.clear(); if (this.enabled) this.onPause(); } this.locked = now; }; document.addEventListener('pointerlockchange', lock); this.off.push(() => document.removeEventListener('pointerlockchange', lock));
  }
  /** Set when the browser refuses pointer lock: the mouse then steers without it. */
  free = false;
  private inside(e: Event) { return e.target instanceof Node && this.target.contains(e.target); }
  private typing(e: Event) { return e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement; }
  private active(code: string) { return this.enabled && (Object.values(useSettings.getState().bindings).includes(code) || ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)); }
  private action(code: string): ActionId | undefined { const b = useSettings.getState().bindings; return (Object.keys(b) as ActionId[]).find((a) => b[a] === code); }
  private press(code: string) { if (!this.enabled) return; this.usingPad = false; this.down.add(code); const a = this.action(code); if (!a) return; if (a === 'lock') this.onLock(0); else if (a === 'score') this.onScore(true); else if (a === 'chat') this.onChat(); else this.tapped |= BIT[a] ?? 0; }
  private release(code: string) { this.down.delete(code); if (this.action(code) === 'score') this.onScore(false); }
  capture() { try { const p = this.target.requestPointerLock() as unknown as Promise<void> | undefined; this.ignoreMove = 2; p?.catch?.(() => { this.free = true; }); } catch { this.free = true; } }
  letGo() { this.enabled = false; this.clear(); if (document.pointerLockElement) document.exitPointerLock(); }
  resume() { this.enabled = true; this.capture(); }
  clear() { this.down.clear(); this.tapped = 0; }

  /** Movement relative to the camera, and every button held or tapped since the last read. */
  read(): Intent {
    if (!this.enabled) return { mx: 0, mz: 0, buttons: 0 }; const b = useSettings.getState().bindings, held = (a: ActionId) => this.down.has(b[a]); let mx = (held('left') ? 1 : 0) - (held('right') ? 1 : 0), mz = (held('forward') ? 1 : 0) - (held('back') ? 1 : 0), buttons = this.tapped; this.tapped = 0; for (const a of Object.keys(BIT) as ActionId[]) if (held(a)) buttons |= BIT[a]!;
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard'); if (pad) { const r = this.pad(pad); if (Math.hypot(r.mx, r.mz) > 0) { mx = r.mx; mz = r.mz; } buttons |= r.buttons; } return { mx, mz, buttons };
  }
  private pad(p: Gamepad): Intent {
    const s = useSettings.getState(), dz = s.stickDeadzone, stick = (x: number, y: number) => { const l = Math.hypot(x, y); if (l < dz) return [0, 0]; const k = Math.min(1, (l - dz) / (1 - dz)) / l; return [x * k, y * k]; }, [lx, ly] = stick(p.axes[0] ?? 0, p.axes[1] ?? 0), [rx, ry] = stick(p.axes[2] ?? 0, p.axes[3] ?? 0); if (lx || ly || rx || ry || p.buttons.some((x) => x.pressed)) this.usingPad = true;
    this.lookX -= rx * Math.abs(rx) * 0.055 * s.sensitivity; this.lookY += ry * Math.abs(ry) * 0.036 * s.sensitivity; let buttons = 0; for (const [i, what] of PAD) { const on = !!p.buttons[i]?.pressed, fresh = on && !this.padWas[i]; this.padWas[i] = on; if (typeof what === 'number') { if (on) buttons |= what; } else if (fresh) { if (what === 'lock') this.onLock(0); else this.onPause(); } } if ((p.buttons[7]?.value ?? 0) > 0.5) buttons |= BTN.heavy; if ((p.buttons[6]?.value ?? 0) > 0.5) buttons |= BTN.block; if (Math.abs(rx) > 0.85 && performance.now() - this.flick > 420) { this.flick = performance.now(); this.onLock(-Math.sign(rx)); } return { mx: -lx, mz: -ly, buttons };
  }
  dispose() { this.off.forEach((f) => f()); if (document.pointerLockElement) document.exitPointerLock(); }
}
