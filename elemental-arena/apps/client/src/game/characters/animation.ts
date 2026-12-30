import type { WarriorId } from '@ea/config';
import { wrapAngle } from '@ea/shared';
import type { Fighter, Phase } from '@ea/simulation';
import { AnimationClip, AnimationMixer, LoopOnce, type AnimationAction, type Object3D } from 'three';
import { assets } from './assets';

const LOOPS = new Set(['idle', 'walk', 'run', 'sprint', 'stepF', 'stepB', 'stepL', 'stepR', 'block', 'fall', 'blockTop']);
const LEGS = /Hips|UpLeg|Leg|Foot|ToeBase/;
const base = (name: string) => name.slice(name.indexOf('_') + 1);
/** Seconds each kind of action takes to blend in: blows snap, recoveries ease. */
const fadeFor = (f: Fighter) => (f.move ? 0.05 : f.cast >= 0 ? 0.07 : f.state === 'STAGGER' ? 0.04 : f.state === 'DODGE' ? 0.05 : 0.12);
interface Choice { name: string; /** Fixed point in the clip, 0 to 1. Left out, the clip runs at `rate`. */ at?: number; rate?: number; key?: string; top?: string }

/**
 * Chooses and blends clips from the state of a fighter. The time inside an attack is read from the simulation, so the
 * foot on screen is the foot that is being tested for hits, in slow motion and during hit-stop as well.
 */
export class AnimationController {
  readonly mixer: AnimationMixer; private readonly actions = new Map<string, AnimationAction>(); private current: { action: AnimationAction; key: string } | null = null; private readonly fading = new Map<AnimationAction, number>(); private fade = 0.12; private top: AnimationAction | null = null; private topWeight = 0; private lastHit = 0;
  constructor(root: Object3D, private readonly warrior: WarriorId) { this.mixer = new AnimationMixer(root); }
  private action(name: string): AnimationAction | null {
    const known = this.actions.get(name); if (known) return known; const layered = name.endsWith('Top'), list = assets.clips(this.warrior); let clip = list.find((c) => c.name === (layered ? name.slice(0, -3) : name)); if (!clip) return null;
    // An upper-body layer is the same clip without its hips and legs, so it can play over any footwork.
    if (layered) clip = new AnimationClip(name, clip.duration, clip.tracks.filter((t) => !LEGS.test(t.name)));
    const a = this.mixer.clipAction(clip); if (!LOOPS.has(base(name)) && !LOOPS.has(name)) { a.setLoop(LoopOnce, 1); a.clampWhenFinished = true; } this.actions.set(name, a); return a;
  }
  private choose(f: Fighter, phase: Phase, t: number, won: boolean, alpha: number): Choice {
    const w = this.warrior, step = f.freeze > 0 || f.charging ? 0 : alpha, at = (len: number) => Math.min(1, (f.t + step) / Math.max(1, len));
    if (phase === 'intro' && f.state === 'IDLE') return { name: `${w}_intro`, at: Math.min(1, t / 120) };
    if ((phase === 'matchEnd' || (phase === 'roundEnd' && t > 50)) && won && ['IDLE', 'RUN', 'WALK'].includes(f.state)) return { name: `${w}_victory`, rate: 1 };
    if (f.move) return { name: `${w}_${f.move}`, at: at(f.length), key: `${f.move}${f.state}` };
    if (f.cast >= 0) return { name: `${w}_c${f.cast}`, at: at(f.length) };
    switch (f.state) {
      case 'STAGGER': { const s = f.stun ?? 'hitA'; if (s === 'launched') return { name: 'launched', at: Math.min(1, (f.t + step) / 30) }; if (s === 'held') return { name: 'fall', rate: 0.5 }; return { name: s === 'guardHit' ? `${w}_guardHit` : s, at: at(f.length) }; }
      case 'KNOCKDOWN': return { name: 'down', at: at(34) }; case 'RECOVERY': return { name: 'rise', at: at(f.length || 30) }; case 'DEAD': return { name: 'death', at: at(80) };
      case 'PARRY': return f.length > 30 ? { name: `${w}_counterStrike`, at: at(34) } : { name: `${w}_parry`, at: at(18) };
      case 'DODGE': { const r = wrapAngle(Math.atan2(f.dx, f.dz) - f.yaw), s = Math.abs(r); return { name: `dodge${s < 0.8 ? 'F' : s > 2.35 ? 'B' : r > 0 ? 'L' : 'R'}`, at: at(26) }; }
      case 'JUMP': return { name: 'jump', at: at(20), key: `jump${f.jumps}` }; case 'FALL': return { name: 'fall', rate: 1 };
      default: return this.locomotion(f);
    }
  }
  private locomotion(f: Fighter): Choice {
    const w = this.warrior, v = Math.hypot(f.vx, f.vz); if (f.state === 'LAND' && f.t < 9 && v < 2) return { name: 'land', at: Math.min(1, f.t / 14) };
    const guard = f.state === 'BLOCK'; if (v < 0.35) return guard ? { name: `${w}_block`, rate: 1 } : { name: `${w}_idle`, rate: 1 };
    const rel = wrapAngle(Math.atan2(f.vx, f.vz) - f.yaw), s = Math.abs(rel), dir = s < 0.8 ? 'F' : s > 2.35 ? 'B' : rel > 0 ? 'L' : 'R';
    if (guard) return { name: `${w}_step${dir}`, rate: v / 3, top: `${w}_blockTop` };
    if (f.state === 'SPRINT') return { name: `${w}_sprint`, rate: v / 9.22 }; if (dir === 'F') return v < 2.8 ? { name: `${w}_walk`, rate: v / 1.35 } : { name: `${w}_run`, rate: Math.max(0.6, v / 5.99) };
    return { name: `${w}_step${dir}`, rate: Math.min(1.7, v / 3) };
  }
  update(f: Fighter, dt: number, alpha: number, phase: Phase, phaseTime: number, won: boolean) {
    const c = this.choose(f, phase, phaseTime, won, alpha), fresh = f.t < this.lastHit && (f.state === 'STAGGER' || !!f.move); this.lastHit = f.t; const key = c.key ?? c.name;
    if (this.current?.key !== key || (fresh && c.at !== undefined)) { const a = this.action(c.name); if (a && !(this.current?.action === a && c.at !== undefined && this.current.key === key)) { const old = this.current?.action, same = old && LOOPS.has(base(old.getClip().name)) && LOOPS.has(base(c.name)) ? (old.time / Math.max(0.01, old.getClip().duration)) % 1 : 0; a.reset(); a.enabled = true; a.setEffectiveWeight(old && old !== a ? 0 : 1); a.time = same * a.getClip().duration; a.play(); if (old && old !== a) this.fading.set(old, old.getEffectiveWeight()); this.fading.delete(a); this.current = { action: a, key }; this.fade = fadeFor(f); } }
    const now = this.current?.action; if (!now) return; if (c.at !== undefined) { now.timeScale = 0; now.time = Math.min(0.9999, c.at) * now.getClip().duration; } else now.timeScale = c.rate ?? 1;
    const k = Math.min(1, now.getEffectiveWeight() + dt / this.fade); now.setEffectiveWeight(k); for (const [a, from] of this.fading) { const left = from * (1 - k); if (left < 0.002) { a.stop(); this.fading.delete(a); } else a.setEffectiveWeight(left); }
    // Guard held over moving feet: the layer outweighs the footwork's own arms.
    if (c.top) { this.top ??= this.action(c.top); this.top?.play(); } this.topWeight += ((c.top ? 1 : 0) - this.topWeight) * Math.min(1, dt * 14); if (this.top) this.top.setEffectiveWeight(this.topWeight * 6);
    this.mixer.update(f.freeze > 0 ? 0 : dt);
  }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.mixer.getRoot() as Object3D); this.actions.clear(); }
}
