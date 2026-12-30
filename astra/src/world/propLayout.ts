import type { Vec3 } from '../data/types';
import type { StaticShape } from '../physics/PhysicsWorld';
import { seeded } from '../shared/random';
import type { Heightmap } from './TerrainGenerator';

export type PropKind =
  | 'pillar' | 'brokenPillar' | 'glyphPillar' | 'shrine' | 'greatTemple' | 'gateway' | 'arcade' | 'stand' | 'stairs' | 'statue' | 'lamp' | 'brazier' | 'banner' | 'urn' | 'slab'
  | 'rock' | 'boulder' | 'spire' | 'crystal' | 'pine' | 'broadleaf' | 'deadTree' | 'bush' | 'glowcap' | 'cave';
export interface Prop { kind: PropKind; x: number; y: number; z: number; yaw: number; scale: number; /** Leans the prop, in radians. */ tilt?: number }
interface PropInfo {
  /** Solid parts in the prop's own space at scale 1. */
  solid?: ({ box: [hx: number, hy: number, hz: number]; at?: [number, number, number]; pitch?: number } | { cylinder: [radius: number, height: number]; at?: [number, number, number] })[];
  /** Can be smashed: how much damage it takes. */
  breaks?: number;
  /** Beyond this many metres it is not drawn. */
  far: number; radius: number;
}
/** One table for both sides: the physics reads `solid`, the renderer draws a mesh of the same size. */
export const PROPS: Record<PropKind, PropInfo> = {
  pillar: { solid: [{ cylinder: [0.72, 7.4] }], far: 420, radius: 1 }, brokenPillar: { solid: [{ cylinder: [0.72, 3] }], breaks: 60, far: 260, radius: 1 }, glyphPillar: { solid: [{ box: [0.75, 3.1, 0.75], at: [0, 3.1, 0] }], far: 420, radius: 1.1 },
  shrine: { solid: [{ box: [3.4, 0.45, 3.4], at: [0, 0.45, 0] }, { box: [2.3, 5, 2.3], at: [0, 5.4, -0.4] }], far: 700, radius: 4.6 }, greatTemple: { solid: [{ box: [14, 1.1, 11], at: [0, 1.1, 0] }, { box: [10.4, 5, 7], at: [0, 7, -1.6] }, { box: [3.2, 0.12, 3.4], at: [0, 0.98, 12.3], pitch: 0.34 }], far: 1200, radius: 17 },
  gateway: { solid: [{ box: [1.15, 4.6, 1.15], at: [-3.6, 4.6, 0] }, { box: [1.15, 4.6, 1.15], at: [3.6, 4.6, 0] }], far: 700, radius: 5 }, arcade: { solid: [{ box: [5, 0.5, 1.4], at: [0, 0.5, 0] }, { box: [0.6, 3.4, 0.7], at: [-4.4, 4, 0] }, { box: [0.6, 3.4, 0.7], at: [0, 4, 0] }, { box: [0.6, 3.4, 0.7], at: [4.4, 4, 0] }], far: 800, radius: 5.4 },
  stand: { solid: [{ box: [8, 0.5, 8.8], at: [0, 3.2, 0], pitch: 0.42 }, { box: [8, 1.1, 0.4], at: [0, 1.1, 8.2] }], far: 900, radius: 11 }, stairs: { solid: [{ box: [6, 0.2, 7.4], at: [0, 1.35, 0], pitch: 0.28 }], far: 500, radius: 9 },
  statue: { solid: [{ box: [2, 1.1, 2], at: [0, 1.1, 0] }, { cylinder: [1.5, 9], at: [0, 2.2, 0] }], far: 800, radius: 3 }, lamp: { solid: [{ cylinder: [0.3, 2.4] }], breaks: 30, far: 260, radius: 0.5 }, brazier: { solid: [{ cylinder: [0.75, 1.3] }], far: 320, radius: 0.9 }, banner: { solid: [{ cylinder: [0.14, 6] }], far: 360, radius: 0.4 },
  urn: { solid: [{ cylinder: [0.42, 1.1] }], breaks: 6, far: 150, radius: 0.5 }, slab: { solid: [{ box: [1.6, 0.28, 1], at: [0, 0.2, 0] }], far: 200, radius: 1.7 },
  rock: { solid: [{ cylinder: [0.9, 1.1] }], far: 240, radius: 1.1 }, boulder: { solid: [{ cylinder: [2.5, 3.6] }], far: 520, radius: 3 }, spire: { solid: [{ cylinder: [2.6, 14] }], far: 1200, radius: 3.4 }, crystal: { solid: [{ cylinder: [0.6, 2] }], breaks: 40, far: 320, radius: 0.8 },
  pine: { solid: [{ cylinder: [0.35, 6] }], far: 520, radius: 0.6 }, broadleaf: { solid: [{ cylinder: [0.45, 4] }], far: 520, radius: 0.8 }, deadTree: { solid: [{ cylinder: [0.4, 4] }], far: 420, radius: 0.7 }, bush: { far: 130, radius: 0.5 }, glowcap: { far: 160, radius: 0.3 },
  cave: { solid: [{ box: [2.4, 4, 5], at: [-5.6, 4, 0] }, { box: [2.4, 4, 5], at: [5.6, 4, 0] }, { box: [7.6, 2, 5], at: [0, 8.4, 0] }, { box: [6, 4, 1], at: [0, 4, -5.6] }], far: 700, radius: 9 },
};
/** Turns a prop into the shapes that stop bodies and arrows. */
export function solidShapes(p: Prop): StaticShape[] {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  return (PROPS[p.kind].solid ?? []).map((b): StaticShape => {
    const [lx, ly, lz] = (b.at ?? [0, 0, 0]).map((v) => v * p.scale), position: Vec3 = { x: p.x + lx * c + lz * s, y: p.y + ly, z: p.z - lx * s + lz * c };
    if ('box' in b) return { kind: 'box', position, half: { x: b.box[0] * p.scale, y: b.box[1] * p.scale, z: b.box[2] * p.scale }, yaw: p.yaw, pitch: b.pitch };
    const halfHeight = (b.cylinder[1] * p.scale) / 2; return { kind: 'cylinder', position: { ...position, y: position.y + halfHeight }, halfHeight, radius: b.cylinder[0] * p.scale };
  });
}
/** A round stone stage made of stacked discs, each low enough to step onto. */
export interface Platform { x: number; z: number; y: number; radius: number; steps: number; rise: number }
export const platformShapes = (p: Platform): StaticShape[] => Array.from({ length: p.steps }, (_, i) => { const h = (p.rise * (i + 1)) / 2 + 1; return { kind: 'cylinder' as const, position: { x: p.x, y: p.y + p.rise * (i + 1) - h, z: p.z }, halfHeight: h, radius: p.radius + (p.steps - 1 - i) * 0.9 }; });
export const platformTop = (p: Platform) => p.y + p.rise * p.steps;

/** Helpers realm files use to lay out their props. Seeded, so a realm is the same every time. */
export class LayoutBuilder {
  readonly props: Prop[] = [];
  readonly random: () => number;
  constructor(readonly land: Heightmap, seed: number, private readonly keepClear: (x: number, z: number) => boolean = () => false) { this.random = seeded(seed); }
  range(a: number, b: number) { return a + (b - a) * this.random(); }
  put(kind: PropKind, x: number, z: number, o: { yaw?: number; scale?: number; sink?: number; tilt?: number; y?: number } = {}) { const scale = o.scale ?? 1; this.props.push({ kind, x, z, y: (o.y ?? this.land.at(x, z)) - (o.sink ?? 0) * scale, yaw: o.yaw ?? 0, scale, tilt: o.tilt }); return this; }
  /** Evenly spaced around a circle, facing the centre. `skip` leaves gaps at given indexes. */
  ring(kind: PropKind, count: number, radius: number, o: { scale?: number; offset?: number; skip?: (i: number) => boolean; out?: boolean; sink?: number; jitter?: number } = {}) {
    for (let i = 0; i < count; i++) { if (o.skip?.(i)) continue; const a = ((i + (o.offset ?? 0)) / count) * Math.PI * 2 + (o.jitter ?? 0) * (this.random() - 0.5), r = radius * (1 + (o.jitter ?? 0) * 0.3 * (this.random() - 0.5)); this.put(kind, Math.sin(a) * r, Math.cos(a) * r, { yaw: a + (o.out ? 0 : Math.PI), scale: o.scale, sink: o.sink }); } return this;
  }
  /** Random places between two radii that are level enough and not too close together. */
  scatter(kind: PropKind, count: number, from: number, to: number, o: { scale?: [number, number]; slope?: number; steep?: number; gap?: number; sink?: number; maxHeight?: number; minHeight?: number; tilt?: number } = {}) {
    const placed: [number, number][] = [], gap = o.gap ?? 0;
    for (let tries = 0; placed.length < count && tries < count * 14; tries++) {
      const a = this.random() * Math.PI * 2, r = Math.sqrt(this.range(from * from, to * to)), x = Math.sin(a) * r, z = Math.cos(a) * r, y = this.land.at(x, z), s = this.land.slope(x, z);
      if (Math.abs(x) > 500 || Math.abs(z) > 500 || s > (o.slope ?? 0.25) || s < (o.steep ?? 0) || y > (o.maxHeight ?? 1e9) || y < (o.minHeight ?? -1e9) || this.keepClear(x, z)) continue;
      if (gap && placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < gap)) continue;
      placed.push([x, z]); this.put(kind, x, z, { yaw: this.random() * Math.PI * 2, scale: this.range(...(o.scale ?? [0.8, 1.3])), sink: o.sink ?? 0.05, tilt: o.tilt ? (this.random() - 0.5) * o.tilt : undefined });
    } return this;
  }
}
