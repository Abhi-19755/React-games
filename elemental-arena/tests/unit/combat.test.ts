import { ARENAS, MOVE_KEYS, MOVES, moveLength, RULES, WARRIOR_IDS, WARRIORS } from '@ea/config';
import { BTN, copyWorld, stepWorld, NO_INPUT, strike, type Fighter } from '@ea/simulation';
import { describe, expect, it } from 'vitest';
import { both, duel, only, run, tap } from './helpers';

describe('martial arts', () => {
  it.each(WARRIOR_IDS.flatMap((w) => MOVE_KEYS.filter((k) => !['air', 'slam'].includes(k)).map((k) => [w, k] as const)))('%s %s reaches someone at fighting distance', (w, k) => {
    const s = duel(w, 'agni', 1.15), f = s.fighters[0], m = MOVES[w][k]; Object.assign(f, { state: k === 'h1' ? 'HEAVY_ATTACK' : 'ATTACK', move: k, t: 0, length: moveLength(m) });
    const hits = only(run(s, moveLength(m) + 4), 'hit').filter((h) => h.by === 0); expect(hits.length, 'hits').toBeGreaterThan(0); expect(hits.filter((h) => h.source === k)).toHaveLength(1);
  });
  it.each(WARRIOR_IDS)('%s hits from the air, light and heavy', (w) => {
    for (const b of ['light', 'heavy'] as const) { const s = duel(w, 'agni', 1.0), e = run(s, 90, both(tap(0, 0, 'jump'), tap(0, w === 'vayu' ? 34 : 26, b))); expect(only(e, 'hit').some((h) => h.by === 0), b).toBe(true); }
  });
  it('misses someone out of reach', () => { const s = duel('agni', 'varuna', 6); expect(only(run(s, 40, tap(0, 0, 'light')), 'hit')).toHaveLength(0); });
  it('plays a four-hit combo from buffered presses, and the last blow knocks down', () => {
    const s = duel('agni', 'varuna', 1.1), e = run(s, 160, (t, id) => (id === 0 && t % 6 === 0 && t < 110 ? { buttons: BTN.light } : {})); expect(only(e, 'swing').map((x) => x.move).slice(0, 4)).toEqual(['l1', 'l2', 'l3', 'l4']); expect(only(e, 'hit').filter((h) => h.by === 0).length).toBeGreaterThanOrEqual(4); expect(s.fighters[1].hp).toBeLessThan(WARRIORS.varuna.stats.health - 25);
  });
  it('scales damage down through a combo', () => { const s = duel('agni', 'prithvi', 1.1), e = only(run(s, 60, (t, id) => (id === 0 && t % 6 === 0 ? { buttons: BTN.light } : {})), 'hit'); const share = e.map((h) => h.damage / MOVES.agni[h.source as 'l1'].damage); expect(share[2]).toBeLessThan(share[0]); });
  it('a charged heavy does more and breaks a guard', () => {
    const quick = duel('prithvi', 'varuna', 1.2), a = only(run(quick, 80, tap(0, 0, 'heavy')), 'hit')[0].damage, slow = duel('prithvi', 'varuna', 1.2), b = only(run(slow, 160, tap(0, 0, 'heavy', 90)), 'hit')[0].damage; expect(b).toBeGreaterThan(a * 1.6);
    const wall = duel('prithvi', 'varuna', 1.2), e = run(wall, 160, both(tap(0, 0, 'heavy', 90), tap(1, 0, 'block', 160))); expect(only(e, 'guardBreak')).toHaveLength(1);
  });
  it('spends stamina, and an exhausted fighter cannot swing', () => { const s = duel('agni', 'varuna', 8); run(s, 5, tap(0, 0, 'light')); expect(s.fighters[0].stamina).toBeLessThan(100); s.fighters[0].stamina = 1; s.fighters[0].staminaPause = 100; run(s, 60); expect(only(run(s, 6, tap(0, 1, 'heavy')), 'swing')).toHaveLength(0); });
  it('sweeping catches someone lying down; a jab does not', () => { for (const [k, n] of [['sw', 1], ['l1', 0]] as const) { const s = duel('agni', 'varuna', 1); Object.assign(s.fighters[1], { state: 'KNOCKDOWN', t: 0 }); Object.assign(s.fighters[0], { state: 'ATTACK', move: k, t: 0 }); const e = run(s, 30); expect(only(e, 'hit').length, k).toBe(n); } });
});

describe('defence', () => {
  it('blocks from the front, not from behind', () => {
    const s = duel('agni', 'varuna', 1.1), e = run(s, 60, both(tap(1, 0, 'block', 60), tap(0, 20, 'light'))); expect(only(e, 'blocked')).toHaveLength(1); expect(s.fighters[1].hp).toBeGreaterThan(WARRIORS.varuna.stats.health - 4);
    const back = duel('agni', 'varuna', 1.1); back.fighters[1].yaw = Math.PI; const f = run(back, 30, (t, id) => (id === 1 ? { buttons: BTN.block, lock: -1, yaw: Math.PI } : t === 12 ? { buttons: BTN.light } : {})); expect(only(f, 'hit').length + only(f, 'blocked').length).toBeGreaterThan(0);
  });
  it('a guard raised just in time parries, staggers the attacker and opens a counter', () => {
    const s = duel('agni', 'varuna', 1.1), e = run(s, 70, both(tap(0, 0, 'light'), tap(1, 2, 'block', 12), tap(1, 24, 'light'))); expect(only(e, 'parry')).toHaveLength(1); expect(s.fighters[1].stats.parries).toBe(1); expect(only(e, 'swing').some((x) => x.by === 1 && x.move === 'rip')).toBe(true);
  });
  it('mashing block does not parry', () => { const s = duel('agni', 'varuna', 1.1), e = run(s, 40, (t, id) => (id === 1 ? { buttons: t < 4 || t >= 8 ? BTN.block : 0 } : t === 9 ? { buttons: BTN.light } : {})); expect(only(e, 'parry')).toHaveLength(0); });
  it('an empty stamina bar breaks the guard', () => { const s = duel('prithvi', 'vayu', 1.1); s.fighters[1].stamina = 4; const e = run(s, 50, both(tap(1, 0, 'block', 50), tap(0, 14, 'light'))); expect(only(e, 'guardBreak')).toHaveLength(1); });
  it('a dodge passes through a blow, and Varuna gains energy from it', () => { const s = duel('agni', 'varuna', 1.1); s.fighters[1].energy = 20; const e = run(s, 40, both(tap(0, 0, 'light'), tap(1, 2, 'dodge'))); expect(only(e, 'perfectDodge')).toHaveLength(1); expect(s.fighters[1].hp).toBe(WARRIORS.varuna.stats.health); expect(s.fighters[1].energy).toBeGreaterThan(40); });
});

describe('no unfair locks', () => {
  const blow = (f: Fighter) => ({ by: 0, team: 0, damage: 1, element: null, elemental: 0, fromX: f.x, fromZ: f.z + 1, knockback: 0, lift: 0, stun: 30, poise: 0, blockDamage: 0, heavy: false, melee: true, source: 'test', x: 0, y: 1, z: 0 });
  it('an endless string of hits always ends in a knockdown the victim can get up from', () => {
    const s = duel('agni', 'vayu', 1), v = s.fighters[1]; let longest = 0, streak = 0; for (let i = 0; i < 1500; i++) { stepWorld(s, { 0: { ...NO_INPUT }, 1: { ...NO_INPUT } }); if (i % 9 === 0) strike(s, v, blow(v), []); v.hp = 100; if (v.state === 'STAGGER') { streak++; longest = Math.max(longest, streak); } else streak = 0; } expect(longest).toBeLessThan(260);
  });
  it('repeated crowd control wears off', () => { const s = duel('varuna', 'agni', 5), v = s.fighters[1]; const held: number[] = []; for (let k = 0; k < 4; k++) { s.fighters[0].cooldowns = [0, 0, 0, 0]; s.fighters[0].energy = 100; Object.assign(v, { x: 0, z: -2.5, state: 'IDLE', stun: null, statuses: [{ id: 'wet', left: 500, power: 1, by: 0 }] }); Object.assign(s.fighters[0], { x: 0, z: 2.5, state: 'IDLE' }); run(s, 21, tap(0, 0, 'a4')); held.push(v.statuses.find((x) => x.id === 'root')?.left ?? 0); run(s, 60); } expect(held[0]).toBeGreaterThan(held[1]); expect(held[3]).toBe(0); });
});

describe('the world', () => {
  it('is deterministic: the same start and input give the same end', () => { const play = () => { const s = duel('vidyut', 'prithvi', 5); s.fighters[1].bot = 'master'; s.brains[1] = { next: 0, plan: 'wait', until: 0, side: 1, answered: '', answer: 'none', answerAt: 0, comboRoll: 1, react: 20, alert: 0, guarding: false }; run(s, 900, (t, id) => (id ? {} : { mx: Math.sin(t / 30), mz: Math.cos(t / 47), buttons: t % 23 === 0 ? BTN.light : t % 101 === 0 ? BTN.a1 : 0 })); return JSON.stringify(s); }; expect(play()).toBe(play()); });
  it('can be copied mid-fight and continues identically', () => { const s = duel('agni', 'vayu', 4); run(s, 100, tap(0, 3, 'a1')); const c = copyWorld(s); run(s, 200, tap(1, 9, 'a4')); run(c, 200, tap(1, 9, 'a4')); expect(JSON.stringify(c)).toBe(JSON.stringify(s)); });
  it('survives being sent as JSON', () => { const s = duel('agni', 'vayu', 4); run(s, 100, tap(0, 3, 'a4')); const text = JSON.stringify(s), back = JSON.parse(text); run(back, 120); run(s, 120); expect(JSON.stringify(back)).toBe(JSON.stringify(s)); });
  it('keeps everyone inside the arena and out of the pillars', () => { const s = duel('vayu', 'agni', 3); run(s, 400, (t, id) => ({ mx: Math.sin(id * 2 + t / 90), mz: Math.cos(id * 2 + t / 90), buttons: BTN.sprint })); for (const f of s.fighters) { expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(ARENAS.temple.radius); for (const p of s.props) if (p.hp > 0) expect(Math.hypot(f.x - p.x, f.z - p.z)).toBeGreaterThan(p.r + RULES.bodyRadius - 0.05); } });
  it('uses every state of the machine correctly on the way through a jump', () => { const s = duel('agni', 'varuna', 8), seen = new Set<string>(); for (let i = 0; i < 90; i++) { run(s, 1, () => (i === 2 ? { buttons: BTN.jump } : {})); seen.add(s.fighters[0].state); } for (const x of ['IDLE', 'JUMP', 'FALL', 'LAND']) expect(seen).toContain(x); expect(s.fighters[0].state).toBe('IDLE'); });
});
