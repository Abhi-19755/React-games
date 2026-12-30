import type { AbilityId } from '../data/abilities';
import type { Element, MoveKey, Vec3, WeaponId } from '../data/types';

/** What happened in the simulation. The renderer, audio and UI listen; none of them can change the outcome. */
export interface GameEvents {
  hit: { attacker: number; target: number; at: Vec3; damage: number; crit: boolean; heavy: boolean; counter: boolean; element: Element; killed: boolean; combo: number };
  block: { attacker: number; target: number; at: Vec3; perfect: boolean };
  parry: { attacker: number; target: number; at: Vec3 };
  guardBreak: { target: number; at: Vec3 };
  absorb: { target: number; at: Vec3 };
  reflect: { target: number; at: Vec3 };
  immune: { target: number; at: Vec3 };
  swing: { actor: number; weapon: WeaponId; key: MoveKey; heavy: boolean };
  slam: { actor: number; at: Vec3; radius: number; element: Element };
  charge: { actor: number; level: number };
  shoot: { actor: number; at: Vec3; element: Element };
  impact: { at: Vec3; element: Element; radius: number };
  ability: { actor: number; ability: AbilityId; at: Vec3; yaw: number; ultimate: boolean };
  boss: { actor: number; kind: 'telegraph' | 'phase' | 'intro'; phase: number; name: string };
  teleport: { actor: number; from: Vec3; to: Vec3; element: Element };
  dodge: { actor: number; at: Vec3 };
  evade: { actor: number; at: Vec3 };
  step: { actor: number; at: Vec3 };
  jump: { actor: number; at: Vec3 };
  land: { actor: number; at: Vec3; speed: number };
  heal: { actor: number; amount: number };
  status: { actor: number; status: string; on: boolean };
  execution: { attacker: number; target: number; at: Vec3 };
  death: { actor: number; at: Vec3; byPlayer: boolean };
  spawn: { actor: number; at: Vec3 };
  break: { id: number; at: Vec3; kind: string };
  strike: { at: Vec3; element: Element; radius: number };
  denied: { reason: 'stamina' | 'energy' | 'cooldown' | 'locked' };
  slowmo: { scale: number; ticks: number };
}
type Handler<T> = (event: T) => void;

/** A small typed publish/subscribe hub. `on` returns the function that unsubscribes. */
export class EventBus<E extends object = GameEvents> {
  private readonly handlers = new Map<keyof E, Set<Handler<never>>>();
  on<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(type); if (!set) this.handlers.set(type, (set = new Set()));
    set.add(handler as Handler<never>); return () => { set.delete(handler as Handler<never>); };
  }
  emit<K extends keyof E>(type: K, event: E[K]) { this.handlers.get(type)?.forEach((h) => (h as Handler<E[K]>)(event)); }
  clear() { this.handlers.clear(); }
}
