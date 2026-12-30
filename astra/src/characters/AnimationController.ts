import { type AnimationAction, AnimationMixer, LoopOnce, type Object3D } from 'three';
import { assets } from '../core/AssetManager';
import type { WeaponId } from '../data/types';
import { wrapAngle } from '../shared/math';
import type { Combatant } from './Combatant';

const LOOPS = new Set(['idle', 'walk', 'run', 'sprint', 'stepF', 'stepB', 'stepL', 'stepR', 'block', 'fall']);
/** How long each kind of action takes to blend in, in seconds. Fast for blows, softer for recovery. */
const FADE: Partial<Record<string, number>> = { move: 0.07, cast: 0.09, dodge: 0.05, roll: 0.06, hit: 0.04, launched: 0.05, guardHit: 0.03, parry: 0.04, stagger: 0.1, dead: 0.12, rise: 0.12, down: 0.03 };

/**
 * Chooses and blends clips from the state of a fighter. Attack time is read straight from the simulation, so the
 * blade on screen is the blade that is being tested for hits, even in slow motion or during impact freeze.
 */
export class AnimationController {
  readonly mixer: AnimationMixer; private readonly actions = new Map<string, AnimationAction>(); private weapon: WeaponId; private current: { action: AnimationAction; key: string } | null = null; private readonly fading = new Map<AnimationAction, number>();
  constructor(private readonly root: Object3D, weapon: WeaponId) { this.mixer = new AnimationMixer(root); this.weapon = weapon; }
  private action(name: string): AnimationAction | null {
    let a = this.actions.get(name); if (a) return a; const clip = assets.clips(this.weapon).find((c) => c.name === name); if (!clip) return null; a = this.mixer.clipAction(clip); if (!LOOPS.has(name.replace(/^[a-z]+_/, ''))) { a.setLoop(LoopOnce, 1); a.clampWhenFinished = true; } this.actions.set(name, a); return a;
  }
  setWeapon(w: WeaponId) { if (w === this.weapon) return; this.weapon = w; }
  private play(name: string, key: string, fade: number, rate = 1, phase?: number): AnimationAction | null {
    if (this.current?.key === key) { this.current.action.timeScale = rate; return this.current.action; }
    const a = this.action(name); if (!a) return null; const old = this.current?.action, keep = old && old !== a ? (old.time / Math.max(0.01, old.getClip().duration)) % 1 : 0;
    // The same clip twice in a row (two quick jabs) restarts instead of fading into itself.
    a.reset(); a.enabled = true; a.setEffectiveWeight(this.current ? 0 : 1); a.timeScale = rate; if (phase !== undefined) a.time = phase * a.getClip().duration; else if (rate && LOOPS.has(name.replace(/^[a-z]+_/, '')) && old) a.time = keep * a.getClip().duration; a.play(); if (old && old !== a) this.fading.set(old, old.getEffectiveWeight()); this.fading.delete(a); this.current = { action: a, key }; this.fade = Math.max(0.001, fade); return a;
  }
  private fade = 0.15;

  update(f: Combatant, dt: number, alpha: number) {
    this.setWeapon(f.weapon); const act = f.act, w = f.weapon;
    if (act) {
      const name = act.clip, a = this.play(name, `${name}#${act.id}`, FADE[act.kind] ?? 0.12, 0);
      if (a) { const step = f.freeze > 0 || f.status.disabled ? 0 : act.rate * alpha, n = Math.min(1, (act.t + step) / act.length); a.time = n * a.getClip().duration * 0.9999; }
    } else if (!f.grounded && f.airTicks > 4) this.play(f.velocity.y > 1 ? 'jump' : 'fall', f.velocity.y > 1 ? 'jump' : 'fall', 0.14, f.velocity.y > 1 ? 1 : 1);
    else if (f.guard.raised) { const v = f.speed; if (v > 0.6) this.step(f, v); else this.play(`${w}_block`, `${w}_block`, 0.08); }
    else { const v = f.speed; if (v < 0.35) this.play(`${w}_idle`, `${w}_idle`, 0.2); else if ((f.intent.locked || f.aiming) && v < f.stats.moveSpeed * 1.1) this.step(f, v); else if (v < 2.6) this.play(`${w}_walk`, `${w}_walk`, 0.2, v / (1.35 * f.scale)); else if (v < f.stats.moveSpeed * 1.25) this.play(`${w}_run`, `${w}_run`, 0.18, Math.max(0.6, v / (5.99 * f.scale))); else this.play(`${w}_sprint`, `${w}_sprint`, 0.2, v / (9.22 * f.scale)); }
    const c = this.current?.action; if (c) { const k = Math.min(1, dt / this.fade), was = c.getEffectiveWeight(); c.setEffectiveWeight(Math.min(1, was + k)); for (const [a, from] of this.fading) { const left = from * (1 - c.getEffectiveWeight()); if (left <= 0.001) { a.stop(); this.fading.delete(a); } else a.setEffectiveWeight(left); } }
    this.mixer.update(f.status.disabled ? 0 : dt);
  }
  private step(f: Combatant, v: number) {
    const rel = wrapAngle(Math.atan2(f.velocity.x, f.velocity.z) - f.yaw), s = Math.abs(rel), dir = s < 0.8 ? 'F' : s > 2.35 ? 'B' : rel > 0 ? 'L' : 'R', name = v > 3.9 && dir === 'F' ? 'run' : `step${dir}`; this.play(`${f.weapon}_${name}`, `${f.weapon}_${name}`, 0.16, name === 'run' ? v / (5.99 * f.scale) : v / (2.6 * f.scale));
  }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root); this.actions.clear(); }
}
