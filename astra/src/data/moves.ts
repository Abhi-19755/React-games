import type { MoveKey, MoveSpec, WeaponId } from './types';

type Raw = Omit<MoveSpec, 'key' | 'clip' | 'cooldown' | 'cancel' | 'kind' | 'lift' | 'radius'> & Partial<Pick<MoveSpec, 'cooldown' | 'cancel' | 'lift' | 'radius'>>;
const KIND: Record<MoveKey, MoveSpec['kind']> = { l1: 'light', l2: 'light', l3: 'light', l4: 'light', h1: 'heavy', h2: 'heavy', air: 'air', dash: 'dash', exec: 'execution', riposte: 'riposte' };

function set(weapon: WeaponId, radius: number, moves: Partial<Record<MoveKey, Raw>>): Partial<Record<MoveKey, MoveSpec>> {
  return Object.fromEntries(Object.entries(moves).map(([key, m]) => [key, {
    lift: 0, cooldown: 0, radius, cancel: m.startup + m.active + Math.round(m.recovery * 0.3), ...m,
    key: key as MoveKey, kind: KIND[key as MoveKey], clip: `${weapon}_${key}`,
  } satisfies MoveSpec]));
}

/**
 * Every basic attack in the game. Change timing here, then run `npm run forge:astra`, so the clips and the
 * weapon paths used for hit detection are rebuilt from the same numbers.
 */
export const MOVES: Record<WeaponId, Partial<Record<MoveKey, MoveSpec>>> = {
  // Khadga: quick, flowing cuts that turn the hips through each blow, after Kalaripayattu and Gatka.
  sword: set('sword', 0.12, {
    l1: { name: 'Vama Cut', startup: 9, active: 6, recovery: 16, damage: 11, range: 2.4, stamina: 7, guard: 9, knockback: 1.6, step: { from: 4, to: 13, speed: 3.6 }, next: { light: 'l2', heavy: 'h2' }, vfx: 'slash', sfx: 'swing' },
    l2: { name: 'Dakshina Return', startup: 8, active: 6, recovery: 16, damage: 11, range: 2.35, stamina: 7, guard: 9, knockback: 1.6, step: { from: 3, to: 12, speed: 3.4 }, next: { light: 'l3', heavy: 'h2' }, vfx: 'slash', sfx: 'swing' },
    l3: { name: 'Rising Lotus', startup: 9, active: 7, recovery: 18, damage: 14, range: 2.6, stamina: 8, guard: 12, knockback: 2, step: { from: 3, to: 14, speed: 4 }, next: { light: 'l4', heavy: 'h2' }, vfx: 'slash', sfx: 'swing' },
    l4: { name: 'Chakra Turn', startup: 14, active: 10, recovery: 24, damage: 20, range: 2.8, stamina: 11, guard: 20, knockback: 5.5, step: { from: 6, to: 20, speed: 4.4 }, vfx: 'spin', sfx: 'heavySwing' },
    h1: { name: 'Falling Sun', startup: 20, active: 7, recovery: 24, damage: 28, range: 2.8, stamina: 18, guard: 30, knockback: 4, step: { from: 10, to: 24, speed: 4 }, charge: { at: 13, max: 45, bonus: 1.1 }, next: { light: 'l1' }, vfx: 'slash', sfx: 'heavySwing' },
    h2: { name: 'Garuda Ascent', startup: 15, active: 7, recovery: 26, damage: 24, range: 2.6, stamina: 16, guard: 26, knockback: 2, lift: 8, step: { from: 6, to: 18, speed: 4 }, vfx: 'slash', sfx: 'heavySwing' },
    air: { name: 'Diving Hawk', startup: 9, active: 9, recovery: 16, damage: 16, range: 2, stamina: 9, guard: 14, knockback: 3, vfx: 'slash', sfx: 'swing' },
    dash: { name: 'Leopard Rush', startup: 11, active: 8, recovery: 22, damage: 18, range: 4, stamina: 12, guard: 18, knockback: 4, step: { from: 0, to: 16, speed: 8.5 }, vfx: 'slash', sfx: 'heavySwing' },
    exec: { name: 'Severance', startup: 30, active: 8, recovery: 34, damage: 110, range: 2.3, stamina: 0, guard: 0, knockback: 6, step: { from: 2, to: 16, speed: 2.4 }, vfx: 'slash', sfx: 'heavySwing' },
    riposte: { name: 'Mirror Cut', startup: 7, active: 6, recovery: 18, damage: 26, range: 2.75, stamina: 0, guard: 30, knockback: 4, step: { from: 0, to: 9, speed: 6 }, vfx: 'slash', sfx: 'heavySwing' },
  }),
  // Gadha: slow circular weight from Malla Yuddha training. Few blows, all of them matter.
  gadha: set('gadha', 0.26, {
    l1: { name: 'Bear Swing', startup: 16, active: 8, recovery: 22, damage: 19, range: 2.55, stamina: 11, guard: 20, knockback: 3.6, step: { from: 7, to: 20, speed: 3 }, next: { light: 'l2', heavy: 'h2' }, armor: [10, 22], vfx: 'smash', sfx: 'heavySwing' },
    l2: { name: 'Return Swing', startup: 15, active: 8, recovery: 22, damage: 19, range: 2.5, stamina: 11, guard: 20, knockback: 3.6, step: { from: 6, to: 19, speed: 3 }, next: { light: 'l3', heavy: 'h2' }, armor: [9, 21], vfx: 'smash', sfx: 'heavySwing' },
    l3: { name: 'Temple Bell', startup: 20, active: 7, recovery: 30, damage: 29, range: 2.65, stamina: 15, guard: 34, knockback: 5.5, step: { from: 8, to: 22, speed: 3.2 }, armor: [10, 26], slam: { radius: 2.4, damage: 8 }, vfx: 'smash', sfx: 'heavySwing' },
    h1: { name: 'Mountain Fall', startup: 28, active: 7, recovery: 32, damage: 42, range: 2.9, stamina: 24, guard: 50, knockback: 6, step: { from: 14, to: 31, speed: 3.4 }, charge: { at: 19, max: 55, bonus: 1.3 }, armor: [8, 34], slam: { radius: 3, damage: 14 }, vfx: 'smash', sfx: 'heavySwing' },
    h2: { name: 'Uprooting', startup: 21, active: 8, recovery: 32, damage: 34, range: 2.6, stamina: 20, guard: 40, knockback: 3, lift: 9.5, step: { from: 8, to: 24, speed: 3 }, armor: [8, 28], vfx: 'smash', sfx: 'heavySwing' },
    air: { name: 'Meteor Drop', startup: 13, active: 12, recovery: 24, damage: 28, range: 2.1, stamina: 14, guard: 28, knockback: 4, slam: { radius: 2.8, damage: 10 }, vfx: 'smash', sfx: 'heavySwing' },
    dash: { name: 'Bull Charge', startup: 16, active: 9, recovery: 28, damage: 27, range: 4.4, stamina: 16, guard: 30, knockback: 8, step: { from: 0, to: 22, speed: 7.4 }, armor: [2, 24], vfx: 'smash', sfx: 'heavySwing' },
    exec: { name: 'Earth Seal', startup: 34, active: 7, recovery: 38, damage: 130, range: 2.4, stamina: 0, guard: 0, knockback: 7, step: { from: 2, to: 16, speed: 2.2 }, vfx: 'smash', sfx: 'heavySwing' },
    riposte: { name: 'Rebound', startup: 11, active: 7, recovery: 22, damage: 34, range: 2.8, stamina: 0, guard: 44, knockback: 7, step: { from: 0, to: 12, speed: 5 }, vfx: 'smash', sfx: 'heavySwing' },
  }),
  // Dhanush: keeps its distance. The third light attack is a bow sweep for anyone who gets too close.
  bow: set('bow', 0.16, {
    l1: { name: 'Quick Draw', startup: 13, active: 2, recovery: 15, damage: 10, range: 38, stamina: 6, guard: 6, knockback: 1.2, arrows: { at: 13, count: 1, spread: 0, speed: 48 }, next: { light: 'l2', heavy: 'h2' }, vfx: 'shot', sfx: 'draw' },
    l2: { name: 'Second Arrow', startup: 11, active: 2, recovery: 15, damage: 10, range: 38, stamina: 6, guard: 6, knockback: 1.2, arrows: { at: 11, count: 1, spread: 0, speed: 48 }, next: { light: 'l3', heavy: 'h2' }, vfx: 'shot', sfx: 'draw' },
    l3: { name: 'Crescent Sweep', startup: 11, active: 8, recovery: 20, damage: 15, range: 1.7, stamina: 9, guard: 16, knockback: 6.5, next: { light: 'l1', heavy: 'h1' }, vfx: 'slash', sfx: 'swing' },
    h1: { name: 'Full Draw', startup: 26, active: 2, recovery: 20, damage: 26, range: 60, stamina: 15, guard: 24, knockback: 4, charge: { at: 20, max: 50, bonus: 1.5 }, arrows: { at: 26, count: 1, spread: 0, speed: 68 }, vfx: 'shot', sfx: 'draw' },
    h2: { name: 'Low Reed', startup: 12, active: 7, recovery: 24, damage: 16, range: 1.7, stamina: 13, guard: 18, knockback: 2, lift: 7.5, vfx: 'slash', sfx: 'swing' },
    air: { name: 'Falling Star Shot', startup: 11, active: 2, recovery: 18, damage: 15, range: 30, stamina: 9, guard: 10, knockback: 2, arrows: { at: 11, count: 2, spread: 5, speed: 48 }, vfx: 'shot', sfx: 'draw' },
    dash: { name: 'Running Shot', startup: 12, active: 2, recovery: 18, damage: 15, range: 30, stamina: 10, guard: 12, knockback: 2, step: { from: 0, to: 14, speed: 7 }, arrows: { at: 12, count: 1, spread: 0, speed: 52 }, vfx: 'shot', sfx: 'draw' },
    exec: { name: 'Last Breath', startup: 34, active: 2, recovery: 34, damage: 105, range: 4, stamina: 0, guard: 0, knockback: 7, arrows: { at: 34, count: 1, spread: 0, speed: 60 }, vfx: 'shot', sfx: 'draw' },
    riposte: { name: 'Snap Shot', startup: 8, active: 2, recovery: 18, damage: 24, range: 12, stamina: 0, guard: 28, knockback: 5, arrows: { at: 8, count: 1, spread: 0, speed: 60 }, vfx: 'shot', sfx: 'draw' },
  }),
  // Shula: Silambam staff work. Holds enemies at the point, then sweeps them away.
  spear: set('spear', 0.11, {
    l1: { name: 'Needle', startup: 10, active: 5, recovery: 16, damage: 11, range: 2.7, stamina: 7, guard: 9, knockback: 2.2, step: { from: 4, to: 12, speed: 3 }, next: { light: 'l2', heavy: 'h2' }, vfx: 'thrust', sfx: 'thrust' },
    l2: { name: 'Second Needle', startup: 9, active: 5, recovery: 16, damage: 12, range: 2.7, stamina: 7, guard: 9, knockback: 2.2, step: { from: 3, to: 11, speed: 3 }, next: { light: 'l3', heavy: 'h2' }, vfx: 'thrust', sfx: 'thrust' },
    l3: { name: 'River Sweep', startup: 12, active: 8, recovery: 19, damage: 14, range: 2.6, stamina: 9, guard: 14, knockback: 3, step: { from: 4, to: 14, speed: 2.4 }, next: { light: 'l4', heavy: 'h2' }, vfx: 'slash', sfx: 'swing' },
    l4: { name: 'Trident Lunge', startup: 15, active: 7, recovery: 26, damage: 22, range: 3.9, stamina: 12, guard: 22, knockback: 7, step: { from: 6, to: 20, speed: 6.4 }, vfx: 'thrust', sfx: 'thrust' },
    h1: { name: 'Heaven Pillar', startup: 22, active: 8, recovery: 26, damage: 29, range: 2.95, stamina: 18, guard: 32, knockback: 4, step: { from: 10, to: 26, speed: 3 }, charge: { at: 15, max: 45, bonus: 1.1 }, vfx: 'slash', sfx: 'heavySwing' },
    h2: { name: 'Cobra Lift', startup: 15, active: 7, recovery: 26, damage: 24, range: 2.65, stamina: 16, guard: 26, knockback: 2, lift: 8.5, step: { from: 6, to: 18, speed: 3 }, vfx: 'slash', sfx: 'heavySwing' },
    air: { name: 'Plunging Shula', startup: 10, active: 11, recovery: 18, damage: 18, range: 1.9, stamina: 10, guard: 16, knockback: 3, vfx: 'thrust', sfx: 'thrust' },
    dash: { name: 'Charging Lance', startup: 12, active: 9, recovery: 24, damage: 20, range: 4.8, stamina: 13, guard: 20, knockback: 6, step: { from: 0, to: 18, speed: 8.6 }, vfx: 'thrust', sfx: 'thrust' },
    exec: { name: 'Pierce the Veil', startup: 30, active: 8, recovery: 36, damage: 112, range: 2.6, stamina: 0, guard: 0, knockback: 6, step: { from: 2, to: 14, speed: 1.6 }, vfx: 'thrust', sfx: 'heavySwing' },
    riposte: { name: 'Answering Point', startup: 7, active: 6, recovery: 18, damage: 26, range: 3.2, stamina: 0, guard: 30, knockback: 6, step: { from: 0, to: 10, speed: 5 }, vfx: 'thrust', sfx: 'thrust' },
  }),
};

export const moveOf = (weapon: WeaponId, key: MoveKey): MoveSpec => {
  const m = MOVES[weapon][key];
  if (!m) throw new Error(`${weapon} has no move "${key}"`);
  return m;
};
export const moveLength = (m: MoveSpec) => m.startup + m.active + m.recovery;

/** Where the striking part of each weapon starts and ends, in metres along the shaft from the leading grip. */
export const WEAPON_SPAN: Record<WeaponId, { from: number; to: number }> = {
  sword: { from: 0.18, to: 1.08 }, gadha: { from: 0.62, to: 1.06 }, bow: { from: -0.8, to: 0.8 }, spear: { from: 0.35, to: 1.62 },
};

/** Lengths, in ticks, of the animations that are not attacks. */
export const ACTION_TICKS = {
  dodge: 26, roll: 36, parry: 20, guardHit: 14, hitLight: 20, hitHeavy: 32, stagger: 78, down: 34, rise: 34, land: 14, death: 90,
  cast: 32, throw: 34, slamCast: 40, spinCast: 44, wardCast: 30, dashCast: 26, ultimate: 110, victory: 150, taunt: 100,
} as const;
