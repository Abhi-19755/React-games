/** Reuses objects instead of making new ones. When all are busy, the oldest is taken. */
export class ObjectPool<T> {
  private readonly free: T[] = []; private readonly live: T[] = []; private made = 0;
  constructor(private readonly make: () => T, private readonly max: number, private readonly retire: (t: T) => void) {}
  acquire(): T { let t = this.free.pop(); if (!t) { if (this.made < this.max) { t = this.make(); this.made++; } else { t = this.live.shift()!; this.retire(t); } } this.live.push(t); return t; }
  /** Keeps each live object for which `keep` is true and retires the rest. */
  sweep(keep: (t: T) => boolean) { for (let i = this.live.length - 1; i >= 0; i--) if (!keep(this.live[i])) { const [t] = this.live.splice(i, 1); this.retire(t); this.free.push(t); } }
  clear() { this.sweep(() => false); }
  get count() { return this.live.length; }
}
