import type { ArenaScene } from '../types';

const STEPS = 2, RISE = 0.36;
/** What is left of a palace the sky decided to keep. Nothing but cloud below. */
export const islands: ArenaScene = {
  id: 'islands', terrain: { seed: 47, plateau: 27, blend: 9, hills: 16, peaks: 130, peakStart: 210, ridge: 1.8, raise: 150, drop: 150 + STEPS * RISE }, sun: [0.46, 0.62, -0.5], weather: 'petals', wind: 1.7, stone: '#c2b8a8', trim: '#d8ab52', leaf: '#7f9a52', accent: '#8fe8ff', moss: 0.35, gild: 1, stage: { radius: 18, steps: STEPS, rise: RISE, face: 'marble' },
  palette: { zenith: '#1f62b8', horizon: '#c9def2', cloud: '#ffffff', cloudShade: '#8fa9cc', cloudCover: 0.52, stars: 0, sun: '#fff0cf', sunPower: 4.7, ambientSky: '#b1d0f5', ambientGround: '#8f8a86', ambient: 1.35, fog: '#c4d9ee', fogDensity: 0.0012, groundFog: 0.3, exposure: 0.84, saturation: 1.14, contrast: 1.12 },
  ground: { grass: '#6f8f42', dry: '#9b9857', soil: '#8a7355', rock: '#93877c', rockDark: '#57535a', snowLine: 900, paved: 21, accent: '#8fe8ff', grassAmount: 0.9 }, clouds: { count: 130, opacity: 0.95, low: true }, music: { root: 146.8, scale: [0, 2, 5, 7, 9], pace: 1.02 },
  layout(b) {
    b.ring('pillar', 12, 21.5, { offset: 0.5, scale: 0.9 }).ring('banner', 12, 22.5, { scale: 0.95 }).ring('glyphPillar', 4, 23.6, { offset: 0.5, scale: 0.85 }).put('portal', 0, -25, { scale: 1.25 }).put('portal', 0, 25, { scale: 1.25, yaw: Math.PI });
    const isle: [number, number, number, number][] = [[-58, -4, -46, 1.7], [60, 8, -52, 2], [-92, 20, 20, 2.3], [88, -10, 34, 1.9], [0, 26, -128, 3.6], [-40, -14, 74, 1.5], [52, 14, 92, 2.2], [-150, 34, -110, 3.2], [150, 40, -100, 3], [-10, 60, -230, 5], [190, 20, 70, 3.4], [-190, 10, 90, 3]]; for (const [x, y, z, s] of isle) b.put('islet', x, z, { y, scale: s, yaw: x * 0.3 });
    b.put('greatTemple', 0, -128, { y: 26 + 1.2, scale: 1.25 }).put('shrine', -58, -46, { y: -4 + 0.6, scale: 1.2, yaw: 0.9 }).put('shrine', 60, -52, { y: 8 + 0.6, scale: 1.4, yaw: -0.9 }).put('pagoda', -92, 20, { y: 20 + 0.8, scale: 1.4, yaw: 1.7 }).put('pagoda', 88, 34, { y: -10 + 0.8, scale: 1.2, yaw: -2 });
    b.scatter('rock', 20, 21, 28, { slope: 0.5 }).scatter('bush', 40, 19.5, 27).scatter('slab', 8, 20, 26, { tilt: 0.3, sink: 0.1 }).scatter('spire', 50, 150, 470, { slope: 0.9, scale: [3, 8], sink: 2 });
  }, falls: [{ x: -52, z: -40, yaw: 0.9, width: 5, height: 60, top: -5 }, { x: 53, z: -45, yaw: -0.9, width: 6, height: 70, top: 7 }, { x: 12, z: -112, yaw: 0, width: 10, height: 90, top: 25 }, { x: -82, z: 18, yaw: 1.7, width: 6, height: 80, top: 19 }],
};
