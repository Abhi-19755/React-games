export type CombatState = 'IDLE' | 'WALK' | 'RUN' | 'SPRINT' | 'JUMP' | 'ATTACK' | 'HEAVY_ATTACK' | 'COMBO' | 'BLOCK' | 'PARRY' | 'DODGE' | 'CAST' | 'STAGGER' | 'KNOCKDOWN' | 'RECOVERY' | 'DEAD';

const FREE: readonly CombatState[] = ['IDLE', 'WALK', 'RUN', 'SPRINT', 'JUMP'];
const ACT: readonly CombatState[] = [...FREE, 'ATTACK', 'HEAVY_ATTACK', 'COMBO', 'BLOCK', 'PARRY', 'DODGE', 'CAST'];
const HURT: readonly CombatState[] = ['STAGGER', 'KNOCKDOWN', 'DEAD'];
/** Where a fighter may go from each state by choice or by being hit. Anything else is a bug, and is refused. */
export const TRANSITIONS: Record<CombatState, ReadonlySet<CombatState>> = {
  IDLE: new Set([...ACT, ...HURT]), WALK: new Set([...ACT, ...HURT]), RUN: new Set([...ACT, ...HURT]), SPRINT: new Set([...ACT, ...HURT]), JUMP: new Set([...ACT, ...HURT]),
  ATTACK: new Set([...FREE, 'ATTACK', 'COMBO', 'HEAVY_ATTACK', 'DODGE', 'BLOCK', 'PARRY', 'CAST', ...HURT]),
  HEAVY_ATTACK: new Set([...FREE, 'ATTACK', 'HEAVY_ATTACK', 'COMBO', 'DODGE', 'BLOCK', 'PARRY', 'CAST', ...HURT]),
  COMBO: new Set([...FREE, 'ATTACK', 'COMBO', 'HEAVY_ATTACK', 'DODGE', 'BLOCK', 'PARRY', 'CAST', ...HURT]),
  BLOCK: new Set([...ACT, ...HURT]), PARRY: new Set([...ACT, ...HURT]), DODGE: new Set([...ACT, ...HURT]), CAST: new Set([...ACT, ...HURT]),
  STAGGER: new Set([...FREE, 'DODGE', 'STAGGER', 'KNOCKDOWN', 'DEAD']), KNOCKDOWN: new Set(['RECOVERY', 'KNOCKDOWN', 'DEAD']), RECOVERY: new Set([...FREE, 'DEAD']),
  DEAD: new Set(['IDLE']),
};

export class CombatStateMachine {
  private current: CombatState = 'IDLE';
  /** Ticks since the state was entered, and a number that changes on every entry so repeats can be told apart. */
  ticks = 0;
  entry = 0;
  get state() { return this.current; }
  is(...states: CombatState[]) { return states.includes(this.current); }
  can(next: CombatState) { return TRANSITIONS[this.current].has(next); }
  /** Returns false, and changes nothing, when the move is not allowed. */
  enter(next: CombatState): boolean {
    if (next === this.current && FREE.includes(next)) return true;
    if (next !== this.current ? !this.can(next) : !TRANSITIONS[next].has(next)) return false;
    this.current = next; this.ticks = 0; this.entry++; return true;
  }
  tick() { this.ticks++; }
  reset() { this.current = 'IDLE'; this.ticks = 0; this.entry++; }
}
