import type { MoveKey, WarriorId } from './types';
import data from './strikePaths.json';

/** Written by the forge from the animations themselves: where the striking limb is on every tick it can hit. */
export interface StrikePath { from: number; rows: number[][] }
export const STRIKES = data.strikes as unknown as Record<WarriorId, Record<MoveKey, StrikePath>>;
/** Hand position when each ability is released, in the warrior's own space: right hand then left. */
export const HANDS = data.hands as Record<WarriorId, number[][]>;
