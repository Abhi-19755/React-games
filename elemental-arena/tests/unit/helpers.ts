import type { ArenaId, WarriorId } from '@ea/config';
import { BTN, createWorld, NO_INPUT, stepWorld, type GameEvent, type Input, type World } from '@ea/simulation';

/** Two people on the floor, `gap` metres apart and facing each other, with the match already running. */
export function duel(a: WarriorId, b: WarriorId, gap = 1.1, arena: ArenaId = 'temple', seed = 7): World {
  const w = createWorld({ arena, mode: 'duel', seed, fighters: [{ warrior: a, name: 'A', team: 0 }, { warrior: b, name: 'B', team: 1 }] });
  w.match.phase = 'fight'; const [p, q] = w.fighters; Object.assign(p, { x: 0, z: gap / 2, yaw: Math.PI, energy: 100 }); Object.assign(q, { x: 0, z: -gap / 2, yaw: 0, energy: 100 }); return w;
}
export interface Script { [tick: number]: Partial<Input> }
/** Runs the world with scripted input. A script entry lasts until the next one for buttons held, or one tick for `tap`. */
export function run(w: World, ticks: number, input: (t: number, id: number) => Partial<Input> = () => ({})): GameEvent[] {
  const all: GameEvent[] = []; for (let t = 0; t < ticks; t++) all.push(...stepWorld(w, Object.fromEntries(w.fighters.map((f) => [f.id, { ...NO_INPUT, seq: w.tick + 1, yaw: f.yaw, lock: f.id === 0 ? 1 : 0, ...input(t, f.id) }])))); return all;
}
export const tap = (id: number, at: number, button: keyof typeof BTN, hold = 1) => (t: number, who: number): Partial<Input> => (who === id && t >= at && t < at + hold ? { buttons: BTN[button] } : {});
export const both = (...f: ((t: number, id: number) => Partial<Input>)[]) => (t: number, id: number): Partial<Input> => f.reduce((o, g) => { const n = g(t, id); return { ...o, ...n, buttons: (o.buttons ?? 0) | (n.buttons ?? 0) }; }, {} as Partial<Input>);
export const only = <T extends GameEvent['type']>(e: GameEvent[], type: T) => e.filter((x): x is Extract<GameEvent, { type: T }> => x.type === type);
