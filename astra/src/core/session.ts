import type { CinematicCamera } from '../camera/CinematicCamera';
import type { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import type { CharacterView } from '../characters/CharacterView';
import type { EffectsDirector } from '../effects/EffectsDirector';
import type { Camera } from 'three';
import type { WeatherSystem } from '../world/WeatherSystem';
import type { GameEngine } from './GameEngine';
import { InputManager } from './InputManager';

export interface Session { game: GameEngine; weather: WeatherSystem; views: Map<number, CharacterView>; effects: EffectsDirector; orbit: ThirdPersonCamera; scenes: CinematicCamera; camera: Camera }
/** The running fight, for the HUD and for tests. The HUD reads it every frame without going through React. */
export const live: { session: Session | null } = { session: null };
export const input = new InputManager();
