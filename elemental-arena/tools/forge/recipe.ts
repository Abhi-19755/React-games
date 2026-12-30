import type { Build } from './anatomy';
import type { ClipStyle } from './clips';
import type { Bone, Proportions } from './rig';
import type { Sdf, V3 } from './sdf';

/** Surface treatments the client's shader knows how to draw. Stored as material extras in the GLB. */
export type Finish = 'weave' | 'porcelain' | 'metal' | 'stone' | 'cloth' | 'feather' | 'glow' | 'lacquer'
  // Used by the five warriors.
  | 'skin' | 'gold' | 'hair' | 'eye' | 'leather' | 'bone' | 'demon';

export interface Part {
  name: string;
  sdf: Sdf;
  finish: Finish;
  color: V3;
  metalness: number;
  roughness: number;
  emissive?: V3;
  /** Limits which bones may move this part. One bone makes it rigid. */
  bones?: Bone[];
  /** Voxel size in metres. Smaller keeps finer edges. */
  cell?: number;
  /** Share of triangles kept after simplification. */
  keep?: number;
  /** Drops faces buried inside this field, for skin hidden by clothing. */
  under?: Sdf;
  /** A ready-made mesh used instead of sculpting `sdf`. The field is still used for shading. */
  mesh?: { positions: Float32Array; normals: Float32Array; indices: Uint32Array; joints: Uint8Array; weights: Float32Array; uv?: Float32Array };
  /** WebP image: colour, with fine relief in the alpha channel. Needs `mesh.uv`. */
  texture?: Uint8Array;
  /** Bone weights for a point, for parts that must move exactly like the body under them. */
  weigh?: (x: number, y: number, z: number) => [number, number][];
  /** Multiplies `color` per vertex. */
  tint?: (x: number, y: number, z: number, n: V3) => V3;
}
export interface Recipe { id: string; proportions: Proportions; build: Build; style: ClipStyle; parts: Part[]; /** Field used to hide faces buried under the skin. */ skin: Sdf }

/** sRGB hex to linear, because glTF colour factors are linear. */
export const rgb = (hex: string): V3 => [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}) as V3;
