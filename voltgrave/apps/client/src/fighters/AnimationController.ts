import { AnimationMixer, LoopOnce, LoopRepeat, type AnimationAction, type AnimationClip, type Object3D } from 'three';
import { clamp, damp, type FighterState } from '@voltgrave/shared';

type ClipInfo = Record<string, { loop: boolean; speed: number }>;
const REQUIRED = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'stepF', 'stepB', 'stepL', 'stepR', 'block', 'dodgeF', 'dodgeB', 'dodgeL', 'dodgeR', 'roll',
  'hitA', 'hitB', 'hitHeavy', 'launched', 'down', 'rise', 'stunned', 'p1', 'p2', 'p3', 'k1', 'k2', 'hp', 'hk', 'air', 'low', 'slide', 'dive', 'throw', 'special', 'ultimate'];

/** Picks and blends skeletal clips from simulation state. It reads the simulation and never changes it. */
export class AnimationController {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private readonly weights = new Map<string, number>();
  private readonly info: ClipInfo;
  /** Shared stride phase, so every gait stays in step while they blend. */
  private stride = 0;
  private last = '';
  /** Feet that have touched down since the start. The renderer plays a step each time this goes up. */
  footfalls = 0;

  constructor(root: Object3D, clips: AnimationClip[], info: ClipInfo) {
    this.info = info;
    this.mixer = new AnimationMixer(root);
    const missing = REQUIRED.filter((n) => !clips.some((c) => c.name === n));
    if (missing.length) throw new Error(`Model is missing clips: ${missing.join(', ')}`);
    for (const clip of clips) {
      const a = this.mixer.clipAction(clip);
      a.setLoop(info[clip.name]?.loop === false ? LoopOnce : LoopRepeat, Infinity);
      a.clampWhenFinished = true; a.play(); a.timeScale = 0;
      this.actions.set(clip.name, a); this.weights.set(clip.name, clip.name === 'idle' ? 1 : 0);
      a.setEffectiveWeight(clip.name === 'idle' ? 1 : 0); a.timeScale = 0;
    }
  }

  /** `squared` is true when the fighter is facing an opponent, which switches walking to guarded footwork. */
  update(s: FighterState, dt: number, squared: boolean) {
    const c = s.combat, want = new Map<string, number>(); let rate = 16;
    const single = (name: string, t?: number) => {
      want.set(name, 1);
      const a = this.actions.get(name)!, len = a.getClip().duration, tag = `${name}#${c.actionId}`;
      // Timed actions follow the simulation clock exactly, so contact frames and hits agree.
      if (t !== undefined) a.time = clamp(t, 0, 1) * len * 0.9999;
      else if (this.last !== tag && this.info[name]?.loop === false) a.time = 0;
      else a.time = this.info[name]?.loop === false ? Math.min(a.time + dt, len * 0.9999) : (a.time + dt) % len;
      this.last = tag;
    };
    const part = c.actionLength > 0 ? c.actionTime / c.actionLength : undefined;
    switch (c.action) {
      case 'attack': rate = 38; single(c.move!, part); break;
      case 'dodge': rate = 34; single(`dodge${c.dodge}`, part); break;
      case 'roll': rate = 40; single('roll', part); break;
      case 'block': rate = 30; single('block'); break;
      case 'blockstun': rate = 40; single('block', 0.2 * (1 - (part ?? 0))); break;
      case 'hit': rate = 45; single(c.heavyHit ? 'hitHeavy' : c.comboHits % 2 ? 'hitA' : 'hitB', part); break;
      case 'launched': rate = 30; single('launched', c.actionTime / 0.4); break;
      case 'down': case 'ko': rate = 30; single('down', c.actionTime / 0.2); break;
      case 'rise': rate = 24; single('rise', part); break;
      case 'stunned': rate = 14; single('stunned'); break;
      default: this.move(s, dt, squared, want, single);
        if (s.move === 'jump' || s.move === 'land') rate = 26;
    }
    let sum = 0;
    for (const [n, w] of this.weights) { const v = w + ((want.get(n) ?? 0) - w) * damp(rate, dt), k = v < 0.002 ? 0 : v; this.weights.set(n, k); sum += k; }
    for (const [n, w] of this.weights) this.actions.get(n)!.setEffectiveWeight(w / (sum || 1));
    this.mixer.update(0);
  }

  private move(s: FighterState, dt: number, squared: boolean, want: Map<string, number>, single: (n: string, t?: number) => void) {
    if (s.move === 'jump') return single('jump', s.moveTime / 0.36);
    if (s.move === 'fall') return single('fall');
    if (s.move === 'land') return single('land', s.moveTime / 0.34);
    this.last = '';
    const idle = this.actions.get('idle')!; idle.time = (idle.time + dt) % idle.getClip().duration;
    const speed = Math.hypot(s.velocity.x, s.velocity.z), walk = this.info.walk.speed, run = this.info.run.speed;
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), ahead = (s.velocity.x * sin + s.velocity.z * cos) / (speed || 1), left = (s.velocity.x * cos - s.velocity.z * sin) / (speed || 1);
    const g = clamp(speed / (walk * 0.6), 0, 1), r = clamp((speed - walk) / (run - walk), 0, 1) * clamp((ahead - 0.2) * 2.5, 0, 1);
    want.set('idle', 1 - g); want.set('run', g * r);
    if (squared) {
      const f = Math.abs(ahead), l = Math.abs(left), n = f + l || 1;
      want.set(ahead >= 0 ? 'stepF' : 'stepB', (g * (1 - r) * f) / n); want.set(left >= 0 ? 'stepL' : 'stepR', (g * (1 - r) * l) / n);
    } else want.set('walk', g * (1 - r));
    // Advance the stride by distance covered, so feet match the ground at any speed.
    let metres = 0, total = 0;
    for (const [n, w] of want) if (n !== 'idle') { metres += w * this.info[n].speed * this.actions.get(n)!.getClip().duration; total += w; }
    if (total > 0.01) { const before = this.stride; this.stride = (before + (speed * dt) / (metres / total)) % 1; if (g > 0.5 && Math.floor(before * 2 + 0.9) !== Math.floor(this.stride * 2 + 0.9)) this.footfalls++; }
    for (const n of ['walk', 'run', 'stepF', 'stepB', 'stepL', 'stepR']) { const a = this.actions.get(n)!; a.time = this.stride * a.getClip().duration; }
  }

  /** Freezes one clip at a normalised time. Used by the model lab. */
  pose(name: string, t: number) {
    const clip = this.actions.get(name); if (!clip) throw new Error(`No clip called ${name}`);
    for (const [n, a] of this.actions) a.setEffectiveWeight(n === name ? 1 : 0);
    clip.time = t * clip.getClip().duration * 0.9999; this.mixer.update(0);
  }

  dispose() { this.mixer.stopAllAction(); }
}
