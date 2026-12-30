import { WARRIOR_IDS } from '@ea/config';
import { riverLevel } from '../terrain';
import type { ArenaScene } from '../types';

const STEPS = 3, RISE = 0.34, terrain: ArenaScene['terrain'] = { seed: 11, plateau: 74, blend: 52, hills: 16, peaks: 250, peakStart: 135, ridge: 1.35, raise: 14, drop: 14 + STEPS * RISE, river: { points: [[-500, -190], [-260, -150], [-120, -96], [-96, 40], [-140, 180], [-60, 330], [40, 500]], width: 17, depth: 3 } };
/** Sunset over the first temple. The light comes from behind the great tower, along the line both fighters face. */
export const temple: ArenaScene = {
  id: 'temple', terrain, sun: [0.5, 0.27, -0.82], weather: 'petals', wind: 1, stone: '#a08d78', trim: '#c99a4e', leaf: '#54622f', accent: '#ffb85c', moss: 0.45, gild: 0.85, stage: { radius: 19.5, steps: STEPS, rise: RISE, face: 'stone', five: true }, flame: '#ff9a48',
  palette: { zenith: '#26376e', horizon: '#f0905a', cloud: '#ffc79a', cloudShade: '#6d5378', cloudCover: 0.56, stars: 0.15, sun: '#ffb070', sunPower: 5.8, ambientSky: '#a9a4d8', ambientGround: '#6b4a3a', ambient: 2.05, fog: '#c78668', fogDensity: 0.0011, groundFog: 0.5, exposure: 1.02, saturation: 1.12, contrast: 1.12 },
  ground: { grass: '#5f6b33', dry: '#94803f', soil: '#6b5238', rock: '#8a7568', rockDark: '#4a4048', snowLine: 150, paved: 58, accent: '#ffb85c', grassAmount: 0.85 },
  water: { level: riverLevel(terrain), color: '#4a7f86', deep: '#173543', kind: 'water' }, falls: [{ x: -74, z: -96, yaw: 0.72, width: 15, height: 46, top: 30 }, { x: 88, z: -92, yaw: -0.76, width: 11, height: 40, top: 27 }, { x: -112, z: -52, yaw: 1.1, width: 9, height: 36, top: 24 }], clouds: { count: 26, opacity: 0.4 }, music: { root: 110, scale: [0, 2, 3, 7, 8], pace: 1 },
  layout(b) {
    WARRIOR_IDS.forEach((id, i) => { const a = Math.PI + ((i - 2) / 5) * Math.PI * 1.42; b.put(`statue_${id}`, Math.sin(a) * 30.5, Math.cos(a) * 30.5, { yaw: a + Math.PI, scale: 1 }); });
    b.put('greatTemple', 0, -84, { scale: 1.75, sink: 0.5 }).put('gateway', 0, 40, { scale: 1.7 }).put('stairs', 0, 66, { scale: 1.6, sink: 1.2 });
    b.ring('glyphPillar', 10, 25.5, { offset: 0.5 }).ring('brazier', 10, 22.4, { scale: 0.9 }).ring('banner', 20, 27.6, { offset: 0.25, scale: 1.05, skip: (i) => i % 4 === 0 }).ring('pillar', 22, 45, { skip: (i) => i === 0 || i % 7 === 3, scale: 1.1 }).ring('brokenPillar', 9, 38, { jitter: 0.3 });
    for (const s of [-1, 1]) { b.put('shrine', s * 52, -44, { yaw: -s * 0.85, scale: 1.5, sink: 0.2 }).put('shrine', s * 58, 10, { yaw: -s * 1.6, scale: 1.3, sink: 0.2 }).put('pagoda', s * 44, 48, { yaw: -s * 2.4, scale: 1.15, sink: 0.2 }).put('islet', s * 96, -190, { y: 58 + s * 9, scale: 2.4, yaw: s }).put('islet', s * 168, -120, { y: 84 - s * 12, scale: 1.7, yaw: s * 2 }); for (let i = 0; i < 6; i++) b.put('lamp', s * 4.6, 28 + i * 5, {}); }
    b.put('islet', 20, -260, { y: 112, scale: 3.4 }); b.scatter('bamboo', 90, 46, 92, { gap: 2.4, scale: [0.8, 1.3] }).scatter('slab', 26, 24, 66, { tilt: 0.3, sink: 0.1 }).scatter('urn', 16, 23, 44).scatter('rock', 240, 50, 340, { slope: 0.5, scale: [0.6, 2.2] }).scatter('boulder', 90, 82, 420, { slope: 0.6, scale: [0.6, 2.2], sink: 0.5 }).scatter('spire', 30, 125, 430, { slope: 0.7, scale: [1, 3.4], sink: 1.5 });
    b.scatter('broadleaf', 150, 62, 230, { slope: 0.28, gap: 6, scale: [0.9, 1.8] }).scatter('pine', 300, 96, 380, { slope: 0.3, gap: 4, scale: [0.8, 1.9], maxHeight: 120 }).scatter('bush', 200, 46, 200);
  },
};
