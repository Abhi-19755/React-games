import type { ArenaDefinition, ArenaId, Collider } from './types';

const HX = 17, HZ = 14;
const v = (x: number, y: number, z: number) => ({ x, y, z });

const stormdeck: Collider[] = [
  { kind: 'box', position: v(0, -0.5, 0), half: v(HX + 0.6, 0.5, HZ + 0.6), tag: 'deck' },
  // Parapet you can see over, with an invisible barrier above it so nobody leaves the roof.
  ...([[0, HZ, HX, 0.3], [0, -HZ, HX, 0.3], [HX, 0, 0.3, HZ], [-HX, 0, 0.3, HZ]] as const).flatMap(
    ([x, z, hx, hz]): Collider[] => [
      { kind: 'box', position: v(x, 0.45, z), half: v(hx, 0.45, hz), tag: 'parapet' },
      { kind: 'box', position: v(x, 5.9, z), half: v(hx, 5, hz), tag: 'barrier' },
    ]),
  // Raised dais at the back. The steps collide as a smooth ramp so feet never catch.
  { kind: 'box', position: v(0, 0.36, -10.9), half: v(5.2, 0.36, 2.6), tag: 'dais' },
  { kind: 'ramp', position: v(0, 0, -7.65), half: v(3.2, 0.36, 0.65), tag: 'step' },
  { kind: 'cylinder', position: v(0, 2.3, -11.8), halfHeight: 1.6, radius: 1.2, tag: 'catcher' },
  // Rooftop plant around the edge: the middle stays clear for fighting.
  { kind: 'box', position: v(-13.6, 1.3, -10.4), half: v(2.4, 1.3, 2.4), tag: 'housing' },
  { kind: 'box', position: v(13.9, 0.65, -10.9), half: v(1.7, 0.65, 1.3), tag: 'vent' },
  { kind: 'box', position: v(13.9, 0.65, -7.6), half: v(1.7, 0.65, 1.3), tag: 'vent' },
  { kind: 'cylinder', position: v(13.6, 1.7, 9.9), halfHeight: 1.7, radius: 1.9, tag: 'tank' },
  { kind: 'cylinder', position: v(-14.2, 3, 10.8), halfHeight: 3, radius: 0.45, tag: 'mast' },
  { kind: 'box', position: v(-13.9, 0.45, 5.4), half: v(0.7, 0.45, 0.7), yaw: 0.35, tag: 'crate' },
  { kind: 'box', position: v(-12.3, 0.3, 6.6), half: v(0.5, 0.3, 0.5), yaw: -0.2, tag: 'crate' },
];

/** Invisible walls just inside the edge, so nobody leaves and nothing blocks the camera. */
const fence = (): Collider[] => ([[0, HZ, HX, 0.3], [0, -HZ, HX, 0.3], [HX, 0, 0.3, HZ], [-HX, 0, 0.3, HZ]] as const).map(([x, z, hx, hz]) => ({ kind: 'box', position: v(x, 5.4, z), half: v(hx, 5.5, hz), tag: 'barrier' }));
const floor: Collider = { kind: 'box', position: v(0, -0.5, 0), half: v(HX + 0.6, 0.5, HZ + 0.6), tag: 'deck' };

const cinderway: Collider[] = [
  floor, ...fence(),
  // A tram on its side along the back, broken masonry at the corners, and one slab you can run up.
  { kind: 'box', position: v(-5.5, 1.25, -12), half: v(6.2, 1.25, 1.35), tag: 'wreck' },
  { kind: 'ramp', position: v(8.6, 0, -10.6), half: v(2.6, 0.6, 2), tag: 'rubble' },
  { kind: 'box', position: v(8.6, 0.6, -13), half: v(2.6, 0.6, 0.45), tag: 'rubble' },
  { kind: 'box', position: v(14.9, 1.9, 3.4), half: v(0.7, 1.9, 4), tag: 'wall' },
  { kind: 'box', position: v(-15, 1.3, 2.4), half: v(0.7, 1.3, 3), tag: 'wall' },
  { kind: 'box', position: v(-13.4, 0.55, 10.6), half: v(1.7, 0.55, 1.2), yaw: 0.4, tag: 'rubble' },
  { kind: 'box', position: v(12.6, 0.45, 11.2), half: v(1.4, 0.45, 1.1), yaw: -0.5, tag: 'rubble' },
];
const lanternwell: Collider[] = [
  floor, ...fence(),
  { kind: 'box', position: v(0, 0.3, -11.4), half: v(4.4, 0.3, 2.1), tag: 'dais' },
  { kind: 'ramp', position: v(0, 0, -8.75), half: v(2.6, 0.3, 0.55), tag: 'step' },
  { kind: 'cylinder', position: v(0, 1.25, -12), halfHeight: 0.65, radius: 1.05, tag: 'altar' },
  ...([[-12.6, -9], [12.6, -9], [-13.6, 0], [13.6, 0], [-12.6, 9], [12.6, 9]] as const).map(([x, z]): Collider => ({ kind: 'cylinder', position: v(x, 2.6, z), halfHeight: 2.6, radius: 0.72, tag: 'pillar' })),
  ...([[-8.2, -12.4], [8.2, -12.4]] as const).map(([x, z]): Collider => ({ kind: 'box', position: v(x, 1.5, z), half: v(0.95, 1.5, 0.8), tag: 'statue' })),
  ...([[-8.6, 12.2], [8.6, 12.2], [0, 12.9]] as const).map(([x, z]): Collider => ({ kind: 'cylinder', position: v(x, 0.6, z), halfHeight: 0.6, radius: 0.4, tag: 'lamp' })),
];
const ring = [{ position: v(0, 0, 3), yaw: Math.PI }, { position: v(0, 0, -3), yaw: 0 }];

export const ARENAS: Record<ArenaId, ArenaDefinition> = {
  stormdeck: {
    id: 'stormdeck', name: 'Stormdeck', subtitle: 'Roof of the Aldous Spire, 4 a.m.',
    halfExtent: { x: HX, z: HZ },
    spawns: [{ position: v(0, 0, 3), yaw: Math.PI }, { position: v(0, 0, -3), yaw: 0 }],
    killY: -12,
    colliders: stormdeck,
  },
  cinderway: { id: 'cinderway', name: 'Cinderway', subtitle: 'Where the last fight ended, still smoking', halfExtent: { x: HX, z: HZ }, spawns: ring, killY: -12, colliders: cinderway },
  lanternwell: { id: 'lanternwell', name: 'Lanternwell', subtitle: 'A temple older than the word for it', halfExtent: { x: HX, z: HZ }, spawns: ring, killY: -12, colliders: lanternwell },
};
export const ARENA_ORDER: ArenaId[] = ['stormdeck', 'cinderway', 'lanternwell'];
