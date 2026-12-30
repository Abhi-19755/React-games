import type { ArenaId } from './types';

export interface Obstacle { kind: 'pillar' | 'crate' | 'rock'; x: number; z: number; r: number; h: number; /** Missing when it cannot be broken. */ hp?: number }
export interface ArenaSpec {
  id: ArenaId; name: string; native: string; subtitle: string;
  /** The fighting floor is a flat disc of this radius. Bodies stop at its edge. */
  radius: number;
  surface: 'stone' | 'ice' | 'ash' | 'marble' | 'moss';
  spawns: readonly (readonly [x: number, z: number])[];
  obstacles: readonly Obstacle[];
  /** Fixed features of the ground. */
  features: readonly { kind: 'pool' | 'slick' | 'updraft'; x: number; z: number; r: number }[];
  /** Eruptions, on a timetable both players can learn. */
  geysers?: { period: number; warn: number; life: number; radius: number; spots: readonly (readonly [number, number])[] };
  competitive: boolean;
}
/** Points spread evenly round a circle, so both corners always face the same ground. */
const ring = (n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * Math.PI * 2; return [Math.round(Math.sin(a) * r * 100) / 100, Math.round(Math.cos(a) * r * 100) / 100] as const; });
const SPAWNS = [[0, 5.5], [0, -5.5], ...ring(6, 9, 0.5)] as const;
export const ARENAS: Record<ArenaId, ArenaSpec> = {
  temple: { id: 'temple', name: 'Temple of the Five', native: 'पञ्च मन्दिर', subtitle: 'Where every oath is tested', radius: 17, surface: 'stone', spawns: SPAWNS, competitive: true, features: [],
    obstacles: [...ring(6, 13.4, 0.5).map(([x, z]) => ({ kind: 'pillar' as const, x, z, r: 0.62, h: 4.6, hp: 70 })), ...ring(4, 15.4, 0.5).flatMap(([x, z]) => [{ kind: 'crate' as const, x: x + 0.2, z, r: 0.48, h: 0.95, hp: 12 }])] },
  monastery: { id: 'monastery', name: 'Frozen Monastery', native: 'हिम विहार', subtitle: 'The bells froze mid-ring', radius: 16.5, surface: 'ice', spawns: SPAWNS, competitive: true,
    features: ring(2, 9.5, 0.25).map(([x, z]) => ({ kind: 'slick' as const, x, z, r: 3.6 })), obstacles: [...ring(4, 12.6, 0.5).map(([x, z]) => ({ kind: 'rock' as const, x, z, r: 0.8, h: 1.7, hp: 60 })), ...ring(2, 14.6, 0).map(([x, z]) => ({ kind: 'crate' as const, x, z, r: 0.48, h: 0.95, hp: 12 }))] },
  volcano: { id: 'volcano', name: 'Volcanic Kingdom', native: 'ज्वालामुखी राज्य', subtitle: 'A throne that never cooled', radius: 16.5, surface: 'ash', spawns: SPAWNS, competitive: false, features: [],
    obstacles: ring(4, 11.8, 0.5).map(([x, z]) => ({ kind: 'rock' as const, x, z, r: 0.85, h: 1.8, hp: 60 })), geysers: { period: 540, warn: 90, life: 60, radius: 1.9, spots: [...ring(4, 7, 0), ...ring(4, 7, 0.5)] } },
  islands: { id: 'islands', name: 'Celestial Islands', native: 'आकाश द्वीप', subtitle: 'The last stones the sky kept', radius: 16, surface: 'marble', spawns: SPAWNS, competitive: false,
    features: ring(2, 10, 0.25).map(([x, z]) => ({ kind: 'updraft' as const, x, z, r: 1.6 })), obstacles: ring(6, 13, 0.5).map(([x, z]) => ({ kind: 'pillar' as const, x, z, r: 0.55, h: 4, hp: 60 })) },
  forest: { id: 'forest', name: 'Forest of Ancients', native: 'पुरातन वन', subtitle: 'The roots remember the first war', radius: 16.5, surface: 'moss', spawns: SPAWNS, competitive: true,
    features: ring(2, 8.5, 0.25).map(([x, z]) => ({ kind: 'pool' as const, x, z, r: 3.1 })), obstacles: [...ring(4, 12.8, 0.5).map(([x, z]) => ({ kind: 'rock' as const, x, z, r: 0.85, h: 1.5, hp: 60 })), ...ring(2, 14, 0).map(([x, z]) => ({ kind: 'crate' as const, x, z, r: 0.48, h: 0.95, hp: 12 }))] },
};
