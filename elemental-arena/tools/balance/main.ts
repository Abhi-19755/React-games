// pnpm balance [matches per pairing] [difficulty]: AI against AI, every warrior against every other.
import { WARRIOR_IDS, type Difficulty } from '@ea/config';
import { createWorld, stepWorld, type GameEvent } from '@ea/simulation';

const n = Number(process.argv[2] ?? 30), level = (process.argv[3] ?? 'advanced') as Difficulty, wins: Record<string, number> = {}, played: Record<string, number> = {}, table: Record<string, Record<string, string>> = {}; let ticks = 0, rounds = 0, matches = 0; const seen: Record<string, number> = {}, damage: Record<string, number> = {};
/* totals over all pairings */ const started = performance.now();
for (const a of WARRIOR_IDS) for (const b of WARRIOR_IDS) {
  if (a >= b) continue; let won = 0;
  for (let k = 0; k < n; k++) {
    const flip = k % 2, w = createWorld({ arena: k % 3 === 0 ? 'temple' : k % 3 === 1 ? 'forest' : 'monastery', mode: 'duel', seed: k * 7919 + 13, fighters: [{ warrior: flip ? b : a, name: '', team: 0, bot: level }, { warrior: flip ? a : b, name: '', team: 1, bot: level }] }); let t = 0; const events: GameEvent[] = [];
    while (w.match.phase !== 'matchEnd' && t++ < 60 * 500) events.push(...stepWorld(w, {}));
    for (const e of events) { if (e.type === 'roundEnd') rounds++; if (e.type === 'hit' && e.by >= 0) { const key = `${w.fighters[e.by].warrior} ${e.source}`; damage[key] = (damage[key] ?? 0) + e.damage; } if (['parry', 'perfectDodge', 'reaction', 'guardBreak', 'blocked', 'sudden', 'propBreak'].includes(e.type)) seen[e.type] = (seen[e.type] ?? 0) + 1; }
    const winner = w.fighters[w.match.winner]?.warrior; if (winner === a) won++; ticks += t; matches++; if (winner) wins[winner] = (wins[winner] ?? 0) + 1; played[a] = (played[a] ?? 0) + 1; played[b] = (played[b] ?? 0) + 1;
  }
  (table[a] ??= {})[b] = `${Math.round((won / n) * 100)}%`; (table[b] ??= {})[a] = `${Math.round((1 - won / n) * 100)}%`;
}
console.log(table); console.log('win rate', Object.fromEntries(WARRIOR_IDS.map((w) => [w, `${Math.round((wins[w] / played[w]) * 100)}%`]))); console.log(`round ${(ticks / rounds / 60 - 6).toFixed(0)} s of fighting, per match:`, Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, (v / matches).toFixed(1)])), `${((performance.now() - started) * 1000 / ticks).toFixed(0)} microseconds a tick`);
if (process.argv.includes('--moves')) for (const w of WARRIOR_IDS) { const l = Object.entries(damage).filter(([k]) => k.startsWith(w)).sort((p, q) => q[1] - p[1]), sum = l.reduce((s, [, v]) => s + v, 0); console.log(w, l.slice(0, 12).map(([k, v]) => `${k.split(' ')[1]} ${Math.round((v / sum) * 100)}%`).join(', ')); }
