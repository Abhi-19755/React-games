import { DIFFICULTIES, MATCH, WARRIOR_IDS, type Difficulty, type WarriorId } from '@ea/config';
import { createWorld, stepWorld, type GameEvent, type World } from '@ea/simulation';
import { describe, expect, it } from 'vitest';
import { duel, only, run } from './helpers';

export function fight(a: WarriorId, b: WarriorId, la: Difficulty, lb: Difficulty, seed: number): { w: World; events: GameEvent[] } {
  const w = createWorld({ arena: 'temple', mode: 'duel', seed, fighters: [{ warrior: a, name: 'A', team: 0, bot: la }, { warrior: b, name: 'B', team: 1, bot: lb }] }), events: GameEvent[] = []; for (let i = 0; i < 60 * 400 && w.match.phase !== 'matchEnd'; i++) events.push(...stepWorld(w, {})); return { w, events };
}
describe('a match', () => {
  it('runs intro, rounds and result, first to two', () => { const { w, events } = fight('agni', 'varuna', 'advanced', 'advanced', 3); expect(w.match.phase).toBe('matchEnd'); expect(Math.max(w.match.wins[0], w.match.wins[1])).toBe(MATCH.rounds); expect(only(events, 'matchEnd')).toHaveLength(1); expect(only(events, 'roundEnd').length).toBe(w.match.wins[0] + w.match.wins[1]); });
  it('goes to the healthier fighter when time runs out', () => { const s = duel('agni', 'varuna', 8); s.match.clock = 3; s.fighters[1].hp = 50; const e = run(s, 5); expect(only(e, 'roundEnd')[0]).toMatchObject({ winner: 0, time: true }); });
  it('goes to sudden death when nothing separates them, and that always ends', () => { const s = duel('agni', 'agni', 8); s.match.clock = 3; const e = run(s, 60 * 60); expect(only(e, 'sudden').length).toBeGreaterThan(0); expect(only(e, 'roundEnd').length).toBeGreaterThan(0); });
  it('puts broken pillars back for the next round', () => { const s = duel('agni', 'varuna', 8); s.props[0].hp = 0; s.fighters[1].hp = 0; s.fighters[1].state = 'DEAD'; run(s, MATCH.roundEnd + 5); expect(s.match.round).toBe(2); expect(s.props[0].hp).toBeGreaterThan(0); });
  it('survival sends the next opponent', () => { const w = createWorld({ arena: 'temple', mode: 'survival', seed: 1, fighters: [{ warrior: 'agni', name: 'A', team: 0 }, { warrior: 'vayu', name: 'B', team: 1, bot: 'beginner' }] }); w.match.phase = 'fight'; w.fighters[1].hp = 0; w.fighters[1].state = 'DEAD'; const e = run(w, 130); expect(only(e, 'wave')[0].wave).toBe(2); expect(w.fighters[1].state).not.toBe('DEAD'); });
  it('a brawl of eight finishes with a winner', () => { const w = createWorld({ arena: 'forest', mode: 'brawl', seconds: 60, seed: 5, fighters: Array.from({ length: 8 }, (_, i) => ({ warrior: WARRIOR_IDS[i % 5], name: `${i}`, team: i, bot: 'advanced' as const })) }); for (let i = 0; i < 60 * 200 && w.match.phase !== 'matchEnd'; i++) stepWorld(w, {}); expect(w.match.phase).toBe('matchEnd'); expect(Object.values(w.match.wins).reduce((a, b) => a + b, 0)).toBeGreaterThan(1); });
});
describe('opponents', () => {
  it('each level beats the one two below it', () => { for (let i = 2; i < DIFFICULTIES.length; i++) { let won = 0; for (let k = 0; k < 10; k++) { const a = WARRIOR_IDS[k % 5]; won += fight(a, a, DIFFICULTIES[i], DIFFICULTIES[i - 2], k + 11).w.match.winner === 0 ? 1 : 0; } expect(won, DIFFICULTIES[i]).toBeGreaterThanOrEqual(7); } });
  it('use the whole of their art', () => { for (const w of WARRIOR_IDS) { const casts = new Set<number>(), moves = new Set<string>(); let parries = 0; for (let k = 0; k < 4; k++) { const { events } = fight(w, 'agni', 'master', 'master', k + 40); for (const e of events) { if (e.type === 'cast' && e.by === 0) casts.add(e.slot); if (e.type === 'swing' && e.by === 0) moves.add(e.move); if (e.type === 'parry') parries++; } } expect(casts.size, `${w} casts`).toBeGreaterThanOrEqual(4); expect(moves.size, `${w} moves`).toBeGreaterThanOrEqual(6); expect(parries).toBeGreaterThan(0); } });
});
