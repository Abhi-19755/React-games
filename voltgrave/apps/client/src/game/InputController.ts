export const BINDINGS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'], jump: ['Space'],
  punch: ['KeyJ'], kick: ['KeyK'], block: ['KeyL'], special: ['KeyU'], ultimate: ['KeyI'], low: ['KeyC'], grab: ['KeyF'], turnLeft: ['KeyQ'], turnRight: ['KeyE'],
} as const;
export type Action = keyof typeof BINDINGS;

/** Standard-layout gamepad buttons. Clicking either stick fires the ultimate. */
const PAD: Partial<Record<Action, number[]>> = { jump: [0], low: [1], punch: [2], kick: [3], block: [4], grab: [5], run: [6], special: [7], ultimate: [10, 11] };
export type Device = 'keys' | 'pad' | 'touch';

/** Keyboard, gamepad and touch state, and camera drag. Uses physical key codes, so WASD sits in the same place on every layout. */
export class InputController {
  private readonly held = new Set<string>();
  /** Keys tapped since the last tick, so a press shorter than one frame still counts. */
  private readonly tapped = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private dragX = 0; private dragY = 0; private wheel = 0;
  enabled = false;
  /** What the player last used, so hints match their hands. */
  device: Device = matchMedia('(hover: none) and (pointer: coarse)').matches ? 'touch' : 'keys';
  private readonly screen = new Set<Action>();
  private readonly pad = new Set<Action>();
  private readonly quick = new Set<Action>();
  private stick = { x: 0, y: 0 };
  private padStick = { x: 0, y: 0, lx: 0, ly: 0 };
  private startHeld = false;
  /** Called when the gamepad's Start button goes down. */
  onStart: () => void = () => {};

  constructor() {
    addEventListener('keydown', this.down);
    addEventListener('keyup', this.up);
    // Alt-tabbing away would otherwise leave a key stuck down.
    addEventListener('blur', () => this.clear());
  }

  isDown(a: Action) { return BINDINGS[a].some((c) => this.held.has(c) || this.tapped.has(c)) || this.screen.has(a) || this.pad.has(a) || this.quick.has(a); }
  /** Call once the simulation has read the current state. */
  consumed() { this.tapped.clear(); this.quick.clear(); }
  /** Right and forward, each -1..1. */
  axes() {
    const k = { x: +this.isDown('right') - +this.isDown('left'), y: +this.isDown('forward') - +this.isDown('back') }, a = this.stick.x || this.stick.y ? this.stick : this.padStick;
    return k.x || k.y ? k : { x: a.x, y: a.y };
  }
  private use(d: Device) { if (this.device !== d) { this.device = d; this.emit(); } }
  /** On-screen controls. */
  press(a: Action, on: boolean) { this.use('touch'); if (on && this.enabled) { this.screen.add(a); this.quick.add(a); } else this.screen.delete(a); this.emit(); }
  lean(x: number, y: number) { this.use('touch'); this.stick = { x, y }; }
  /** Reads the first connected gamepad. Call once per frame. */
  poll() {
    const g = navigator.getGamepads?.().find((x) => x?.connected && x.mapping === 'standard'); if (!g) { if (this.pad.size) { this.pad.clear(); this.emit(); } return; }
    const dead = (v: number) => (Math.abs(v) < 0.2 ? 0 : (v - Math.sign(v) * 0.2) / 0.8), on = (i: number) => (g.buttons[i]?.value ?? 0) > 0.4, dpad = { x: +on(15) - +on(14), y: +on(12) - +on(13) };
    this.padStick = { x: dpad.x || dead(g.axes[0]), y: dpad.y || -dead(g.axes[1]), lx: dead(g.axes[2] ?? 0), ly: dead(g.axes[3] ?? 0) }; let changed = false;
    for (const [a, ids] of Object.entries(PAD) as [Action, number[]][]) { const down = this.enabled && ids.some(on); if (down !== this.pad.has(a)) { changed = true; if (down) { this.pad.add(a); this.quick.add(a); } else this.pad.delete(a); } }
    if (changed || this.padStick.x || this.padStick.y) this.use('pad'); if (changed) this.emit();
    const start = on(9); if (start && !this.startHeld) this.onStart(); this.startHeld = start;
    if (this.enabled) { this.dragX += this.padStick.lx * 9; this.dragY += this.padStick.ly * 7; }
  }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  clear() { this.held.clear(); this.tapped.clear(); this.screen.clear(); this.quick.clear(); this.stick = { x: 0, y: 0 }; this.dragX = this.dragY = this.wheel = 0; this.emit(); }

  /** Attaches drag-to-orbit and wheel-to-zoom. Returns a cleanup function. */
  attach(el: HTMLElement) {
    const move = (e: PointerEvent) => { if (el.hasPointerCapture(e.pointerId)) { this.dragX += e.movementX; this.dragY += e.movementY; } };
    const start = (e: PointerEvent) => { if (this.enabled) el.setPointerCapture(e.pointerId); };
    const wheel = (e: WheelEvent) => { if (this.enabled) { e.preventDefault(); this.wheel += Math.sign(e.deltaY); } };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', start); el.addEventListener('pointermove', move);
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('contextmenu', menu);
    return () => { el.removeEventListener('pointerdown', start); el.removeEventListener('pointermove', move); el.removeEventListener('wheel', wheel); el.removeEventListener('contextmenu', menu); };
  }
  /** Returns camera input since the last call. */
  takeLook() { const l = { x: this.dragX, y: this.dragY, zoom: this.wheel }; this.dragX = this.dragY = this.wheel = 0; return l; }

  private down = (e: KeyboardEvent) => {
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    this.use('keys');
    if (Object.values(BINDINGS).some((codes) => (codes as readonly string[]).includes(e.code))) {
      e.preventDefault(); if (!this.held.has(e.code)) { this.held.add(e.code); this.tapped.add(e.code); this.emit(); }
    }
  };
  private up = (e: KeyboardEvent) => { if (this.held.delete(e.code)) this.emit(); };
  private emit() { this.listeners.forEach((f) => f()); }
}
export const input = new InputController();
