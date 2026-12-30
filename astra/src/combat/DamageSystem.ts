import type { Element } from '../data/types';

export interface DamageInput {
  base: number; strength: number; weaponPower: number; critChance: number; critDamage: number; defense: number;
  /** Product of the target's status and shield modifiers. */
  taken: number;
  /** Hits already landed in this combo. Long combos hit softer. */
  comboHits: number;
  counter?: boolean; charge?: number; backstab?: boolean; bonus?: number; blocked?: boolean;
  element: Element; resist?: Partial<Record<Element, number>>;
  /** 0..1 roll supplied by the caller, so fights can be replayed and tested. */
  roll: number;
}
export interface DamageResult { amount: number; crit: boolean }
/** Damage that still gets through an ordinary block. */
export const CHIP = 0.12;
/** 20 defence stops 1/6 of a hit, 100 stops half. Never reaches full immunity. */
export const mitigation = (defense: number) => 100 / (100 + Math.max(0, defense));
export const comboScale = (hits: number) => Math.max(0.45, 1 - 0.06 * hits);

export function computeDamage(i: DamageInput): DamageResult {
  const crit = !i.blocked && i.roll < i.critChance;
  const amount = i.base * i.strength * i.weaponPower * mitigation(i.defense) * i.taken * comboScale(i.comboHits) * (1 + (i.charge ?? 0)) * (i.bonus ?? 1)
    * (crit ? i.critDamage : 1) * (i.counter ? 1.35 : 1) * (i.backstab ? 1.2 : 1) * (i.blocked ? CHIP : 1) * (1 - (i.resist?.[i.element] ?? 0));
  return { amount: Math.max(0, Math.round(amount * 10) / 10), crit };
}
