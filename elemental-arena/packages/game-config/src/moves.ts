import type { MoveKey, MoveSpec, WarriorId } from './types';

type Raw = Partial<Omit<MoveSpec, 'key'>> & Pick<MoveSpec, 'name' | 'blow' | 'limb' | 'startup' | 'active' | 'recovery' | 'damage'>;

/** What a kind of move costs and does unless a warrior says otherwise. */
const BASE: Record<MoveKey, Partial<MoveSpec>> = {
  l1: { stamina: 4, blockDamage: 6, poise: 10, knockback: 1.3, hitStun: 17, step: { from: 2, to: 10, speed: 4.6 }, next: { light: 'l2', heavy: 'up' } },
  l2: { stamina: 4, blockDamage: 6, poise: 10, knockback: 1.4, hitStun: 18, step: { from: 2, to: 11, speed: 4.8 }, next: { light: 'l3', heavy: 'up' } },
  l3: { stamina: 6, blockDamage: 10, poise: 16, knockback: 2.4, hitStun: 21, step: { from: 3, to: 13, speed: 5 }, next: { light: 'l4', heavy: 'up' } },
  l4: { stamina: 9, blockDamage: 18, poise: 34, knockback: 8, hitStun: 30, step: { from: 4, to: 19, speed: 5 }, knockdown: true },
  h1: { stamina: 15, blockDamage: 28, poise: 48, knockback: 7, hitStun: 32, step: { from: 8, to: 22, speed: 5 }, next: { light: 'l1' }, charge: { at: 12, max: 45, bonus: 0.9 } },
  up: { stamina: 13, blockDamage: 18, poise: 30, knockback: 1.6, lift: 7.6, hitStun: 40, step: { from: 4, to: 15, speed: 4.4 } },
  sw: { stamina: 11, blockDamage: 12, poise: 26, knockback: 2.2, hitStun: 26, step: { from: 3, to: 12, speed: 3.4 }, knockdown: true, low: true },
  spin: { stamina: 15, blockDamage: 24, poise: 40, knockback: 9, hitStun: 32, step: { from: 0, to: 20, speed: 7 }, knockdown: true },
  dash: { stamina: 10, blockDamage: 16, poise: 24, knockback: 6, hitStun: 26, step: { from: 0, to: 17, speed: 9 } },
  air: { stamina: 7, blockDamage: 12, poise: 18, knockback: 3.4, hitStun: 24 },
  slam: { stamina: 14, blockDamage: 24, poise: 40, knockback: 4, hitStun: 32, knockdown: true, shock: { radius: 2.3, damage: 7 } },
  rip: { stamina: 0, blockDamage: 26, poise: 45, knockback: 7, hitStun: 34, step: { from: 0, to: 10, speed: 6.4 } },
};
const set = (radius: number, elemental: number, moves: Record<MoveKey, Raw>): Record<MoveKey, MoveSpec> => Object.fromEntries((Object.entries(moves) as [MoveKey, Raw][]).map(([key, m]) => {
  const hit = m.startup + m.active;
  return [key, { lift: 0, radius: radius + (m.limb === 'RE' || m.limb === 'RK' ? 0.1 : 0), elemental, cancel: hit + 2, chain: hit + Math.round(m.recovery * 0.32), ...BASE[key], ...m, key }];
})) as Record<MoveKey, MoveSpec>;

/**
 * Every martial arts blow. The forge reads the same table, so the animation always lasts exactly as long as the move:
 * after changing startup, active or recovery, run `pnpm forge clips`.
 */
export const MOVES: Record<WarriorId, Record<MoveKey, MoveSpec>> = {
  // Agni: Long Fist rhythm. Fast hands, spinning kicks, always stepping in.
  agni: set(0.2, 0.3, {
    l1: { name: 'Spark Jab', blow: 'palmLead', limb: 'LH', startup: 6, active: 4, recovery: 12, damage: 6 },
    l2: { name: 'Ember Cross', blow: 'crossRear', limb: 'RH', startup: 6, active: 4, recovery: 13, damage: 7 },
    l3: { name: 'Kindling Fist', blow: 'capBowPunch', limb: 'RH', startup: 9, active: 5, recovery: 16, damage: 9 },
    l4: { name: 'Whirlwind Kick', blow: 'capWhirlKick', limb: 'RF', startup: 15, active: 8, recovery: 24, damage: 15 },
    h1: { name: 'Furnace Breaker', blow: 'capMountainPush', limb: 'RH', startup: 18, active: 6, recovery: 23, damage: 20, guardBreak: false },
    up: { name: 'Rising Flame', blow: 'uppercut', limb: 'RH', startup: 11, active: 6, recovery: 24, damage: 14 },
    sw: { name: 'Ash Sweep', blow: 'sweep', limb: 'RF', startup: 13, active: 7, recovery: 22, damage: 11 },
    spin: { name: 'Sun Wheel', blow: 'hookSpin', limb: 'RF', startup: 16, active: 7, recovery: 25, damage: 18 },
    dash: { name: 'Comet Kick', blow: 'capFlyingKick', limb: 'LF', startup: 12, active: 8, recovery: 22, damage: 14 },
    air: { name: 'Falling Cinder', blow: 'airKick', limb: 'RF', startup: 8, active: 16, recovery: 14, damage: 10 },
    slam: { name: 'Meteor Fist', blow: 'airHammer', limb: 'RH', startup: 11, active: 16, recovery: 24, damage: 17 },
    rip: { name: 'Backdraft', blow: 'palmStep', limb: 'LH', startup: 7, active: 5, recovery: 18, damage: 19 },
  }),
  // Varuna: soft hands that lead a blow past, then return it.
  varuna: set(0.22, 0.3, {
    l1: { name: 'Ripple Palm', blow: 'flowPalmL', limb: 'LH', startup: 7, active: 5, recovery: 12, damage: 7 },
    l2: { name: 'Returning Palm', blow: 'flowPalmR', limb: 'RH', startup: 7, active: 5, recovery: 13, damage: 7 },
    l3: { name: 'River Turn', blow: 'backfistTurn', limb: 'RH', startup: 10, active: 6, recovery: 17, damage: 10 },
    l4: { name: 'Breaking Wave', blow: 'doublePalm', limb: 'RH', startup: 14, active: 6, recovery: 23, damage: 15, knockback: 10 },
    h1: { name: 'Undertow', blow: 'doublePalm', limb: 'RH', startup: 19, active: 6, recovery: 24, damage: 20, knockback: 9 },
    up: { name: 'Fountain Kick', blow: 'crescentUp', limb: 'RF', startup: 12, active: 7, recovery: 24, damage: 14 },
    sw: { name: 'Low Tide', blow: 'sweep', limb: 'RF', startup: 13, active: 7, recovery: 21, damage: 11 },
    spin: { name: 'Whirlpool Kick', blow: 'hookSpin', limb: 'RF', startup: 16, active: 7, recovery: 25, damage: 17 },
    dash: { name: 'Current Rush', blow: 'spearStep', limb: 'RH', startup: 11, active: 7, recovery: 21, damage: 14 },
    air: { name: 'Rainfall', blow: 'airKick', limb: 'RF', startup: 9, active: 16, recovery: 14, damage: 11 },
    slam: { name: 'Cloudburst', blow: 'airHammer', limb: 'RH', startup: 12, active: 16, recovery: 24, damage: 17 },
    rip: { name: 'What Was Given', blow: 'flowThrow', limb: 'RH', startup: 7, active: 6, recovery: 18, damage: 22, knockback: 9 },
  }),
  // Prithvi: few blows, all of them matter. Light hits do not stop them.
  prithvi: set(0.27, 0.2, {
    l1: { name: 'Quarry Fist', blow: 'heavyCross', limb: 'RH', startup: 10, active: 5, recovery: 17, damage: 8, stamina: 6, blockDamage: 11, poise: 20 },
    l2: { name: 'Granite Elbow', blow: 'elbow', limb: 'RE', startup: 10, active: 5, recovery: 17, damage: 10, stamina: 6, blockDamage: 11, poise: 20 },
    l3: { name: 'Pillar Knee', blow: 'knee', limb: 'RK', startup: 13, active: 7, recovery: 21, damage: 14, stamina: 9, blockDamage: 18, poise: 30 },
    l4: { name: 'Landslide', blow: 'hammerDown', limb: 'RH', startup: 18, active: 6, recovery: 28, damage: 20, stamina: 12, armor: [8, 24], shock: { radius: 2, damage: 5 } },
    h1: { name: 'Mountain Fist', blow: 'heavyStraight', limb: 'RH', startup: 24, active: 6, recovery: 29, damage: 24, stamina: 20, blockDamage: 42, armor: [6, 30], charge: { at: 16, max: 55, bonus: 1 } },
    up: { name: 'Bedrock Rise', blow: 'uppercut', limb: 'RH', startup: 15, active: 6, recovery: 27, damage: 18, armor: [6, 20] },
    sw: { name: 'Fault Line', blow: 'stomp', limb: 'RF', startup: 16, active: 5, recovery: 25, damage: 14, shock: { radius: 2.2, damage: 6 } },
    spin: { name: 'Millstone', blow: 'backfistTurn', limb: 'RH', startup: 18, active: 7, recovery: 28, damage: 22, armor: [4, 25] },
    dash: { name: 'Bull Shoulder', blow: 'shoulder', limb: 'RE', startup: 14, active: 9, recovery: 26, damage: 18, knockback: 9, armor: [2, 23], knockdown: true },
    air: { name: 'Falling Slab', blow: 'airKnee', limb: 'RK', startup: 11, active: 16, recovery: 18, damage: 14 },
    slam: { name: 'Avalanche', blow: 'airHammer', limb: 'RH', startup: 14, active: 18, recovery: 29, damage: 22, shock: { radius: 3, damage: 11 } },
    rip: { name: 'Unmoved', blow: 'heavyStraight', limb: 'RH', startup: 10, active: 6, recovery: 22, damage: 25, knockback: 9 },
  }),
  // Vayu: the feet do the talking, and rarely touch the ground.
  vayu: set(0.2, 0.3, {
    l1: { name: 'Breeze Kick', blow: 'frontSnap', limb: 'LF', startup: 7, active: 4, recovery: 12, damage: 7 },
    l2: { name: 'Side Wind', blow: 'roundLow', limb: 'RF', startup: 8, active: 5, recovery: 13, damage: 8 },
    l3: { name: 'Crosswind', blow: 'roundHigh', limb: 'RF', startup: 10, active: 6, recovery: 16, damage: 10 },
    l4: { name: 'Leaf in the Gale', blow: 'capWhirlKick', limb: 'RF', startup: 14, active: 8, recovery: 23, damage: 16 },
    h1: { name: 'Gale Axe', blow: 'axeKick', limb: 'RF', startup: 19, active: 7, recovery: 23, damage: 21 },
    up: { name: 'Updraft', blow: 'crescentUp', limb: 'RF', startup: 10, active: 7, recovery: 22, damage: 14, lift: 8.4 },
    sw: { name: 'Grass Cutter', blow: 'sweep', limb: 'RF', startup: 11, active: 7, recovery: 20, damage: 11 },
    spin: { name: 'Kite Turn', blow: 'hookSpin', limb: 'RF', startup: 14, active: 7, recovery: 23, damage: 18 },
    dash: { name: 'Swallow Dive', blow: 'capFlyingKick', limb: 'LF', startup: 11, active: 8, recovery: 20, damage: 15, step: { from: 0, to: 17, speed: 10.4 } },
    air: { name: 'Heron Kick', blow: 'airKick', limb: 'RF', startup: 6, active: 16, recovery: 11, damage: 11 },
    slam: { name: 'Stooping Hawk', blow: 'airStomp', limb: 'RF', startup: 9, active: 18, recovery: 20, damage: 17 },
    rip: { name: 'Empty Sleeve', blow: 'roundHigh', limb: 'RF', startup: 8, active: 6, recovery: 17, damage: 20 },
  }),
  // Vidyut: straight lines, no wind-up, already gone.
  vidyut: set(0.18, 0.35, {
    l1: { name: 'Arc', blow: 'spearHandL', limb: 'LH', startup: 5, active: 4, recovery: 11, damage: 6 },
    l2: { name: 'Return Arc', blow: 'spearHandR', limb: 'RH', startup: 5, active: 4, recovery: 12, damage: 7 },
    l3: { name: 'Cut the Dark', blow: 'knifeHand', limb: 'RH', startup: 8, active: 5, recovery: 15, damage: 9 },
    l4: { name: 'Thunder Knee', blow: 'knee', limb: 'RK', startup: 12, active: 7, recovery: 22, damage: 15 },
    h1: { name: 'Piercing Bolt', blow: 'spearStep', limb: 'RH', startup: 17, active: 6, recovery: 23, damage: 20 },
    up: { name: 'Ground to Cloud', blow: 'risingElbow', limb: 'RE', startup: 10, active: 6, recovery: 23, damage: 14 },
    sw: { name: 'Short Circuit', blow: 'roundLow', limb: 'RF', startup: 11, active: 6, recovery: 20, damage: 11 },
    spin: { name: 'Coil', blow: 'spinElbow', limb: 'RE', startup: 13, active: 6, recovery: 23, damage: 18 },
    dash: { name: 'Leader Stroke', blow: 'spearStep', limb: 'RH', startup: 9, active: 7, recovery: 20, damage: 14, step: { from: 0, to: 15, speed: 11 } },
    air: { name: 'Static Fall', blow: 'airKnee', limb: 'RK', startup: 7, active: 16, recovery: 13, damage: 11 },
    slam: { name: 'Lightning Rod', blow: 'airHammer', limb: 'RH', startup: 10, active: 16, recovery: 22, damage: 16 },
    rip: { name: 'Short Path', blow: 'spinElbow', limb: 'RE', startup: 7, active: 6, recovery: 17, damage: 21 },
  }),
};
export const moveLength = (m: MoveSpec) => m.startup + m.active + m.recovery;
/** Lengths, in ticks, of the shared body animations. */
export const ACTION = { hitLight: 20, hitHeavy: 32, stagger: 56, parried: 46, guardBreak: 58, launched: 30, down: 34, rise: 30, land: 14, death: 80, dodge: 26, parry: 18, guardHit: 14, victory: 150, intro: 120 } as const;
