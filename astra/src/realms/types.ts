import type { RealmId, Vec3 } from '../data/types';
import type { LayoutBuilder, Platform } from '../world/propLayout';
import type { TerrainShape } from '../world/TerrainGenerator';

export type WeatherKind = 'clear' | 'rain' | 'storm' | 'snow' | 'embers' | 'petals' | 'spores' | 'mist';
export interface Palette {
  /** Sky from zenith to horizon, sunlit cloud and cloud shadow. */
  zenith: string; horizon: string; cloud: string; cloudShade: string; cloudCover: number; stars: number;
  sun: string; sunPower: number; ambientSky: string; ambientGround: string; ambient: number; fog: string; fogDensity: number; /** Extra fog that pools in low ground. */ groundFog: number;
  exposure: number; saturation: number; contrast: number;
}
export interface GroundLook { grass: string; dry: string; soil: string; rock: string; rockDark: string; snowLine: number; /** Paved area radius, and the glow in its seams. */ paved: number; accent: string; grassAmount: number; lava?: boolean }
export interface RealmDefinition {
  id: RealmId; name: string; native: string; subtitle: string; story: string; terrain: TerrainShape; platforms: Platform[]; palette: Palette; ground: GroundLook;
  /** Hour of the day the realm starts at, and how many game hours pass each real minute. */
  hour: number; timeRate: number; weather: WeatherKind; storms: number; stone: string; trim: string; leaf: string; accent: string;
  water?: { level: number; color: string; deep: string; kind: 'water' | 'lava' }; falls?: { x: number; z: number; yaw: number; width: number; height: number; top: number }[];
  /** Root note in Hz and scale steps in semitones, for the music. */
  music: { root: number; scale: number[]; pace: number };
  spawn: Vec3; spawnYaw: number; layout(b: LayoutBuilder): void;
}
