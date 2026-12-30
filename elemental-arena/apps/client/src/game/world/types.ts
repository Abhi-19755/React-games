import type { ArenaId } from '@ea/config';
import type { LayoutBuilder } from './layout';
import type { TerrainShape } from './terrain';

export type WeatherKind = 'clear' | 'snow' | 'embers' | 'petals' | 'spores' | 'mist';
export interface Palette {
  /** Sky from zenith to horizon, sunlit cloud and cloud shadow. */
  zenith: string; horizon: string; cloud: string; cloudShade: string; cloudCover: number; stars: number; /** Strength of the northern lights. */ aurora?: number;
  sun: string; sunPower: number; ambientSky: string; ambientGround: string; ambient: number; fog: string; fogDensity: number; /** Extra fog that pools in low ground. */ groundFog: number;
  exposure: number; saturation: number; contrast: number; moon?: boolean;
}
export interface GroundLook { grass: string; dry: string; soil: string; rock: string; rockDark: string; snowLine: number; /** Paved area radius, and the glow in its seams. */ paved: number; accent: string; grassAmount: number; lava?: boolean }
/** Everything about how an arena looks. How it plays is in @ea/config. */
export interface ArenaScene {
  id: ArenaId; terrain: TerrainShape; /** Direction of the sun or moon. */ sun: [number, number, number]; palette: Palette; ground: GroundLook; weather: WeatherKind; wind: number;
  stone: string; trim: string; leaf: string; accent: string; moss: number; gild: number; snowy?: number;
  /** The fighting floor: radius of the slab, and which face it wears. */
  stage: { radius: number; steps: number; rise: number; face: 'stone' | 'ice' | 'ash' | 'marble' | 'moss'; five?: boolean };
  water?: { level: number; color: string; deep: string; kind: 'water' | 'lava' }; falls?: { x: number; z: number; yaw: number; width: number; height: number; top: number; frozen?: boolean }[];
  clouds: { count: number; opacity: number; low?: boolean }; /** Colour of the fires. */ flame?: string; eruption?: { x: number; y: number; z: number };
  /** Root note in Hz and scale steps in semitones, for the music. */
  music: { root: number; scale: number[]; pace: number };
  layout(b: LayoutBuilder): void;
}
