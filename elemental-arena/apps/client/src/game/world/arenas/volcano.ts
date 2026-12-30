import { riverLevel } from '../terrain';
import type { ArenaScene } from '../types';

const STEPS = 2, RISE = 0.36, terrain: ArenaScene['terrain'] = { seed: 101, plateau: 48, blend: 34, hills: 16, peaks: 230, peakStart: 150, ridge: 1.7, raise: 10, drop: 10 + STEPS * RISE, crater: { x: -30, z: -270, radius: 125, height: 190 }, river: { points: [[-40, -250], [-74, -150], [-66, -60], [-62, 40], [-20, 88], [60, 84], [84, 10], [96, -90], [260, -160], [500, -170]], width: 19, depth: 2.6 } };
/** A burning kingdom at the foot of a mountain that never went quiet. */
export const volcano: ArenaScene = {
  id: 'volcano', terrain, sun: [0.42, 0.42, -0.72], weather: 'embers', wind: 1.2, stone: '#4b3f3b', trim: '#7a4526', leaf: '#2a1a14', accent: '#ff5a1c', moss: 0, gild: 0.3, stage: { radius: 18.6, steps: STEPS, rise: RISE, face: 'ash' }, flame: '#ff7a2a', eruption: { x: -30, y: 150, z: -270 },
  palette: { zenith: '#17141b', horizon: '#a4431f', cloud: '#94503c', cloudShade: '#17131a', cloudCover: 0.84, stars: 0, sun: '#ff9d6a', sunPower: 4.4, ambientSky: '#8c7f92', ambientGround: '#a3431c', ambient: 2.1, fog: '#54322a', fogDensity: 0.0042, groundFog: 0.4, exposure: 1.26, saturation: 1.04, contrast: 1.1 },
  ground: { grass: '#33251d', dry: '#3a2a20', soil: '#2a1e19', rock: '#3f3431', rockDark: '#1a1413', snowLine: 900, paved: 34, accent: '#ff5a1c', grassAmount: 0, lava: true }, water: { level: riverLevel(terrain) + 1.2, color: '#ff6a1a', deep: '#5a0c02', kind: 'lava' }, falls: [], clouds: { count: 12, opacity: 0.35 }, music: { root: 87.3, scale: [0, 1, 4, 7, 8], pace: 1.18 },
  layout(b) {
    b.put('greatTemple', 30, -92, { scale: 1.5, sink: 1.2, yaw: -0.25 }).put('gateway', 0, 34, { scale: 1.3, sink: 0.4 }); for (const s of [-1, 1]) b.put('shrine', s * 36, -34, { yaw: -s * 0.9, scale: 1.3, sink: 0.7, tilt: s * 0.09 }).put('shrine', s * 40, 14, { yaw: -s * 1.8, scale: 1.2, sink: 0.7, tilt: -s * 0.07 });
    b.ring('spire', 11, 42, { jitter: 0.2, scale: 0.95, sink: 1.5 }).ring('brokenPillar', 13, 25, { jitter: 0.16, scale: 1.1 }).ring('pillar', 12, 31, { skip: (i) => i % 3 === 1 || i === 0 }).ring('brazier', 8, 21.2, { offset: 0.5, scale: 1.05 }).ring('glyphPillar', 6, 23, { offset: 0.2 });
    b.scatter('slab', 34, 21, 50, { tilt: 0.5, sink: 0.1 }).scatter('rock', 280, 26, 360, { slope: 0.5, scale: [0.6, 2.6] }).scatter('boulder', 130, 44, 430, { slope: 0.65, scale: [0.7, 2.6], sink: 0.5 }).scatter('spire', 80, 70, 460, { slope: 0.8, scale: [1, 4.4], sink: 1.6 }).scatter('deadTree', 90, 30, 260, { gap: 5, scale: [0.8, 1.7] });
  },
};
