import { riverLevel } from '../world/TerrainGenerator';
import type { RealmDefinition } from './types';

const terrain: RealmDefinition['terrain'] = { seed: 11, plateau: 86, blend: 60, hills: 15, peaks: 235, peakStart: 150, ridge: 1.35, raise: 7, river: { points: [[-500, -150], [-260, -120], [-150, -30], [-128, 60], [-150, 190], [-60, 330], [40, 500]], width: 15, depth: 3 } };
/** Dark mountains, broken stone and a turquoise light that comes up through the cracks. */
export const forgottenTemple: RealmDefinition = {
  id: 'temple', name: 'The Forgotten Temple', native: 'विस्मृत मन्दिर', subtitle: 'Where the first vow was broken', terrain,
  story: 'The mountain kept its temple a secret for a thousand years. Now something under the stone is awake, and it is calling the old guardians to their posts.',
  platforms: [{ x: 0, z: 0, y: 7, radius: 30, steps: 3, rise: 0.32 }], hour: 17.6, timeRate: 0.25, weather: 'mist', storms: 0.12, stone: '#6d7270', trim: '#59645f', leaf: '#2c4034', accent: '#2ff5de',
  palette: { zenith: '#1c2a36', horizon: '#8a9ca0', cloud: '#a9b7b8', cloudShade: '#2b373f', cloudCover: 0.68, stars: 0.3, sun: '#dfe9e2', sunPower: 3.6, ambientSky: '#7d98a4', ambientGround: '#2c3532', ambient: 1.5, fog: '#62767c', fogDensity: 0.0042, groundFog: 0.6, exposure: 1.08, saturation: 0.86, contrast: 1.1 },
  ground: { grass: '#36452f', dry: '#4c4a35', soil: '#3b352c', rock: '#565c5c', rockDark: '#2a2f31', snowLine: 175, paved: 78, accent: '#2ff5de', grassAmount: 0.7 },
  water: { level: riverLevel(terrain), color: '#2d6f73', deep: '#0b2a30', kind: 'water' }, falls: [{ x: -232, z: -118, yaw: 1.2, width: 16, height: 52, top: 48 }], music: { root: 110, scale: [0, 1, 5, 7, 8], pace: 0.8 },
  spawn: { x: 0, y: 9, z: 20 }, spawnYaw: Math.PI,
  layout(b) {
    b.ring('glyphPillar', 12, 35, { offset: 0.5 }).ring('brokenPillar', 16, 48, { jitter: 0.12 }).ring('pillar', 20, 62, { skip: (i) => i % 5 === 0, jitter: 0.05 }).ring('brazier', 6, 27, { offset: 0.5 });
    b.put('greatTemple', 0, -108, { yaw: 0, scale: 1.7, sink: 0.6 }).put('gateway', 0, 74, { yaw: 0, scale: 1.5 }).put('stairs', 0, 98, { yaw: 0, scale: 1.5, sink: 1.2 });
    for (const [x, z, y] of [[-64, -62, 0.8], [66, -58, -0.8], [-72, 34, 1.6], [74, 30, -1.6]]) b.put('shrine', x, z, { yaw: y, scale: 1.25, sink: 0.2 });
    for (const [x, z] of [[-17, -80], [17, -80]]) b.put('statue', x, z, { yaw: x < 0 ? 0.25 : -0.25, scale: 1.15 });
    for (let i = 0; i < 14; i++) b.put('urn', (i % 2 ? 1 : -1) * b.range(33, 58), b.range(-55, 55), { scale: b.range(0.8, 1.3) });
    b.scatter('slab', 40, 34, 82, { tilt: 0.3, sink: 0.12 }).scatter('crystal', 26, 40, 200, { scale: [0.7, 2] }).put('cave', 126, -112, { yaw: -0.85, scale: 1.7, sink: 0.4 });
    b.scatter('rock', 260, 60, 360, { slope: 0.5, scale: [0.6, 2.4] }).scatter('boulder', 90, 95, 420, { slope: 0.6, scale: [0.6, 2.2], sink: 0.5 }).scatter('spire', 34, 130, 430, { slope: 0.7, scale: [1, 3.6], sink: 1.5 });
    b.scatter('pine', 420, 94, 380, { slope: 0.3, gap: 4, scale: [0.8, 1.9], maxHeight: 130 }).scatter('deadTree', 60, 70, 250, { gap: 6 }).scatter('bush', 160, 80, 220);
  },
};
