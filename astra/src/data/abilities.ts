import { ACTION_TICKS as T } from './moves';
import type { Element, WeaponId } from './types';

export type AbilityKind = 'offense' | 'defense';
export type CastClip = 'cast' | 'throw' | 'slamCast' | 'spinCast' | 'wardCast' | 'dashCast' | 'ultimate' | 'parry';
export interface AbilityInfo {
  id: AbilityId; weapon: WeaponId; kind: AbilityKind; /** 0-4 within its kind. */ slot: number; name: string; text: string; element: Element;
  /** Seconds. */ cooldown: number; energy: number; stamina: number;
  /** Tick at which the power takes effect, and how long the caster is committed. */
  clip: CastClip; at: number; length: number; range: number; ultimate: boolean; icon: string;
}
export const ABILITY_ORDER = {
  sword: ['agniSlash', 'blazingDash', 'infernoCyclone', 'solarBlade', 'agniAstra', 'flameShield', 'divineParry', 'ashStep', 'fireArmor', 'phoenixBlessing'],
  gadha: ['earthSplitter', 'thunderSmash', 'mountainBreaker', 'earthquake', 'vajraPralaya', 'mountainShield', 'ironBody', 'earthWall', 'thunderCounter', 'immovableWarrior'],
  bow: ['divineArrow', 'tripleArrow', 'poisonArrow', 'arrowRain', 'brahmastra', 'windBarrier', 'shadowStep', 'celestialShield', 'windCloak', 'divineRecovery'],
  spear: ['piercingStrike', 'lightningSpear', 'spearCyclone', 'frozenImpale', 'rudraAstra', 'spearGuard', 'iceBarrier', 'counterThrust', 'lightningEscape', 'divineProtection'],
} as const;
export type AbilityId = (typeof ABILITY_ORDER)[WeaponId][number];

type Row = [name: string, element: Element, clip: CastClip, at: number, cooldown: number, energy: number, stamina: number, range: number, icon: string, text: string, length?: number];
const ROWS: Record<AbilityId, Row> = {
  agniSlash: ['Agni Slash', 'fire', 'cast', 14, 5, 14, 6, 16, '☽', 'A burning crescent flies forward, passes through enemies and sets them alight.'],
  blazingDash: ['Blazing Dash', 'fire', 'dashCast', 8, 7, 16, 10, 10, '➹', 'Rush up to 9 metres to your target, cutting everything on the way.'],
  infernoCyclone: ['Inferno Cyclone', 'fire', 'spinCast', 8, 10, 24, 14, 3.4, '✺', 'Three full turns of flame that draw enemies in, then throw them out.'],
  solarBlade: ['Solar Blade', 'fire', 'cast', 14, 12, 28, 8, 60, '☀', 'A focused lance of sunlight. Long range, and it bursts where it lands.'],
  agniAstra: ['Agni Astra', 'fire', 'ultimate', 70, 60, 70, 0, 26, '🜂', 'Ultimate. A flaming sword the size of a temple falls on your target and leaves the ground burning.'],
  flameShield: ['Flame Shield', 'fire', 'wardCast', 15, 14, 18, 0, 0, '◉', 'Absorbs 70 damage for 6 seconds. Anyone who strikes it up close catches fire.'],
  divineParry: ['Divine Parry', 'fire', 'parry', 3, 9, 10, 0, 0, '⟲', 'For just over half a second, the next attack is thrown back at its owner.'],
  ashStep: ['Ash Step', 'fire', 'dashCast', 5, 6, 10, 0, 0, '⁂', 'Vanish and reappear 5 metres away. The ash you leave behind bursts.', 16],
  fireArmor: ['Fire Armor', 'fire', 'wardCast', 15, 20, 20, 0, 0, '⛨', 'Halves incoming damage for 8 seconds.'],
  phoenixBlessing: ['Phoenix Blessing', 'fire', 'wardCast', 17, 38, 34, 0, 0, '✚', 'Restores health now and over time, and nothing can hurt you for a moment.'],

  earthSplitter: ['Earth Splitter', 'earth', 'slamCast', 17, 6, 16, 10, 14, '⚡', 'A crack races 14 metres through the ground and staggers whoever is on it.'],
  thunderSmash: ['Thunder Smash', 'thunder', 'slamCast', 17, 8, 20, 12, 4, 'ϟ', 'A thunderous impact in front of you. Lightning jumps to two more enemies.'],
  mountainBreaker: ['Mountain Breaker', 'earth', 'slamCast', 20, 11, 24, 16, 8, '⛰', 'Leap forward and land with everything. Shatters guard.', 44],
  earthquake: ['Earthquake', 'earth', 'slamCast', 17, 15, 32, 16, 12, '≋', 'A shockwave spreads 12 metres and knocks enemies down. It can be jumped.'],
  vajraPralaya: ['Vajra Pralaya', 'thunder', 'ultimate', 70, 65, 75, 0, 16, '✹', 'Ultimate. The sky breaks: lightning rakes the field and the earth erupts under you.'],
  mountainShield: ['Mountain Shield', 'earth', 'wardCast', 15, 16, 18, 0, 0, '◈', 'Circling stone absorbs 120 damage for 8 seconds, but slows you a little.'],
  ironBody: ['Iron Body', 'earth', 'wardCast', 15, 18, 18, 0, 0, '⛊', 'For 7 seconds you take 40% less damage and cannot be interrupted.'],
  earthWall: ['Earth Wall', 'earth', 'slamCast', 17, 14, 16, 0, 0, '▦', 'Raises a solid wall in front of you. It stops bodies, arrows and powers until it breaks.'],
  thunderCounter: ['Thunder Counter', 'thunder', 'wardCast', 12, 14, 18, 0, 0, '↯', 'For 4 seconds, anyone who hits you is struck by lightning and stunned.'],
  immovableWarrior: ['Immovable Warrior', 'earth', 'wardCast', 17, 32, 30, 0, 0, '♜', 'For 10 seconds nothing can move you, and defence rises sharply.'],

  divineArrow: ['Divine Arrow', 'celestial', 'cast', 14, 4, 12, 6, 80, '➶', 'A very fast arrow of light that passes through two enemies.'],
  tripleArrow: ['Triple Arrow', 'wind', 'cast', 14, 6, 16, 8, 45, '⋔', 'Three arrows at once.'],
  poisonArrow: ['Poison Arrow', 'poison', 'cast', 14, 9, 16, 6, 50, '☠', 'A light hit, then heavy poison for 8 seconds.'],
  arrowRain: ['Arrow Rain', 'wind', 'cast', 16, 14, 30, 10, 34, '⇊', 'Two dozen arrows fall around your target over two seconds.'],
  brahmastra: ['Brahmastra', 'celestial', 'ultimate', 72, 70, 80, 0, 80, '✦', 'Ultimate. One arrow carrying the end of an age. Everything within 10 metres of it is consumed.'],
  windBarrier: ['Wind Barrier', 'wind', 'wardCast', 13, 13, 16, 0, 0, '≋', 'Pushes enemies back and turns every arrow and bolt aside for 6 seconds.'],
  shadowStep: ['Shadow Step', 'wind', 'dashCast', 4, 6, 10, 0, 0, '⇠', 'Slip 7 metres away from your enemy, untouchable as you go.', 15],
  celestialShield: ['Celestial Shield', 'celestial', 'wardCast', 15, 15, 14, 0, 0, '◉', 'Absorbs 80 damage for 7 seconds and turns a third of it into divine energy.'],
  windCloak: ['Wind Cloak', 'wind', 'wardCast', 13, 18, 16, 0, 0, '〰', 'For 8 seconds you move 40% faster and dodges cost half as much.'],
  divineRecovery: ['Divine Recovery', 'celestial', 'wardCast', 17, 34, 30, 0, 0, '✚', 'Restores 30% health and all stamina, and clears burns, poison and chills.'],

  piercingStrike: ['Piercing Strike', 'ice', 'dashCast', 11, 5, 14, 8, 6.5, '⟶', 'A thrust that reaches over 6 metres and goes through guard.'],
  lightningSpear: ['Lightning Spear', 'lightning', 'throw', 15, 8, 20, 8, 55, 'ϟ', 'Throw a charged spear. The shock leaps to three nearby enemies.'],
  spearCyclone: ['Spear Cyclone', 'ice', 'spinCast', 8, 10, 22, 14, 3.8, '✺', 'Four wide sweeps while you keep moving.'],
  frozenImpale: ['Frozen Impale', 'ice', 'dashCast', 11, 13, 26, 10, 4.5, '❄', 'Freezes the enemy you strike for up to two and a half seconds.'],
  rudraAstra: ['Rudra Astra', 'lightning', 'ultimate', 70, 65, 75, 0, 30, '⫛', 'Ultimate. Divine spears hunt your enemies from the sky, and the last one shakes the ground.'],
  spearGuard: ['Spear Guard', 'ice', 'wardCast', 8, 11, 12, 0, 0, '⛨', 'For 3.5 seconds the spinning shaft stops every melee attack from the front.'],
  iceBarrier: ['Ice Barrier', 'ice', 'wardCast', 15, 15, 18, 0, 0, '❅', 'Absorbs 75 damage for 7 seconds. It chills attackers, and shatters outwards when it ends.'],
  counterThrust: ['Counter Thrust', 'lightning', 'parry', 3, 10, 12, 0, 0, '⤧', 'For 2.5 seconds, the next melee attack is stopped and answered at once.'],
  lightningEscape: ['Lightning Escape', 'lightning', 'dashCast', 4, 7, 12, 0, 0, '↝', 'Two lightning-fast strides, untouchable, leaving a shocking trail.', 26],
  divineProtection: ['Divine Protection', 'celestial', 'wardCast', 15, 40, 36, 0, 0, '✦', 'Nothing can harm you for 3 seconds.'],
};
export const ABILITIES = Object.fromEntries((Object.keys(ABILITY_ORDER) as WeaponId[]).flatMap((weapon) => ABILITY_ORDER[weapon].map((id, i) => {
  const [name, element, clip, at, cooldown, energy, stamina, range, icon, text, length] = ROWS[id];
  return [id, { id, weapon, kind: i < 5 ? 'offense' : 'defense', slot: i % 5, name, text, element, cooldown, energy, stamina, clip, at, length: length ?? T[clip], range, ultimate: i === 4, icon } satisfies AbilityInfo];
}))) as Record<AbilityId, AbilityInfo>;
/** Level at which each of the ten slots opens. Training ignores this. */
export const UNLOCK_LEVEL = [1, 1, 2, 4, 6, 1, 1, 3, 5, 7] as const;
