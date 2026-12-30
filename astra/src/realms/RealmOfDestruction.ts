import { riverLevel } from '../world/TerrainGenerator';
import type { RealmDefinition } from './types';

const terrain: RealmDefinition['terrain'] = { seed: 101, plateau: 82, blend: 44, hills: 18, peaks: 240, peakStart: 160, ridge: 1.7, raise: 8, crater: { x: -40, z: -330, radius: 120, height: 170 }, river: { points: [[-60, -300], [-110, -190], [-126, -60], [-116, 60], [-40, 130], [80, 128], [150, 60], [180, -60], [320, -130], [500, -160]], width: 17, depth: 2.6 } };
/** The end of the road: burning temples around a lake of fire, under a sky that never stops breaking. */
export const realmOfDestruction: RealmDefinition = {
  id: 'destruction', name: 'The Realm of Destruction', native: 'प्रलय लोक', subtitle: 'Where the age comes to an end', terrain,
  story: 'This was a holy city. The fire asked for it one stone at a time, and someone kept saying yes. He is still here.',
  platforms: [{ x: 0, z: 0, y: 8, radius: 32, steps: 3, rise: 0.34 }], hour: 19, timeRate: 0.1, weather: 'embers', storms: 1, stone: '#4a3d39', trim: '#6b3a22', leaf: '#2a1a14', accent: '#ff5a1c',
  palette: { zenith: '#1d1a20', horizon: '#9a4a2a', cloud: '#8a5040', cloudShade: '#17141a', cloudCover: 0.82, stars: 0, sun: '#ffb588', sunPower: 4.6, ambientSky: '#8d8794', ambientGround: '#94421f', ambient: 2.3, fog: '#4b3632', fogDensity: 0.0036, groundFog: 0.4, exposure: 1.3, saturation: 0.98, contrast: 1.08 },
  ground: { grass: '#33251d', dry: '#3a2a20', soil: '#2a1e19', rock: '#3d3230', rockDark: '#1a1413', snowLine: 900, paved: 72, accent: '#ff5a1c', grassAmount: 0, lava: true },
  water: { level: riverLevel(terrain) + 0.6, color: '#ff6a1a', deep: '#5a0c02', kind: 'lava' }, music: { root: 87.3, scale: [0, 1, 4, 7, 8], pace: 1.15 },
  spawn: { x: 0, y: 10, z: 22 }, spawnYaw: Math.PI,
  layout(b) {
    b.ring('spire', 12, 72, { jitter: 0.2, scale: 1.1, sink: 1.5 }).ring('brokenPillar', 18, 44, { jitter: 0.12, scale: 1.1 }).ring('pillar', 12, 54, { skip: (i) => i % 3 === 1 }).ring('brazier', 10, 29, { scale: 1.2 }).ring('glyphPillar', 8, 37, { offset: 0.5 });
    b.put('greatTemple', 0, -104, { scale: 1.8, sink: 1.2 }).put('gateway', 0, 66, { scale: 1.6, sink: 0.4 }); for (const s of [-1, 1]) { b.put('shrine', s * 62, -44, { yaw: -s * 0.9, scale: 1.4, sink: 0.7, tilt: s * 0.08 }).put('shrine', s * 64, 36, { yaw: -s * 2, scale: 1.3, sink: 0.7, tilt: -s * 0.06 }).put('statue', s * 18, -66, { yaw: -s * 0.3, scale: 1.4 }); }
    b.scatter('slab', 50, 36, 80, { tilt: 0.5, sink: 0.1 }).scatter('urn', 12, 34, 60).scatter('rock', 300, 60, 380, { slope: 0.5, scale: [0.6, 2.6] }).scatter('boulder', 130, 90, 430, { slope: 0.65, scale: [0.7, 2.6], sink: 0.5 }).scatter('spire', 80, 105, 460, { slope: 0.8, scale: [1, 4.4], sink: 1.6 }).scatter('deadTree', 120, 74, 300, { gap: 6, scale: [0.9, 1.8] });
  },
};
