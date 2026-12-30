import { stepTornados } from './abilities';
import { think } from './ai';
import { stepFighter, type Rewind } from './fighter';
import { stepMatch } from './match';
import { stepShots } from './shots';
import { separate } from './space';
import { stepStrikes } from './strikes';
import { NO_INPUT, type GameEvent, type Input, type World } from './types';
import { stepZones } from './zones';

const PRESENT: Rewind = () => null;
/**
 * Advances everything by one sixtieth of a second. The same world and the same inputs always give the same result.
 * `rewind` lets the server test an attack against where its victim was on the attacker's screen.
 */
export function stepWorld(w: World, inputs: Readonly<Record<number, Input>>, rewind: Rewind = PRESENT): GameEvent[] {
  const out: GameEvent[] = []; w.tick++; const live = w.match.phase === 'fight';
  const orders = w.fighters.map((f) => (!live ? { ...NO_INPUT, seq: inputs[f.id]?.seq ?? f.input.seq, yaw: f.yaw } : f.bot ? think(w, f) : inputs[f.id] ?? { ...f.input }));
  w.fighters.forEach((f, i) => stepFighter(w, f, orders[i], rewind, out)); separate(w);
  stepShots(w, rewind, out); stepTornados(w, out); stepZones(w, out); stepStrikes(w, out);
  for (const b of w.walls) { b.age++; if (b.charged > 0) b.charged--; } const gone = w.walls.filter((b) => b.age >= b.life); for (const b of gone) out.push({ type: 'wall', id: b.id, what: 'break', x: b.x, z: b.z, yaw: b.yaw }); if (gone.length) w.walls = w.walls.filter((b) => b.age < b.life);
  stepMatch(w, out); return out;
}
/** A fighter's numbers that change with every input, for comparing a prediction with the truth. */
export const copyWorld = (w: World): World => structuredClone(w);
