import type { RealmDefinition, WeatherKind } from '../realms/types';

export interface Flash { /** Direction from the player, in radians, and how far away it struck. */ yaw: number; distance: number }
/** Decides what the sky is doing: showers that build and pass, wind, wet ground and lightning. No rendering. */
export class WeatherSystem {
  /** What falls, how hard (0..1), wind strength, wetness of the ground and current lightning brightness. */
  kind: WeatherKind; intensity = 0; wind = 1; wet = 0; flash = 0; hour: number;
  private target = 1; private change: number; private next: number; private stutter = 0;
  constructor(private readonly realm: RealmDefinition, private readonly random: () => number = Math.random) { this.kind = realm.weather; this.hour = realm.hour; this.intensity = realm.weather === 'clear' ? 0 : 0.8; this.change = 40 + random() * 60; this.next = this.gap(); }
  private gap() { return this.realm.storms <= 0 ? Infinity : (4 + this.random() * 22) / Math.max(0.12, this.realm.storms); }
  get raining() { return this.kind === 'rain' || this.kind === 'storm'; }

  step(dt: number, onFlash: (f: Flash) => void) {
    const r = this.realm; this.hour = (this.hour + (r.timeRate * dt) / 60) % 24; this.change -= dt;
    if (this.change <= 0) {
      // Fade out what was falling before anything else begins.
      if (this.intensity > 0.05 && this.target > 0) { this.target = 0; this.change = 5; } else { const storm = r.storms > 0 && !['embers', 'clear'].includes(r.weather) && this.random() < 0.3 + r.storms; this.kind = storm ? (this.random() < 0.5 ? 'storm' : 'rain') : r.weather; this.target = this.kind === 'clear' ? 0 : 0.55 + this.random() * 0.45; this.change = 45 + this.random() * 80; }
    }
    this.intensity += (this.target - this.intensity) * Math.min(1, dt * 0.4); const gust = 0.5 + 0.5 * Math.sin(this.hour * 700) * Math.sin(this.hour * 293); this.wind += ((this.kind === 'storm' ? 2.4 : this.kind === 'rain' ? 1.6 : 0.8) + gust * 0.8 - this.wind) * Math.min(1, dt * 0.6);
    this.wet = Math.max(0, Math.min(1, this.wet + (this.raining ? this.intensity * 0.05 : -0.012) * dt));
    this.flash = Math.max(0, this.flash - dt * 4.2); if (this.stutter > 0 && (this.stutter -= dt) <= 0) this.flash = 0.8;
    this.next -= dt * (this.kind === 'storm' ? 3 : 1); if (this.next <= 0) { this.next = this.gap(); this.flash = 1; this.stutter = 0.09 + this.random() * 0.12; onFlash({ yaw: this.random() * Math.PI * 2, distance: 140 + this.random() * 260 }); }
  }
}
/** Sun height for an hour of the day, -1 at midnight to 1 at noon, and its direction. */
export function sunAt(hour: number): { x: number; y: number; z: number; night: boolean; strength: number } {
  const a = ((hour - 6) / 12) * Math.PI, up = Math.sin(a), night = up < 0.02, e = night ? 0.62 : Math.max(0.16, up * 0.92), side = night ? 0.7 : Math.cos(a), l = Math.hypot(side, e, 0.42); return { x: side / l, y: e / l, z: 0.42 / l, night, strength: night ? 0.42 : 0.45 + 0.55 * Math.min(1, up * 2.2) };
}
