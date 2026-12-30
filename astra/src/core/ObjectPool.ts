/** Fixed-size pool. When everything is in use the oldest entry is recycled, so memory never grows during a fight. */
export class ObjectPool<T> {
  private readonly free: T[] = [];
  private readonly used: T[] = [];
  constructor(create: (index: number) => T, readonly size: number, private readonly recycle?: (item: T) => void) { for (let i = 0; i < size; i++) this.free.push(create(i)); }
  get active(): readonly T[] { return this.used; }
  acquire(): T {
    let item = this.free.pop();
    if (item === undefined) { item = this.used.shift()!; this.recycle?.(item); }
    this.used.push(item); return item;
  }
  release(item: T) { const i = this.used.indexOf(item); if (i < 0) return; this.used.splice(i, 1); this.recycle?.(item); this.free.push(item); }
  /** Visits every live item and releases the ones the callback returns false for. */
  sweep(keep: (item: T) => boolean) { for (let i = this.used.length - 1; i >= 0; i--) if (!keep(this.used[i])) { const [item] = this.used.splice(i, 1); this.recycle?.(item); this.free.push(item); } }
  clear() { this.sweep(() => false); }
}
