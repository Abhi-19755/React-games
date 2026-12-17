import { audio } from '../audio/AudioManager';
import { Color, Vector3, type Object3D } from 'three';
import type { CombatEvent, FighterDefinition, HitWeight } from '@voltgrave/shared';

export interface Spark { pos: Vector3; vel: Vector3; age: number; life: number; size: number; color: Color; drag: number; gravity: number }
export interface Ring { pos: Vector3; age: number; life: number; size: number; color: Color; flat: boolean }
export interface Rock { pos: Vector3; age: number; life: number; height: number; width: number; spin: number; lean: number }
export interface Bolt { pos: Vector3; age: number; life: number; seed: number; color: Color }
export interface Pop { pos: Vector3; age: number; life: number; text: string; kind: 'light' | 'heavy' | 'good' | 'note' }

const FORCE: Record<HitWeight, number> = { light: 0.35, medium: 0.6, heavy: 1, special: 1, ultimate: 1.5 };
const cap = <T>(list: T[], item: T, max: number) => { if (list.length >= max) list.shift(); list.push(item); };

/**
 * Turns combat events into things to look at. Plain mutable lists: the Effects component draws them each frame
 * without React re-rendering. Nothing in here can change the fight.
 */
class FxDirector {
  sparks: Spark[] = []; rings: Ring[] = []; rocks: Rock[] = []; pops: Pop[] = []; bolts: Bolt[] = [];
  flash = [0, 0]; rigs: (Object3D | null)[] = [null, null];
  /** Slow motion for knockouts. The match loop multiplies its clock by this. */
  timeScale = 1; private slow = 0;
  drama = 0; subject = 0; private dramaLeft = 0;
  /** Camera kick wanted this frame. */
  kick = 0;
  calm = false;
  /** Online, time belongs to the server, so knockouts play at full speed. */
  realtime = false;
  private fighters: FighterDefinition[] = [];
  floorOf: (i: number) => number = () => 0;
  /** -1 left to 1 right of the screen, per fighter. */
  pan: (i: number) => number = () => 0;
  floor(i: number) { return this.floorOf(i); }

  begin(fighters: FighterDefinition[]) { this.fighters = fighters; this.clear(); }
  clear() { this.sparks = []; this.rings = []; this.rocks = []; this.pops = []; this.bolts = []; this.flash = [0, 0]; this.timeScale = 1; this.slow = this.drama = this.dramaLeft = this.kick = 0; }
  accent(i: number) { return new Color(this.fighters[i]?.accent ?? '#ffffff'); }

  tick(dt: number) {
    this.flash = this.flash.map((f) => f * Math.exp(-15 * dt));
    this.slow = Math.max(0, this.slow - dt); this.timeScale = this.realtime ? 1 : this.slow > 0 ? 0.28 : Math.min(1, this.timeScale + dt * 3);
    this.dramaLeft = Math.max(0, this.dramaLeft - dt); this.drama = this.dramaLeft > 0 ? 1 : 0;
    const t = dt * this.timeScale;
    for (const s of this.sparks) { s.age += t; s.vel.multiplyScalar(Math.exp(-s.drag * t)); s.vel.y -= s.gravity * t; s.pos.addScaledVector(s.vel, t); if (s.pos.y < 0.02) { s.pos.y = 0.02; s.vel.y *= -0.35; } }
    for (const list of [this.rings, this.rocks, this.pops, this.bolts]) for (const o of list) o.age += list === this.pops ? dt : t;
    this.sparks = this.sparks.filter((s) => s.age < s.life); this.rings = this.rings.filter((s) => s.age < s.life); this.rocks = this.rocks.filter((s) => s.age < s.life); this.pops = this.pops.filter((s) => s.age < s.life); this.bolts = this.bolts.filter((s) => s.age < s.life);
  }

  burst(at: Vector3, color: Color, n: number, speed: number, o: Partial<Pick<Spark, 'life' | 'size' | 'drag' | 'gravity'>> & { up?: number } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e), v = speed * (0.35 + Math.random() * 0.9);
      cap(this.sparks, { pos: at.clone(), vel: new Vector3(Math.cos(a) * r * v, e * v + (o.up ?? 0), Math.sin(a) * r * v), age: 0, life: (o.life ?? 0.4) * (0.6 + Math.random() * 0.8), size: (o.size ?? 0.035) * (0.6 + Math.random() * 0.8), color, drag: o.drag ?? 4, gravity: o.gravity ?? 9 }, 480);
    }
  }
  ring(at: Vector3, color: Color, size: number, life: number, flat = false) { cap(this.rings, { pos: at.clone(), age: 0, life, size, color, flat }, 24); }
  rock(x: number, y: number, z: number, height: number, width: number, life: number, lean = 0, delay = 0) { cap(this.rocks, { pos: new Vector3(x, y, z), age: -delay, life, height, width, spin: Math.random() * 6.283, lean }, 90); }
  pop(at: Vector3, text: string, kind: Pop['kind']) { cap(this.pops, { pos: at.clone().add(new Vector3((Math.random() - 0.5) * 0.3, 0.25, (Math.random() - 0.5) * 0.3)), age: 0, life: kind === 'light' ? 0.65 : 0.95, text, kind }, 14); }

  bolt(x: number, y: number, z: number, color: Color, delay = 0) { cap(this.bolts, { pos: new Vector3(x, y, z), age: -delay, life: 0.32, seed: Math.random() * 99, color }, 24); }
  /** Keeps the camera on the winner while the result is announced. */
  celebrate(i: number) { this.subject = i; this.drama = 1; this.dramaLeft = Math.max(this.dramaLeft, 0.2); }

  handle(e: CombatEvent) {
    audio.handle(e, this.fighters.map((f) => f.id), (i) => this.pan(i));
    const at = 'position' in e ? new Vector3(e.position.x, e.position.y, e.position.z) : new Vector3();
    switch (e.type) {
      case 'hit': {
        const k = FORCE[e.weight], own = this.accent(e.attacker), hot = new Color('#fff1d6');
        this.flash[e.target] = e.armored ? 0.25 : 0.5 + 0.35 * k; this.kick = Math.max(this.kick, k * 0.9);
        this.burst(at, hot, Math.round(8 + 14 * k), 4 + 5 * k, { life: 0.26 + 0.12 * k }); this.burst(at, own, Math.round(6 + 16 * k), 3 + 4 * k, { life: 0.4 + 0.25 * k, size: 0.045 });
        this.ring(at, own, 0.35 + 0.42 * k, 0.16 + 0.1 * k);
        this.pop(at, String(Math.max(1, Math.round(e.damage))), k >= 1 ? 'heavy' : 'light');
        if (e.counter) this.pop(at.clone().setY(at.y + 0.35), 'Counter', 'good');
        if (e.weight === 'ultimate') this.ultimateHit(e.attacker, at);
        break;
      }
      case 'block': this.burst(at, new Color('#9fd8ff'), 12, 4, { life: 0.25 }); this.ring(at, new Color('#9fd8ff'), 0.55, 0.2); this.kick = Math.max(this.kick, 0.25); break;
      case 'parry': this.burst(at, new Color('#ffffff'), 30, 7, { life: 0.4 }); this.ring(at, new Color('#dff4ff'), 1.5, 0.34); this.pop(at, 'Parry', 'good'); this.flash[e.target] = 0.35; this.kick = Math.max(this.kick, 0.6); break;
      case 'guardbreak': this.burst(at, new Color('#ff5a3a'), 34, 6, { life: 0.6 }); this.ring(at, new Color('#ff5a3a'), 1.7, 0.4); this.pop(at, 'Guard break', 'heavy'); this.kick = Math.max(this.kick, 1); break;
      case 'evade': this.pop(at, 'Evaded', 'note'); break;
      case 'dodge': this.ring(at.setY(at.y + 0.04), new Color('#9fb6bd'), 0.9, 0.3, true); break;
      case 'enrage': {
        const own = this.accent(e.fighter), mid = at.clone().setY(at.y + 1.2); this.flash[e.fighter] = 0.9; this.kick = 1.4; this.dramaLeft = 0.8; this.subject = e.fighter;
        this.burst(mid, own, 80, 9, { life: 0.8, size: 0.05 }); this.ring(at.clone().setY(at.y + 0.06), own, 5, 0.7, true); this.ring(mid, own, 2.2, 0.45); this.pop(mid.setY(at.y + 2.1), 'Enraged', 'heavy');
        for (let n = 0; n < 5; n++) this.bolt(at.x + Math.sin(n * 1.257) * 1.3, at.y, at.z + Math.cos(n * 1.257) * 1.3, own, n * 0.05);
        break;
      }
      case 'land': this.ring(at.setY(at.y + 0.04), new Color('#93a6ab'), 1.3, 0.4, true); this.burst(at, new Color('#8fa7b0'), 16, 2.6, { up: 1.6, life: 0.35, size: 0.028 }); this.kick = Math.max(this.kick, 0.5); break;
      case 'ko': this.slow = this.calm ? 0.25 : 1.1; this.drama = 1; this.dramaLeft = 1.3; this.subject = e.fighter; this.kick = 1.6; break;
      case 'move': if (e.move === 'ultimate') { this.dramaLeft = 0.7; this.subject = e.fighter; this.flash[e.fighter] = 0.4; } break;
      case 'shoot': this.burst(at, this.accent(e.fighter), 8, 3); this.ring(at, this.accent(e.fighter), 0.5, 0.2); break;
      case 'fizzle': if (e.kind === 'shard') this.burst(at, new Color('#fff0d2'), 9, 3.5, { life: 0.35, size: 0.05 }); break;
    }
  }
  /** Ultimates leave their signature where they land, hit or miss. The match loop calls this on the contact tick. */
  ultimateLands(i: number, at: Vector3, radius = 3) {
    audio.ultimateLands(this.fighters[i].id);
    const own = this.accent(i), id = this.fighters[i].id; this.kick = 1.5;
    if (id === 'voltgrave') {
      const n = Math.round(radius * 3); this.ring(at.clone().setY(at.y + 0.06), own, radius, 0.4, true);
      for (let k = 0; k < n; k++) { const a = (k / n) * 6.283; this.bolt(at.x + Math.sin(a) * radius * 0.92, at.y, at.z + Math.cos(a) * radius * 0.92, own, Math.random() * 0.06); }
      return;
    }
    this.ring(at.clone().setY(at.y + 0.06), own, id === 'dolmen' ? 6 : 3.4, 0.6, true); this.ring(at.clone().setY(at.y + 0.08), new Color('#ffffff'), id === 'dolmen' ? 4 : 2.2, 0.35, true);
    if (id === 'dolmen') for (let n = 0; n < 9; n++) { const a = (n / 9) * 6.283; this.rock(at.x + Math.sin(a) * 3.4, at.y, at.z + Math.cos(a) * 3.4, 2.5 + Math.random() * 0.8, 0.5, 1.9, 0.12, n * 0.018); }
    else this.burst(at.clone().setY(at.y + 0.3), own, 70, 9, { life: 0.7, size: 0.05, up: 2 });
  }
  private ultimateHit(i: number, at: Vector3) { this.burst(at, this.accent(i), 22, 8, { life: 0.6, size: 0.05 }); }
}
export const fx = new FxDirector();
