import { type Camera, Vector3 } from 'three';

interface Num { el: HTMLSpanElement; at: Vector3; age: number; dx: number; live: boolean }
/** Damage figures, moved straight in the DOM so React never re-renders during a fight. */
export class DamageNumbers {
  private readonly pool: Num[] = []; private next = 0; private readonly v = new Vector3(); enabled = true;
  constructor(host: HTMLElement) { for (let i = 0; i < 22; i++) { const el = document.createElement('span'); el.className = 'dmg'; host.append(el); this.pool.push({ el, at: new Vector3(), age: 9, dx: 0, live: false }); } }
  show(x: number, y: number, z: number, text: string, kind: 'dealt' | 'taken' | 'big' | 'word' | 'good') { if (!this.enabled && kind !== 'word' && kind !== 'good') return; const n = this.pool[(this.next = (this.next + 1) % this.pool.length)]; n.at.set(x, y, z); n.age = 0; n.live = true; n.dx = (Math.random() - 0.5) * 50; n.el.textContent = text; n.el.className = `dmg ${kind}`; }
  update(dt: number, camera: Camera, w: number, h: number) { for (const n of this.pool) { if (!n.live) continue; n.age += dt; if (n.age > 0.95) { n.live = false; n.el.style.opacity = '0'; continue; } this.v.copy(n.at).project(camera); if (this.v.z > 1) { n.el.style.opacity = '0'; continue; } const k = n.age / 0.95, pop = n.age < 0.09 ? 0.6 + (n.age / 0.09) * 0.75 : Math.max(1, 1.35 - (n.age - 0.09) * 3); n.el.style.transform = `translate(${(this.v.x * 0.5 + 0.5) * w + n.dx * k}px, ${(0.5 - this.v.y * 0.5) * h - 70 * (1 - (1 - k) ** 2)}px) translate(-50%,-50%) scale(${pop})`; n.el.style.opacity = String(Math.min(1, (1 - k) * 2.4)); } }
  dispose() { this.pool.forEach((n) => n.el.remove()); }
}
