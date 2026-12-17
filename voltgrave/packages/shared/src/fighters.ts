import { MOVES } from './moves';
import type { FighterDefinition, FighterId } from './types';

/** Adding a fighter: one entry here, one recipe in tools/fighter-forge (or any GLB with the same clip names). */
export const FIGHTERS: Record<FighterId, FighterDefinition> = {
  kiln: {
    id: 'kiln', name: 'Kiln', epithet: 'The Mended Duelist',
    blurb: 'A porcelain automaton shattered in her first war and rejoined with molten gold. Balanced, exact, hard to rattle.',
    accent: '#ffc36b', model: 'models/kiln.glb',
    combat: { health: 104, power: 1.02, specialCooldown: 5 }, moves: MOVES.kiln,
    movement: { walkSpeed: 2.3, runSpeed: 6.0, acceleration: 34, deceleration: 40, turnRate: 13, jumpSpeed: 7.8, airControl: 0.45 },
    body: { radius: 0.34, height: 1.84 },
  },
  dolmen: {
    id: 'dolmen', name: 'Dolmen', epithet: 'Warden of the Ninth Stone',
    blurb: 'A standing stone that got tired of standing. Slow to start, slower to stop, and nothing on the roof outweighs him.',
    accent: '#4fe3c1', model: 'models/dolmen.glb',
    combat: { health: 116, power: 1.0, specialCooldown: 6.5 }, moves: MOVES.dolmen,
    movement: { walkSpeed: 1.9, runSpeed: 4.8, acceleration: 19, deceleration: 24, turnRate: 8, jumpSpeed: 6.6, airControl: 0.28 },
    body: { radius: 0.46, height: 2.05 },
  },
  quillon: {
    id: 'quillon', name: 'Quillon', epithet: 'The Flightless Comet',
    blurb: 'Courier turned kickboxer under a blade-tall casque. She never learned to fly, so she learned to never touch down.',
    accent: '#ff6a3d', model: 'models/quillon.glb',
    combat: { health: 92, power: 0.97, specialCooldown: 4 }, moves: MOVES.quillon,
    movement: { walkSpeed: 2.5, runSpeed: 7.1, acceleration: 46, deceleration: 48, turnRate: 17, jumpSpeed: 8.9, airControl: 0.62 },
    body: { radius: 0.31, height: 1.8 },
  },
  voltgrave: {
    id: 'voltgrave', name: 'Voltgrave', epithet: "The Storm's Undertaker",
    blurb: 'He buries lightning for a living. Every storm he puts in the ground makes the next one worse, and he has never once been asked to stop.',
    accent: '#b79bff', model: 'models/voltgrave.glb',
    combat: { health: 108, power: 1.05, specialCooldown: 6 }, moves: MOVES.voltgrave,
    movement: { walkSpeed: 2.1, runSpeed: 5.4, acceleration: 26, deceleration: 32, turnRate: 10, jumpSpeed: 7.4, airControl: 0.4 },
    body: { radius: 0.38, height: 2.1 },
  },
};
/** The starting cast. Voltgrave joins once someone has finished the story. */
export const FIGHTER_ORDER: FighterId[] = ['kiln', 'dolmen', 'quillon'];
