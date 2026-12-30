import { riverLevel } from '../terrain';
import type { ArenaScene } from '../types';

const STEPS = 2, RISE = 0.3, terrain: ArenaScene['terrain'] = { seed: 73, plateau: 62, blend: 50, hills: 18, peaks: 120, peakStart: 210, ridge: 1.1, raise: 4, drop: 4 + STEPS * RISE, river: { points: [[-500, 90], [-300, 60], [-150, 90], [-50, 76], [60, 66], [190, 120], [500, 120]], width: 13, depth: 2.4 } };
/** Morning light through trees older than the elements themselves. */
export const forest: ArenaScene = {
  id: 'forest', terrain, sun: [-0.52, 0.56, -0.6], weather: 'spores', wind: 0.7, stone: '#7c8068', trim: '#8a7a4a', leaf: '#4d7a2c', accent: '#c8ff7a', moss: 1, gild: 0.15, stage: { radius: 18.6, steps: STEPS, rise: RISE, face: 'moss' }, flame: '#ffc26a',
  palette: { zenith: '#4d86a8', horizon: '#dbe6b0', cloud: '#fff6d8', cloudShade: '#8ba38e', cloudCover: 0.42, stars: 0, sun: '#ffe6a4', sunPower: 5.2, ambientSky: '#9fc4b4', ambientGround: '#4d5a2c', ambient: 1.35, fog: '#93ad7c', fogDensity: 0.004, groundFog: 0.45, exposure: 0.9, saturation: 1.12, contrast: 1.1 },
  ground: { grass: '#4c6f2a', dry: '#74803a', soil: '#544628', rock: '#6b6f5c', rockDark: '#363c30', snowLine: 900, paved: 26, accent: '#c8ff7a', grassAmount: 1 }, water: { level: riverLevel(terrain), color: '#5b8a5a', deep: '#17301f', kind: 'water' }, falls: [], clouds: { count: 20, opacity: 0.35 }, music: { root: 123.5, scale: [0, 2, 4, 7, 9], pace: 0.9 },
  layout(b) {
    const big: [number, number, number][] = [[-31, -26, 1.25], [33, -22, 1.15], [-37, 18, 1.1], [36, 24, 1.3], [-8, -44, 1.5], [22, -52, 1.2], [-58, -8, 1.4], [62, 4, 1.35], [-20, 48, 1.2], [30, 56, 1.3], [-52, 46, 1.35], [-60, -52, 1.6], [66, -48, 1.55]]; for (const [x, z, s] of big) b.put('ancient', x, z, { scale: s, yaw: x + z, sink: 0.3 });
    b.put('pagoda', 6, -30, { scale: 1.3, sink: 0.5, yaw: 0.1 }).put('gateway', 0, 30, { scale: 1.1, sink: 0.4 }).put('shrine', 30, 0, { yaw: -1.6, scale: 1, sink: 0.6 }).put('shrine', -29, -4, { yaw: 1.5, scale: 1, sink: 0.8, tilt: 0.05 });
    b.ring('glyphPillar', 7, 21.5, { jitter: 0.16, scale: 0.85 }).ring('brokenPillar', 11, 24, { jitter: 0.25 }).ring('lamp', 8, 20.4, { offset: 0.4 }); b.scatter('bamboo', 190, 24, 88, { gap: 1.6, scale: [0.8, 1.5] }).scatter('glowcap', 160, 20, 90, { scale: [0.5, 1.7] }).scatter('slab', 26, 20, 50, { tilt: 0.4, sink: 0.12 });
    b.scatter('broadleaf', 420, 44, 300, { slope: 0.3, gap: 5, scale: [1.2, 2.7] }).scatter('bush', 420, 20.5, 180, { scale: [0.7, 1.7] }).scatter('rock', 170, 21, 300, { slope: 0.5, scale: [0.5, 2] }).scatter('boulder', 50, 50, 360, { slope: 0.6, sink: 0.5 }).scatter('spire', 14, 200, 440, { slope: 0.7, scale: [1.2, 3], sink: 1.5 });
  },
};
