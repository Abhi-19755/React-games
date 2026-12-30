/** Cooldowns for a set of slots, in ticks. */
export class CooldownManager {
  private readonly left = new Map<string, { left: number; total: number }>();
  /** Shortens new cooldowns. 0.2 means 20% shorter. */
  reduction = 0;
  start(id: string, seconds: number) { const total = Math.max(1, Math.round(seconds * 60 * (1 - this.reduction))); this.left.set(id, { left: total, total }); }
  tick() { for (const [id, c] of this.left) if (--c.left <= 0) this.left.delete(id); }
  ready(id: string) { return !this.left.has(id); }
  seconds(id: string) { return (this.left.get(id)?.left ?? 0) / 60; }
  /** 1 just after use, 0 when ready. */
  fraction(id: string) { const c = this.left.get(id); return c ? c.left / c.total : 0; }
  reset() { this.left.clear(); }
}
