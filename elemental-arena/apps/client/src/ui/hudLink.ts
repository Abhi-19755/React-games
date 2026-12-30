import type { GameEvent, World } from '@ea/simulation';
import type { Camera } from 'three';
import type { FighterView } from '../game/characters/FighterView';

/** The interface plugs itself in here, so the frame loop can talk to it without going through React. */
export interface HudLink { events(e: readonly GameEvent[], w: World, me: number): void; frame(w: World, me: number, lock: number, camera: Camera, width: number, height: number, views: ReadonlyMap<number, FighterView>, pad: boolean): void }
const quiet: HudLink = { events: () => undefined, frame: () => undefined };
export const hud: HudLink & { attach(h: HudLink): () => void } = { ...quiet, attach(h) { hud.events = h.events; hud.frame = h.frame; return () => { hud.events = quiet.events; hud.frame = quiet.frame; }; } };
