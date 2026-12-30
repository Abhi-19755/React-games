import type { Element } from './types';

/** Everything that can lie on the ground. Only kinds with an `element` can react, and what a reaction makes never has one. */
export type ZoneKind = 'flame' | 'fireWall' | 'pool' | 'ice' | 'rubble' | 'gust' | 'vacuum' | 'tornado' | 'steam' | 'electric' | 'molten' | 'mud' | 'mist' | 'dust' | 'geyser' | 'updraft';
export interface ZoneSpec {
  element: Element | null;
  /** Damage every `every` ticks to enemies of its owner. */
  damage: number; every: number;
  /** Share of movement speed taken away. */
  slow?: number;
  /** Hides fighters inside from lock-on and from the AI beyond `blind` metres. */
  blind?: number;
  /** Hurts its owner's side as well. */
  everyone?: boolean;
  status?: 'burn' | 'wet' | 'shock';
}
export const ZONES: Record<ZoneKind, ZoneSpec> = {
  flame: { element: 'fire', damage: 2.4, every: 20, status: 'burn' }, fireWall: { element: 'fire', damage: 4, every: 20, status: 'burn' },
  pool: { element: 'water', damage: 0, every: 30, slow: 0.08, status: 'wet' }, ice: { element: 'water', damage: 0, every: 30, slow: 0.45, status: 'wet' },
  rubble: { element: 'earth', damage: 0, every: 30, slow: 0.12 }, gust: { element: 'wind', damage: 0, every: 30 }, vacuum: { element: 'wind', damage: 0, every: 30 }, tornado: { element: 'wind', damage: 3.4, every: 14 },
  steam: { element: null, damage: 0, every: 30, blind: 3.2 }, electric: { element: null, damage: 4.5, every: 24, slow: 0.2, status: 'shock' },
  molten: { element: null, damage: 5, every: 22, slow: 0.25, status: 'burn' }, mud: { element: null, damage: 0, every: 30, slow: 0.42 },
  mist: { element: null, damage: 0, every: 30, blind: 4 }, dust: { element: null, damage: 0.8, every: 24, slow: 0.1, blind: 3.4 },
  geyser: { element: null, damage: 9, every: 24, everyone: true, status: 'burn' }, updraft: { element: null, damage: 0, every: 30 },
};
export interface Reaction { id: string; name: string; makes: ZoneKind | 'expand' | 'absorb'; radius: number; life: number; /** Dealt once, when it forms. */ burst: number; text: string }
const key = (a: Element, b: Element) => [a, b].sort().join('+');
/**
 * What happens when two elements meet. The outcome belongs to whoever brought the second element.
 * Each source zone reacts once, results never react, and the same spot cannot react again for `REACTION_REST` ticks.
 */
export const REACTIONS: Record<string, Reaction> = {
  [key('fire', 'water')]: { id: 'steam', name: 'Steam', makes: 'steam', radius: 3.8, life: 300, burst: 3, text: 'Hides everyone inside' },
  [key('water', 'lightning')]: { id: 'electrified', name: 'Electrified Water', makes: 'electric', radius: 3.2, life: 210, burst: 8, text: 'Shocks whoever stands in it' },
  [key('earth', 'fire')]: { id: 'molten', name: 'Molten Ground', makes: 'molten', radius: 2.6, life: 270, burst: 5, text: 'Burns and slows' },
  [key('wind', 'fire')]: { id: 'wildfire', name: 'Wildfire', makes: 'expand', radius: 1.6, life: 150, burst: 6, text: 'The flames spread' },
  [key('earth', 'water')]: { id: 'mud', name: 'Mud', makes: 'mud', radius: 3.2, life: 360, burst: 0, text: 'Slows movement' },
  [key('wind', 'water')]: { id: 'mist', name: 'Drifting Mist', makes: 'mist', radius: 4.2, life: 330, burst: 0, text: 'A moving veil' },
  [key('earth', 'lightning')]: { id: 'grounded', name: 'Grounded', makes: 'absorb', radius: 0, life: 0, burst: 0, text: 'Stone swallows the lightning' },
  [key('wind', 'earth')]: { id: 'dust', name: 'Dust Storm', makes: 'dust', radius: 4, life: 270, burst: 2, text: 'Blinds and scours' },
};
export const reactionOf = (a: Element, b: Element): Reaction | undefined => (a === b ? undefined : REACTIONS[key(a, b)]);
export const REACTION_REST = 45;
