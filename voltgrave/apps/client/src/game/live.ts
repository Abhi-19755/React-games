import type { ArenaId, CombatState, MatchPhase } from '@voltgrave/shared';

export interface LiveMatch { phase: MatchPhase; time: number; round: number; wins: [number, number]; timeLeft: number; roundWinner: number | null; byClock: boolean; clock: boolean; needed: number }
/** The two fighters' combat state and the referee's view, replaced every frame. The HUD reads it directly, so bars move without React. */
export const live: { you: CombatState | null; foe: CombatState | null; match: LiveMatch | null; knockout: 0 | 1 | null; loading: boolean; notice: string; /** The arena that has finished loading. */ arena: ArenaId | null } = { you: null, foe: null, match: null, knockout: null, loading: false, notice: '', arena: null };
