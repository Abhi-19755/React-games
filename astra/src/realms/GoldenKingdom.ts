import { riverLevel } from '../world/TerrainGenerator';
import type { RealmDefinition } from './types';

const terrain: RealmDefinition['terrain'] = { seed: 29, plateau: 96, blend: 70, hills: 16, peaks: 190, peakStart: 190, ridge: 1.2, raise: 10, terrace: 6, river: { points: [[500, -260], [300, -190], [170, -60], [150, 70], [220, 210], [160, 500]], width: 20, depth: 3 } };
/** Royal terraces in late sunlight. Everything here was built to be looked at. */
export const goldenKingdom: RealmDefinition = {
  id: 'kingdom', name: 'The Golden Kingdom', native: 'सुवर्ण राज्य', subtitle: 'Where no lamp is ever put out', terrain,
  story: 'The king who will not die has ruled from this terrace for nine lifetimes. His soldiers no longer remember any other sun.',
  platforms: [{ x: 0, z: 0, y: 10, radius: 34, steps: 3, rise: 0.34 }], hour: 16.4, timeRate: 0.25, weather: 'petals', storms: 0, stone: '#a8834f', trim: '#e0aa45', leaf: '#6d7a2e', accent: '#ffc65c',
  palette: { zenith: '#235a9c', horizon: '#e8c79c', cloud: '#fff1d6', cloudShade: '#c98f63', cloudCover: 0.42, stars: 0, sun: '#ffd79a', sunPower: 4.4, ambientSky: '#a9c6e6', ambientGround: '#8a673a', ambient: 1.05, fog: '#d2b99c', fogDensity: 0.00115, groundFog: 0.2, exposure: 0.86, saturation: 1.06, contrast: 1.14 },
  ground: { grass: '#66702c', dry: '#a58a45', soil: '#8a6a42', rock: '#94795a', rockDark: '#5d4634', snowLine: 165, paved: 88, accent: '#ffb63d', grassAmount: 0.8 },
  water: { level: riverLevel(terrain), color: '#4b9a94', deep: '#124a55', kind: 'water' }, falls: [{ x: 262, z: -182, yaw: -1.9, width: 20, height: 40, top: 38 }], music: { root: 130.8, scale: [0, 2, 4, 7, 9], pace: 1 },
  spawn: { x: 0, y: 12, z: 24 }, spawnYaw: Math.PI,
  layout(b) {
    b.ring('pillar', 24, 42, { skip: (i) => i % 6 === 0 }).ring('banner', 12, 38, { offset: 0.5 }).ring('lamp', 24, 31.5, { offset: 0.5 }).ring('arcade', 26, 82, { skip: (i) => i % 13 === 0, scale: 1.7 }).ring('brazier', 4, 28);
    b.put('greatTemple', 0, -128, { scale: 2.3, sink: 0.4 }).put('gateway', 0, 84, { scale: 1.9 }).put('stairs', 0, 112, { scale: 1.9, sink: 1.4 });
    for (const s of [-1, 1]) { b.put('greatTemple', s * 104, -84, { yaw: -s * 0.8, scale: 1.25, sink: 0.4 }).put('shrine', s * 62, 40, { yaw: -s * 1.9, scale: 1.4 }).put('shrine', s * 66, -20, { yaw: -s * 1.4, scale: 1.4 }); for (const z of [-66, 58]) b.put('statue', s * 24, z, { yaw: z < 0 ? -s * 0.3 : Math.PI + s * 0.3, scale: 1.3 }); }
    for (let i = 0; i < 26; i++) b.put('urn', (i % 2 ? 1 : -1) * b.range(44, 62), b.range(-60, 60), { scale: b.range(0.8, 1.4) });
    b.scatter('shrine', 9, 160, 330, { slope: 0.12, scale: [1.4, 2.6], gap: 40, sink: 0.3 }).scatter('rock', 150, 100, 380, { slope: 0.5, scale: [0.6, 2] }).scatter('boulder', 60, 120, 440, { slope: 0.6, scale: [0.7, 2], sink: 0.5 }).scatter('spire', 22, 230, 460, { slope: 0.7, scale: [1.4, 3.6], sink: 1.5 });
    b.scatter('broadleaf', 330, 104, 380, { slope: 0.22, gap: 6, scale: [0.8, 1.7], maxHeight: 100 }).scatter('bush', 260, 92, 260);
  },
};
