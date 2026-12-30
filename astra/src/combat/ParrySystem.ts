export type GuardResult = 'none' | 'block' | 'perfect' | 'parry';
/** Raise the guard this recently to parry: the attacker is thrown off balance and time slows. */
export const PARRY_TICKS = 7;
/** Slightly late still costs nothing: no chip damage, no posture loss. */
export const PERFECT_TICKS = 14;
/** After a parry or a perfect block, this long to answer with a stronger counterattack. */
export const RIPOSTE_TICKS = 48;
/** Letting go and pressing again too fast gives an ordinary block, so mashing is not a defence. */
export const REPEAT_TICKS = 22;

/** Tracks when the guard went up. */
export class Guard {
  private since = -1;
  private cooldown = 0;
  private honest = true;
  riposte = 0;
  get raised() { return this.since >= 0; }
  tick(held: boolean) {
    if (this.riposte > 0) this.riposte--;
    if (this.cooldown > 0) this.cooldown--;
    if (!held) { if (this.since >= 0) this.cooldown = REPEAT_TICKS; this.since = -1; return; }
    if (this.since < 0) { this.honest = this.cooldown === 0; this.since = 0; } else this.since++;
  }
  /** `facing` is the cosine between where the fighter looks and where the blow comes from. */
  judge(facing: number, unblockable = false): GuardResult {
    if (!this.raised || facing < 0.2) return 'none';
    if (this.honest && this.since <= PARRY_TICKS) return 'parry';
    if (unblockable) return 'none';
    return this.honest && this.since <= PERFECT_TICKS ? 'perfect' : 'block';
  }
  reset() { this.since = -1; this.cooldown = 0; this.riposte = 0; this.honest = true; }
}
