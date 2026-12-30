import type { WarriorId } from '@ea/config';
import { seeded } from '@ea/shared';
import type { Heightmap } from './terrain';

export type PropKind =
  | 'pillar' | 'brokenPillar' | 'glyphPillar' | 'shrine' | 'greatTemple' | 'gateway' | 'arcade' | 'stand' | 'stairs' | 'lamp' | 'brazier' | 'banner' | 'urn' | 'slab'
  | 'rock' | 'boulder' | 'spire' | 'crystal' | 'pine' | 'broadleaf' | 'deadTree' | 'bush' | 'glowcap' | 'cave'
  | 'pagoda' | 'bamboo' | 'ancient' | 'islet' | 'portal' | 'bridge' | 'icicles' | `statue_${WarriorId}`;
export interface Prop { kind: PropKind; x: number; y: number; z: number; yaw: number; scale: number; tilt?: number }
interface PropInfo { /** Beyond this many metres it is not drawn. */ far: number; radius: number }
export const PROPS: Record<PropKind, PropInfo> = {
  pillar: { far: 420, radius: 1 }, brokenPillar: { far: 260, radius: 1 }, glyphPillar: { far: 420, radius: 1.1 }, shrine: { far: 700, radius: 4.6 }, greatTemple: { far: 1200, radius: 17 }, gateway: { far: 700, radius: 5 }, arcade: { far: 800, radius: 5.4 }, stand: { far: 900, radius: 11 }, stairs: { far: 500, radius: 9 }, lamp: { far: 260, radius: 0.5 }, brazier: { far: 320, radius: 0.9 }, banner: { far: 360, radius: 0.4 }, urn: { far: 150, radius: 0.5 }, slab: { far: 200, radius: 1.7 },
  rock: { far: 240, radius: 1.1 }, boulder: { far: 520, radius: 3 }, spire: { far: 1200, radius: 3.4 }, crystal: { far: 320, radius: 0.8 }, pine: { far: 520, radius: 0.6 }, broadleaf: { far: 520, radius: 0.8 }, deadTree: { far: 420, radius: 0.7 }, bush: { far: 130, radius: 0.5 }, glowcap: { far: 160, radius: 0.3 }, cave: { far: 700, radius: 9 },
  pagoda: { far: 900, radius: 8 }, bamboo: { far: 260, radius: 1.6 }, ancient: { far: 900, radius: 9 }, islet: { far: 1400, radius: 12 }, portal: { far: 900, radius: 5 }, bridge: { far: 500, radius: 9 }, icicles: { far: 260, radius: 2 },
  statue_agni: { far: 800, radius: 5 }, statue_varuna: { far: 800, radius: 5 }, statue_prithvi: { far: 800, radius: 5 }, statue_vayu: { far: 800, radius: 5 }, statue_vidyut: { far: 800, radius: 5 },
};
/** Helpers realm files use to lay out their props. Seeded, so a realm is the same every time. */
export class LayoutBuilder {
  readonly props: Prop[] = [];
  readonly random: () => number;
  constructor(readonly land: Heightmap, seed: number, private readonly keepClear: (x: number, z: number) => boolean = () => false) { this.random = seeded(seed); }
  range(a: number, b: number) { return a + (b - a) * this.random(); }
  put(kind: PropKind, x: number, z: number, o: { yaw?: number; scale?: number; sink?: number; tilt?: number; y?: number } = {}) { const scale = o.scale ?? 1; this.props.push({ kind, x, z, y: (o.y ?? this.land.at(x, z)) - (o.sink ?? 0) * scale, yaw: o.yaw ?? 0, scale, tilt: o.tilt }); return this; }
  /** Cliffs on both sides of a waterfall and behind its lip, so the water has somewhere to come from. */
  cliff(f: { x: number; z: number; yaw: number; width: number; height: number; top: number }) {
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), k = f.height / 13, at = (u: number, v: number, scale: number, y: number) => this.props.push({ kind: 'spire', x: f.x + c * u + s * v, z: f.z - s * u + c * v, y, yaw: u * 1.7 + f.yaw, scale });
    const foot = f.top - f.height; at(-f.width * 0.5 - 3.4 * k, -1.2 * k, k * 0.98, foot - 2 * k); at(f.width * 0.5 + 3.4 * k, -1.2 * k, k * 1.04, foot - 2 * k); at(-f.width * 0.26, -5.6 * k, k * 1.02, foot - 3 * k); at(f.width * 0.28, -5.8 * k, k * 1.08, foot - 3 * k); at(0, -6.4 * k, k * 0.96, foot - 2.4 * k); return this;
  }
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
