// Every number that decides how the game feels, in one place.
export const TICK = 1 / 15;
export const SURVIVORS = [
  { id: 'engineer', name: 'Engineer', blurb: 'Carries the toolbox. Repairs beacons at full speed.', color: '#e07a1f', kit: ['toolbox', 'fuse', 'food'] },
  { id: 'navigator', name: 'Navigator', blurb: 'Carries the only map and compass. They work now and then.', color: '#2f8fc4', kit: ['map', 'compass', 'flare'] },
  { id: 'medic', name: 'Medic', blurb: 'Carries medkits and hot tea. Revives twice as fast.', color: '#d8d3c4', kit: ['medkit', 'medkit', 'thermos'] },
  { id: 'hunter', name: 'Hunter', blurb: 'Carries the ice axe and flares. Can drive monsters off.', color: '#7c9a3b', kit: ['axe', 'flare', 'flare'] },
];
export const MONSTERS = [
  { id: 'yeti', name: 'Yeti', blurb: 'Slow and very hard to stop. Leaps and slams the ground.', hp: 320, speed: 6.9, damage: 34, reach: 3.3, every: 1.5, ability: 'Slam', cooldown: 14 },
  { id: 'wraith', name: 'Frost Wraith', blurb: 'Fragile. Fades from sight and moves faster while hidden.', hp: 160, speed: 7.7, damage: 21, reach: 2.7, every: 1.0, ability: 'Vanish', cooldown: 20 },
  { id: 'stalker', name: 'Ice Stalker', blurb: 'The fastest, on four legs. Smells survivors 400 m away.', hp: 200, speed: 8.7, damage: 19, reach: 2.7, every: 0.9, ability: 'Smell', cooldown: 24 },
  { id: 'wendigo', name: 'Wendigo', blurb: 'Its howl slows every survivor who hears it.', hp: 240, speed: 7.3, damage: 26, reach: 3.0, every: 1.2, ability: 'Howl', cooldown: 18 },
];
export const ITEMS = {
  toolbox: { name: 'Toolbox', use: 'Doubles your repair progress at beacons' }, fuse: { name: 'Fuse', use: 'Use at a beacon to repair a quarter of it at once' },
  map: { name: 'Map', use: 'Press M. Works only while the signal holds' }, compass: { name: 'Compass', use: 'Points north while the signal holds' },
  medkit: { name: 'Medkit', use: 'Heals 60' }, thermos: { name: 'Hot tea', use: 'Warms you by 50' }, food: { name: 'Rations', use: 'Fills you by 55' },
  flare: { name: 'Flare', use: 'Burns and stuns a monster ahead of you' }, axe: { name: 'Ice axe', use: 'Hits monsters, breaks ice, climbs steep rock' },
};
export const LOOT = ['food', 'food', 'thermos', 'thermos', 'medkit', 'flare', 'flare', 'fuse', 'fuse', 'axe', 'compass'];
export const SLOTS = 6, NEED = 3; // beacons to repair before the helicopter comes
export const WALK = 3.6, RUN = 8.2, TIRED = 4.6, CROUCH = 0.5;
export const MATCH_SECONDS = 45 * 60, GRACE = 75, HELI = 60, BLEED = 75;
export const COLD = { clear: 0.09, snow: 0.16, storm: 0.34 };
