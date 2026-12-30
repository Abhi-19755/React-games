import type { ArenaScene } from '../types';

const STEPS = 2, RISE = 0.34;
/** A high monastery under the northern lights, long after the last bell. */
export const monastery: ArenaScene = {
  id: 'monastery', terrain: { seed: 58, plateau: 66, blend: 44, hills: 18, peaks: 215, peakStart: 105, ridge: 1.5, raise: 20, drop: 20 + STEPS * RISE }, sun: [-0.55, 0.5, -0.62], weather: 'snow', wind: 1.1, stone: '#7f8894', trim: '#a98a55', leaf: '#8ca3a8', accent: '#7fe0ff', moss: 0, gild: 0.5, snowy: 1, stage: { radius: 18.6, steps: STEPS, rise: RISE, face: 'ice' }, flame: '#ffa24d',
  palette: { zenith: '#0a1430', horizon: '#4a6d92', cloud: '#6f87a8', cloudShade: '#131d36', cloudCover: 0.36, stars: 1, aurora: 1, sun: '#b9d2ff', sunPower: 3.5, ambientSky: '#6d8fc4', ambientGround: '#56667e', ambient: 2.3, fog: '#4f6a8c', fogDensity: 0.0027, groundFog: 0.7, exposure: 1.18, saturation: 1.02, contrast: 1.1, moon: true },
  ground: { grass: '#7d8894', dry: '#8d97a0', soil: '#6c7480', rock: '#5d6674', rockDark: '#2c3442', snowLine: -90, paved: 24, accent: '#7fe0ff', grassAmount: 0 }, falls: [{ x: -58, z: -74, yaw: 0.6, width: 12, height: 34, top: 25, frozen: true }, { x: 64, z: -68, yaw: -0.7, width: 9, height: 30, top: 23, frozen: true }], clouds: { count: 30, opacity: 0.4 }, music: { root: 98, scale: [0, 2, 3, 7, 9], pace: 0.86 },
  layout(b) {
    b.put('pagoda', 0, -58, { scale: 2.7, sink: 0.3 }).put('gateway', 0, 36, { scale: 1.4, sink: 0.2 }); for (const s of [-1, 1]) b.put('pagoda', s * 38, -44, { yaw: -s * 0.7, scale: 1.5, sink: 0.3 }).put('pagoda', s * 52, 0, { yaw: -s * 1.5, scale: 1.25, sink: 0.3 }).put('bridge', s * 29, 22, { yaw: s * 0.9, scale: 1.1, sink: 0.2 }).put('shrine', s * 42, 38, { yaw: -s * 2.3, scale: 1.1, sink: 0.3 }).put('icicles', s * 21.5, -13, { yaw: -s, scale: 1.4 });
    b.ring('lamp', 14, 20.6, { offset: 0.5 }).ring('banner', 12, 23.5, { scale: 1 }).ring('brazier', 6, 21.4, { offset: 0.25, scale: 0.8 }).ring('icicles', 9, 25, { jitter: 0.4 }).ring('pillar', 14, 31, { skip: (i) => i === 0 || i % 5 === 2 });
    b.scatter('pine', 520, 40, 330, { slope: 0.34, gap: 3.4, scale: [0.9, 2.2], maxHeight: 150 }).scatter('rock', 170, 30, 320, { slope: 0.55, scale: [0.6, 2.4] }).scatter('boulder', 110, 60, 420, { slope: 0.65, scale: [0.7, 2.8], sink: 0.6 }).scatter('spire', 50, 110, 440, { slope: 0.8, scale: [1.2, 4], sink: 1.6 });
  },
};
