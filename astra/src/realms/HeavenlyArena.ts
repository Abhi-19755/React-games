import type { RealmDefinition } from './types';

/** A colosseum on a mountaintop, ringed by peaks that stand out of the clouds. */
export const heavenlyArena: RealmDefinition = {
  id: 'arena', name: 'The Heavenly Arena', native: 'स्वर्ग रङ्गभूमि', subtitle: 'Where the sky itself keeps score',
  story: 'Champions climb for years to stand on this floor. The one who waits here has never been asked to leave it.',
  terrain: { seed: 47, plateau: 100, blend: 46, hills: 22, peaks: 300, peakStart: 175, ridge: 1.9, raise: 46 }, platforms: [{ x: 0, z: 0, y: 46, radius: 40, steps: 2, rise: 0.36 }], hour: 10.2, timeRate: 0.25, weather: 'clear', storms: 0.05, stone: '#8f7f69', trim: '#b98f56', leaf: '#55763a', accent: '#8fd0ff',
  palette: { zenith: '#1552a4', horizon: '#a9cdec', cloud: '#ffffff', cloudShade: '#8fa9c4', cloudCover: 0.5, stars: 0, sun: '#fff3da', sunPower: 4.6, ambientSky: '#a7cbf2', ambientGround: '#7d766a', ambient: 1.15, fog: '#a7c6e2', fogDensity: 0.00095, groundFog: 0.55, exposure: 0.8, saturation: 1.12, contrast: 1.14 },
  ground: { grass: '#5a7a3a', dry: '#8b8a55', soil: '#806b52', rock: '#8c7f76', rockDark: '#53504f', snowLine: 105, paved: 92, accent: '#8fd0ff', grassAmount: 0.6 }, music: { root: 146.8, scale: [0, 2, 5, 7, 9], pace: 1.05 },
  spawn: { x: 0, y: 48, z: 28 }, spawnYaw: Math.PI,
  layout(b) {
    b.ring('stand', 26, 62, { skip: (i) => i === 0 || i === 13 }).ring('arcade', 44, 78, { scale: 1.12, skip: (i) => i === 0 || i === 22 }).ring('pillar', 22, 48.5, { scale: 0.8, skip: (i) => i === 0 || i === 11 }).ring('banner', 22, 50, { offset: 0.5, scale: 1.1 }).ring('brazier', 8, 37, { offset: 0.5 });
    b.put('gateway', 0, 60, { scale: 1.8 }).put('gateway', 0, -60, { scale: 1.8, yaw: Math.PI }).put('greatTemple', 0, -122, { scale: 1.35, sink: 1 }); for (const s of [-1, 1]) for (const z of [-54, 54]) b.put('statue', s * 11, z, { yaw: z < 0 ? -s * 0.4 : Math.PI + s * 0.4, scale: 1.25 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; b.put('shrine', Math.sin(a) * 91, Math.cos(a) * 91, { yaw: a + Math.PI, scale: 1.5 }); } b.ring('urn', 16, 43.5, { offset: 0.25 });
    b.scatter('spire', 60, 150, 470, { slope: 0.75, scale: [1.4, 5], sink: 2 }).scatter('boulder', 110, 104, 440, { slope: 0.65, scale: [0.7, 2.6], sink: 0.5 }).scatter('rock', 160, 100, 340, { slope: 0.5, scale: [0.6, 2.2] }).scatter('pine', 300, 108, 360, { slope: 0.3, gap: 4, scale: [0.7, 1.5], maxHeight: 95 }).scatter('bush', 140, 96, 220);
  },
};
