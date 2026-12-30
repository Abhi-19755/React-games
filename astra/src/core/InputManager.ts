import type { BufferedAction } from '../combat/ComboSystem';

export const ACTIONS = ['forward', 'back', 'left', 'right', 'light', 'heavy', 'guard', 'sprint', 'dodge', 'roll', 'jump', 'lock', 'o1', 'o2', 'o3', 'o4', 'o5', 'd1', 'd2', 'd3', 'd4', 'd5', 'swap', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];
export const ACTION_LABEL: Record<Action, string> = { forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', light: 'Light attack', heavy: 'Heavy attack (hold to charge)', guard: 'Block / Aim', sprint: 'Sprint', dodge: 'Dodge', roll: 'Roll', jump: 'Jump', lock: 'Target lock', o1: 'Offensive power 1', o2: 'Offensive power 2', o3: 'Offensive power 3', o4: 'Offensive power 4', o5: 'Ultimate', d1: 'Defensive power 1', d2: 'Defensive power 2', d3: 'Defensive power 3', d4: 'Defensive power 4', d5: 'Defensive power 5', swap: 'Switch weapon', pause: 'Pause' };
/** Up to two bindings each: a KeyboardEvent.code or Mouse0-4. */
export type Bindings = Record<Action, string[]>;
export const DEFAULT_BINDINGS: Bindings = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], light: ['Mouse0'], heavy: ['KeyJ', 'Mouse1'], guard: ['Mouse2'], sprint: ['ShiftLeft', 'ShiftRight'], dodge: ['Space'],
  // Browsers close the tab on Ctrl+W and pages cannot stop them, so roll also has a safe key.
  roll: ['ControlLeft', 'KeyX'], jump: ['KeyH'], lock: ['Tab'], o1: ['Digit1'], o2: ['Digit2'], o3: ['Digit3'], o4: ['Digit4'], o5: ['Digit5'], d1: ['KeyQ'], d2: ['KeyE'], d3: ['KeyR'], d4: ['KeyF'], d5: ['KeyC'], swap: ['KeyV'], pause: ['KeyP', 'Escape'],
};
export const keyName = (code: string) => ({ Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Space: 'Space', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', ShiftLeft: 'Shift', ShiftRight: 'R Shift', AltLeft: 'Alt', Tab: 'Tab', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' })[code] ?? code.replace(/^(Key|Digit)/, '');

/** Standard-mapping buttons. Holding LT turns the face buttons and D-pad into powers. */
const PAD: Partial<Record<number, Action>> = { 0: 'dodge', 1: 'roll', 2: 'light', 3: 'heavy', 4: 'guard', 5: 'light', 7: 'heavy', 8: 'swap', 9: 'pause', 10: 'sprint', 11: 'lock', 12: 'jump' };
const PAD_POWER: Partial<Record<number, Action>> = { 2: 'o1', 3: 'o2', 1: 'o3', 0: 'o4', 5: 'o5', 12: 'd1', 15: 'd2', 13: 'd3', 14: 'd4', 11: 'd5' };

export interface InputState {
  moveX: number; moveY: number; sprint: boolean; guard: boolean; /** Ticks the guard button has been down. */ guardAge: number; heavyHeld: boolean; lockPressed: boolean; swapPressed: boolean; pausePressed: boolean;
  /** Everything pressed since the last tick, in order. */ pressed: BufferedAction[];
  /** Mouse travel in pixels since the last frame, and a decaying sum used to flick between targets. */ lookX: number; lookY: number; lookFlick: number; wheel: number; gamepad: boolean;
}
const EDGE: Partial<Record<Action, BufferedAction>> = { light: 'light', heavy: 'heavy', dodge: 'dodge', roll: 'roll', jump: 'jump', o1: 'ability0', o2: 'ability1', o3: 'ability2', o4: 'ability3', o5: 'ability4', d1: 'ability5', d2: 'ability6', d3: 'ability7', d4: 'ability8', d5: 'ability9' };

/** Keyboard, mouse and gamepad, reduced to one set of actions. */
export class InputManager {
  readonly state: InputState = { moveX: 0, moveY: 0, sprint: false, guard: false, guardAge: 0, heavyHeld: false, lockPressed: false, swapPressed: false, pausePressed: false, pressed: [], lookX: 0, lookY: 0, lookFlick: 0, wheel: 0, gamepad: false };
  /** Off in menus, so typing and clicking there never reaches the fight. */
  enabled = false;
  bindings: Bindings = DEFAULT_BINDINGS;
  private readonly down = new Set<string>(); private readonly held = new Set<Action>(); private padHeld = new Set<Action>(); private readonly abort = new AbortController(); private element: HTMLElement | null = null;

  attach(element: HTMLElement) {
    this.element = element; const o = { signal: this.abort.signal };
    addEventListener('keydown', (e) => { if (!this.enabled || e.repeat) { if (this.enabled && this.actionFor(e.code)) e.preventDefault(); return; } if (this.key(e.code, true) || e.ctrlKey) e.preventDefault(); }, o);
    addEventListener('keyup', (e) => this.key(e.code, false), o);
    element.addEventListener('mousedown', (e) => { if (!this.enabled) return; e.preventDefault(); if (document.pointerLockElement !== element) { this.capture(); return; } this.key(`Mouse${e.button}`, true); }, o);
    addEventListener('mouseup', (e) => this.key(`Mouse${e.button}`, false), o); element.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    addEventListener('mousemove', (e) => { if (!this.enabled || document.pointerLockElement !== element) return; this.state.lookX += e.movementX; this.state.lookY += e.movementY; this.state.lookFlick += e.movementX; }, o);
    element.addEventListener('wheel', (e) => { if (this.enabled) this.state.wheel += Math.sign(e.deltaY); }, { ...o, passive: true }); addEventListener('blur', () => this.release(), o);
  }
  /** Hides the pointer and reads raw movement. The browser may refuse; the next click tries again. */
  capture() { try { void (this.element?.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => undefined); } catch { /* Refused: the player can click again. */ } }
  free() { if (document.pointerLockElement) document.exitPointerLock(); }
  private actionFor(code: string) { return ACTIONS.find((a) => this.bindings[a].includes(code)); }
  private key(code: string, on: boolean): boolean {
    const a = this.actionFor(code); if (on) this.down.add(code); else this.down.delete(code); if (!a) return false;
    const was = this.held.has(a), is = this.bindings[a].some((c) => this.down.has(c)); if (is && !was) { this.held.add(a); this.edge(a); } else if (!is) this.held.delete(a); return true;
  }
  private edge(a: Action) { const e = EDGE[a]; if (e) this.state.pressed.push(e); if (a === 'lock') this.state.lockPressed = true; if (a === 'swap') this.state.swapPressed = true; if (a === 'pause') this.state.pausePressed = true; }

  /** Call once per frame before simulating. */
  poll(dt: number) {
    const s = this.state, on = (a: Action) => this.held.has(a) || this.padHeld.has(a); let x = Number(on('right')) - Number(on('left')), y = Number(on('forward')) - Number(on('back'));
    const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p?.connected && p.mapping === 'standard') : null;
    if (pad && this.enabled) {
      const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), lx = dead(pad.axes[0]), ly = dead(pad.axes[1]), rx = dead(pad.axes[2]), ry = dead(pad.axes[3]), power = pad.buttons[6]?.value > 0.3, now = new Set<Action>();
      pad.buttons.forEach((b, i) => { const a = power ? PAD_POWER[i] : PAD[i]; if (b.pressed && a) now.add(a); }); for (const a of now) if (!this.padHeld.has(a)) this.edge(a); this.padHeld = now;
      if (lx || ly) { x = lx; y = -ly; s.gamepad = true; } if (rx || ry) { s.gamepad = true; s.lookX += rx * Math.abs(rx) * 1500 * dt; s.lookY += ry * Math.abs(ry) * 1000 * dt; s.lookFlick += rx * 420 * dt; }
    } else if (this.padHeld.size) this.padHeld.clear();
    const l = Math.hypot(x, y); s.moveX = l > 1 ? x / l : x; s.moveY = l > 1 ? y / l : y; s.sprint = on('sprint'); s.heavyHeld = on('heavy'); s.guard = on('guard'); s.lookFlick *= Math.exp(-9 * dt);
  }
  /** Marks edges as used. Called after the first tick of a frame, so a press is never seen twice. */
  consume() { const s = this.state; s.pressed.length = 0; s.lockPressed = s.swapPressed = false; s.guardAge = s.guard ? s.guardAge + 1 : 0; }
  endFrame() { const s = this.state; s.lookX = s.lookY = s.wheel = 0; s.pausePressed = false; }
  release() { this.down.clear(); this.held.clear(); this.padHeld.clear(); this.state.pressed.length = 0; }
  dispose() { this.abort.abort(); this.release(); }
}
