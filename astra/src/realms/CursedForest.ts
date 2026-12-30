import { riverLevel } from '../world/TerrainGenerator';
import type { RealmDefinition } from './types';

const terrain: RealmDefinition['terrain'] = { seed: 73, plateau: 78, blend: 60, hills: 20, peaks: 130, peakStart: 210, ridge: 1.1, raise: 4, river: { points: [[-500, 90], [-300, 60], [-170, 110], [-60, 150], [90, 130], [240, 190], [500, 120]], width: 14, depth: 2.4 } };
/** Old trees, bad light and voices that are not the wind. */
export const cursedForest: RealmDefinition = {
  id: 'forest', name: 'The Cursed Forest', native: 'शापित वन', subtitle: 'Where paths change their minds', terrain,
  story: 'No one who sleeps under these trees wakes as the same person. The spirits here were travellers once, and they are tired of being alone.',
  platforms: [{ x: 0, z: 0, y: 4, radius: 26, steps: 2, rise: 0.3 }], hour: 21.2, timeRate: 0.2, weather: 'spores', storms: 0.05, stone: '#56604f', trim: '#4a5a44', leaf: '#1f3524', accent: '#a6ff4d',
  palette: { zenith: '#070d18', horizon: '#37605a', cloud: '#3a5450', cloudShade: '#0b1417', cloudCover: 0.5, stars: 0.9, sun: '#9fc4e8', sunPower: 4.2, ambientSky: '#4d7486', ambientGround: '#1b2a1c', ambient: 2.6, fog: '#2d4d49', fogDensity: 0.0066, groundFog: 0.7, exposure: 1.5, saturation: 0.92, contrast: 1.06 },
  ground: { grass: '#22381f', dry: '#3a3b23', soil: '#2a241b', rock: '#40473f', rockDark: '#1f2620', snowLine: 400, paved: 44, accent: '#a6ff4d', grassAmount: 1 },
  water: { level: riverLevel(terrain), color: '#2e5a3c', deep: '#07150f', kind: 'water' }, music: { root: 98, scale: [0, 1, 4, 6, 7], pace: 0.72 },
  spawn: { x: 0, y: 6, z: 18 }, spawnYaw: Math.PI,
  layout(b) {
    b.ring('glyphPillar', 9, 30, { jitter: 0.14 }).ring('brokenPillar', 11, 38, { jitter: 0.2 }).ring('deadTree', 14, 46, { jitter: 0.25, scale: 1.7 }).ring('lamp', 6, 23.5, { offset: 0.3 });
    b.put('shrine', 0, -52, { scale: 1.6, sink: 0.4 }).put('cave', -74, -66, { yaw: 0.85, scale: 1.5, sink: 0.4 }).put('cave', 92, 40, { yaw: -2, scale: 1.4, sink: 0.4 }).put('gateway', 0, 48, { scale: 1.2, sink: 0.4 }).put('statue', -38, 34, { yaw: 2.3, scale: 0.9, sink: 1.2 }).put('greatTemple', 40, -150, { yaw: -0.3, scale: 1.3, sink: 1.6 });
    b.scatter('glowcap', 260, 28, 200, { scale: [0.6, 2.4] }).scatter('crystal', 18, 50, 180, { scale: [0.6, 1.4] }).scatter('slab', 30, 28, 70, { tilt: 0.4, sink: 0.15 }).scatter('urn', 14, 27, 50);
    b.scatter('broadleaf', 520, 50, 330, { slope: 0.3, gap: 5, scale: [1.2, 2.8] }).scatter('deadTree', 210, 48, 300, { gap: 4, scale: [1, 2.4] }).scatter('bush', 380, 40, 240, { scale: [0.8, 1.8] }).scatter('rock', 190, 40, 320, { slope: 0.5, scale: [0.6, 2.2] }).scatter('boulder', 60, 80, 380, { slope: 0.6, sink: 0.5 }).scatter('spire', 16, 210, 440, { slope: 0.7, scale: [1.2, 3], sink: 1.5 });
  },
};
