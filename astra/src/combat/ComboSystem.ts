import type { MoveKey, MoveSpec } from '../data/types';

export type BufferedAction = 'light' | 'heavy' | 'dodge' | 'roll' | 'jump' | `ability${number}`;
/** A press still counts this many ticks later, so chains do not need frame-perfect hands. */
export const BUFFER_TICKS = 14;
/** The counter on screen survives this long between hits. */
export const COMBO_TICKS = 130;

/** Remembers recent presses in order and hands them out when the fighter can act on them. */
export class InputBuffer {
  private readonly items: { action: BufferedAction; age: number }[] = [];
  press(action: BufferedAction) { const old = this.items.findIndex((i) => i.action === action); if (old >= 0) this.items.splice(old, 1); this.items.push({ action, age: 0 }); }
  tick() { for (let i = this.items.length - 1; i >= 0; i--) if (++this.items[i].age > BUFFER_TICKS) this.items.splice(i, 1); }
  take(...actions: BufferedAction[]): BufferedAction | null { const i = this.items.findIndex((x) => actions.includes(x.action)); return i < 0 ? null : this.items.splice(i, 1)[0].action; }
  peek(...actions: BufferedAction[]) { return this.items.some((x) => actions.includes(x.action)); }
  takeAbility(): number | null { const i = this.items.findIndex((x) => x.action.startsWith('ability')); return i < 0 ? null : Number(this.items.splice(i, 1)[0].action.slice(7)); }
  clear() { this.items.length = 0; }
}
/** The next move in the chain, if the current one leads anywhere with this button. */
export const followUp = (move: MoveSpec, button: 'light' | 'heavy'): MoveKey | null => move.next?.[button] ?? null;

/** Counts hits for the HUD and for the rule that long combos hit softer. */
export class ComboCounter {
  hits = 0; damage = 0; best = 0; private left = 0;
  add(damage: number) { this.hits++; this.damage += damage; this.best = Math.max(this.best, this.hits); this.left = COMBO_TICKS; }
  tick() { if (this.left > 0 && --this.left === 0) this.reset(); }
  reset() { this.hits = 0; this.damage = 0; this.left = 0; }
  get remaining() { return this.left / COMBO_TICKS; }
}
