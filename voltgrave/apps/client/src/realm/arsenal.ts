export const weapons = [
  {
    name: 'Sword',
    style: 'Balanced',
    element: 'Flame',
    color: '#ff8845',
    reach: 2.9,
    damage: 13,
    delay: 0.43,
  },
  {
    name: 'Gadha',
    style: 'Heavy',
    element: 'Thunder',
    color: '#ffc758',
    reach: 2.6,
    damage: 24,
    delay: 0.78,
  },
  {
    name: 'Bow',
    style: 'Ranged',
    element: 'Wind',
    color: '#64edb1',
    reach: 26,
    damage: 11,
    delay: 0.62,
  },
  {
    name: 'Spear',
    style: 'Long reach',
    element: 'Frost',
    color: '#69caff',
    reach: 4.2,
    damage: 16,
    delay: 0.56,
  },
];
export const trials = [
  { place: 'Veiled Summit', sky: 'vale', enemy: 'Stone Sentinel', model: 'dolmen', weapon: 1, hp: 145 },
  { place: 'Sky Citadel', sky: 'sky', enemy: 'Jade Hunter', model: 'quillon', weapon: 2, hp: 205 },
  { place: 'Solar Throne', sky: 'sun', enemy: 'Sun Sovereign', model: 'voltgrave', weapon: 3, hp: 285 },
];
export type Power = {
  name: string;
  cd: number;
  range: number;
  damage: number;
  dash: number;
  push: number;
  stun: number;
  burn: number;
  drain: number;
  heal: number;
  ward: number;
  armor: number;
  reflect: number;
  haste: number;
  evade: number;
};
function power(name: string, cd: number, values: Partial<Power>): Power {
  return {
    name,
    cd,
    range: 0,
    damage: 0,
    dash: 0,
    push: 0,
    stun: 0,
    burn: 0,
    drain: 0,
    heal: 0,
    ward: 0,
    armor: 0,
    reflect: 0,
    haste: 0,
    evade: 0,
    ...values,
  };
}
export const kits = [
  [
    power('Ember Cut', 3, { range: 3.3, damage: 20, burn: 3 }),
    power('Tiger Rush', 5, { range: 9, damage: 26, dash: 7 }),
    power('Solar Arc', 7, { range: 6, damage: 32, push: 3 }),
    power('Blood Oath', 10, { range: 3.6, damage: 35, drain: 18 }),
    power('Agni Wrath', 16, { range: 8, damage: 54, burn: 5 }),
    power('Mirror Blade', 6, { reflect: 2 }),
    power('Ash Step', 5, { dash: -4, evade: 1 }),
    power('Iron Lotus', 9, { armor: 5 }),
    power('Flame Veil', 12, { ward: 36, burn: 2, range: 4 }),
    power('Phoenix', 18, { heal: 40, evade: 1 }),
  ],
  [
    power('Stone Break', 4, { range: 3, damage: 36, stun: 0.7 }),
    power('Bull Charge', 6, { range: 8, dash: 6, damage: 34, push: 2 }),
    power('Earthquake', 8, { range: 7, damage: 30, stun: 2 }),
    power('Thunderclap', 11, { range: 10, damage: 45, push: 6 }),
    power('Vajra Fall', 18, { range: 5, damage: 84, stun: 1.5 }),
    power('Rock Skin', 6, { armor: 4 }),
    power('Repulse', 7, { range: 5, push: 7, stun: 1 }),
    power('Bronze Wall', 10, { ward: 48 }),
    power('Storm Shell', 13, { reflect: 3, armor: 4 }),
    power('Mountain', 20, { heal: 32, ward: 28 }),
  ],
  [
    power('Twin Shot', 3, { range: 28, damage: 23 }),
    power('Binding Vine', 6, { range: 24, damage: 14, stun: 2 }),
    power('Gale Arrow', 7, { range: 26, damage: 24, push: 6 }),
    power('Venom Dart', 10, { range: 30, damage: 20, burn: 7 }),
    power('Sky Rain', 16, { range: 32, damage: 56, stun: 1 }),
    power('Wind Leap', 5, { dash: -6, evade: 0.75 }),
    power('Swift Feet', 7, { haste: 5 }),
    power('Mist Cloak', 9, { evade: 2.5 }),
    power('Leaf Ward', 12, { ward: 30, haste: 4 }),
    power('Wild Bloom', 18, { heal: 44, range: 6, push: 5 }),
  ],
  [
    power('Ice Fang', 3, { range: 5, damage: 22, stun: 0.55 }),
    power('Piercing Run', 5, { range: 12, dash: 9, damage: 28 }),
    power('Glacial Hook', 7, { range: 14, damage: 30, push: -8 }),
    power('Polar Lance', 10, { range: 20, damage: 40, stun: 1.5 }),
    power('Winter Star', 17, { range: 10, damage: 62, push: 4, stun: 2 }),
    power('Brace', 5, { ward: 18, armor: 2 }),
    power('Cold Snap', 7, { range: 6, stun: 2.5 }),
    power('Snow Drift', 9, { dash: -5, haste: 4, evade: 1 }),
    power('Ice Mirror', 12, { reflect: 3, ward: 18 }),
    power('Frozen Keep', 18, { heal: 28, armor: 7, evade: 2 }),
  ],
];
export function describe(p: Power) {
  return [
    p.damage && p.damage + ' damage',
    p.range && p.range + ' m range',
    p.dash && (p.dash > 0 ? 'Rush ' : 'Retreat ') + Math.abs(p.dash) + ' m',
    p.push && (p.push > 0 ? 'Push ' : 'Pull ') + Math.abs(p.push) + ' m',
    p.stun && 'Stun ' + p.stun + 's',
    p.burn && '4 damage/s for ' + p.burn + 's',
    p.drain && 'Drain ' + p.drain + ' HP',
    p.heal && 'Heal ' + p.heal,
    p.ward && p.ward + ' shield',
    p.armor && 'Half damage ' + p.armor + 's',
    p.reflect && 'Reflect ' + p.reflect + 's',
    p.haste && 'Speed boost ' + p.haste + 's',
    p.evade && 'Invulnerable ' + p.evade + 's',
  ]
    .filter(Boolean)
    .join(' · ');
}
