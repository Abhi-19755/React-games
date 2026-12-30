import { ARENAS, REACTIONS, WARRIOR_IDS, WARRIORS, type Element } from '@ea/config';
import { addZone, BTN, has, NO_INPUT, stepWorld } from '@ea/simulation';
import { describe, expect, it } from 'vitest';
import { both, duel, only, run, tap } from './helpers';

const SLOTS = ['a1', 'a2', 'a3', 'a4', 'ult'] as const;
const lost = (s: ReturnType<typeof duel>, id = 1) => WARRIORS[s.fighters[id].warrior].stats.health - s.fighters[id].hp;
describe('every ability', () => {
  it.each(WARRIOR_IDS.flatMap((w) => SLOTS.map((s) => [w, s] as const)))('%s %s can be used, costs what it says and leaves the fighter free again', (w, slot) => {
    const s = duel(w, 'agni', 3); s.fighters[0].ult = 100; const i = SLOTS.indexOf(slot), a = i === 4 ? WARRIORS[w].ultimate : WARRIORS[w].abilities[i], e = run(s, a.length + 40, tap(0, 0, slot)); expect(only(e, 'cast')).toHaveLength(1); expect(only(e, 'release').length + only(e, 'parry').length).toBe(1); if (i === 4) expect(s.fighters[0].ult).toBeLessThan(40); else expect(s.fighters[0].cooldowns[i]).toBeGreaterThan(0); expect(['IDLE', 'LAND', 'FALL']).toContain(s.fighters[0].state);
  });
  it('cannot be used without energy or while cooling down', () => { const s = duel('agni', 'varuna', 5); s.fighters[0].energy = 5; expect(only(run(s, 20, tap(0, 0, 'a1')), 'cast')).toHaveLength(0); s.fighters[0].energy = 100; expect(only(run(s, 60, both(tap(0, 0, 'a1'), tap(0, 50, 'a1'))), 'cast')).toHaveLength(1); });
  it.each([['agni', 'a1', 6], ['agni', 'a2', 3], ['agni', 'a3', 1.6], ['agni', 'a4', 3.6], ['varuna', 'a1', 6], ['varuna', 'a3', 6], ['varuna', 'a4', 5], ['prithvi', 'a1', 7], ['prithvi', 'a3', 4], ['vayu', 'a1', 7], ['vayu', 'a3', 5], ['vayu', 'a4', 1.4], ['vidyut', 'a1', 9], ['vidyut', 'a3', 5]] as const)('%s %s hurts an enemy %s m away', (w, slot, gap) => { const s = duel(w, 'agni', gap); run(s, 130, tap(0, 0, slot)); expect(lost(s)).toBeGreaterThan(2); });
  it.each(WARRIOR_IDS)('%s ultimate hurts someone who stands still, and can be walked out of', (w) => {
    const still = duel(w, 'agni', 6); still.fighters[0].ult = 100; run(still, 420, tap(0, 0, 'ult')); expect(lost(still)).toBeGreaterThan(28);
    const moving = duel(w, 'vayu', 6); moving.fighters[0].ult = 100; run(moving, 420, (t, id) => (id === 0 ? (t === 0 ? { buttons: BTN.ult } : {}) : t > 24 ? { mx: Math.sin(t / 70), mz: Math.cos(t / 70) * -1, buttons: BTN.sprint | (t % 34 === 0 ? BTN.dodge : 0), lock: -1 } : {})); expect(lost(moving)).toBeLessThan(lost(still));
  });
  it('heat empowers a fireball', () => { const cold = duel('agni', 'varuna', 6), hot = duel('agni', 'varuna', 6); hot.fighters[0].spirit = 5; hot.fighters[0].spiritLeft = 300; const a = only(run(cold, 60, tap(0, 0, 'a1')), 'hit')[0].damage, b = only(run(hot, 60, tap(0, 0, 'a1')), 'hit')[0].damage; expect(b).toBeGreaterThan(a * 1.3); expect(hot.fighters[0].spirit).toBeLessThan(3); });
  it('Tidal Shield absorbs a limited amount', () => { const s = duel('agni', 'varuna', 1.1); run(s, 30, tap(1, 0, 'a2')); expect(has(s.fighters[1], 'shield')).toBeTruthy(); const e = run(s, 20, tap(0, 0, 'light')); expect(only(e, 'absorbed')).toHaveLength(1); expect(lost(s)).toBe(0); });
  it('Aqua Whip pulls the enemy close', () => { const s = duel('varuna', 'agni', 7); run(s, 70, tap(0, 0, 'a3')); expect(Math.hypot(s.fighters[0].x - s.fighters[1].x, s.fighters[0].z - s.fighters[1].z)).toBeLessThan(3.4); });
  it('Stone Wall stops a fireball and swallows lightning', () => { for (const w of ['agni', 'vidyut'] as const) { const s = duel(w, 'prithvi', 8), e = run(s, 110, both(tap(1, 0, 'a2'), tap(0, 30, 'a1'))); expect(lost(s)).toBe(0); expect(only(e, 'wall').some((x) => x.what === (w === 'agni' ? 'hit' : 'absorb'))).toBe(true); } });
  it('Seismic Slam misses someone in the air', () => { const s = duel('prithvi', 'vayu', 4); run(s, 60, both(tap(0, 0, 'a3'), tap(1, 20, 'jump'))); expect(lost(s)).toBe(0); });
  it('Flash Step never ends in stone or outside', () => { for (let k = 0; k < 40; k++) { const s = duel('vidyut', 'agni', 3), a = (k / 40) * Math.PI * 2, p = s.props[k % 6]; Object.assign(s.fighters[0], { x: p.x - Math.sin(a) * 1.6, z: p.z - Math.cos(a) * 1.6 }); run(s, 20, (t, id) => (id === 0 ? { mx: Math.sin(a), mz: Math.cos(a), buttons: t === 1 ? BTN.a2 : 0 } : {})); const f = s.fighters[0]; expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(ARENAS.temple.radius); expect(Math.hypot(f.x - p.x, f.z - p.z)).toBeGreaterThan(p.r + 0.3); } });
  it('Thunder Counter turns a blow around', () => { const s = duel('agni', 'vidyut', 1.1), e = run(s, 60, both(tap(1, 0, 'a4'), tap(0, 6, 'light'))); expect(lost(s, 1)).toBe(0); expect(lost(s, 0)).toBeGreaterThan(15); expect(only(e, 'blink')).toHaveLength(1); });
});

describe('elements meeting', () => {
  const KIND: Record<Element, 'flame' | 'pool' | 'rubble' | 'gust'> = { fire: 'flame', water: 'pool', earth: 'rubble', wind: 'gust', lightning: 'pool' };
  it.each(Object.entries(REACTIONS).filter(([, r]) => r.makes !== 'absorb' && r.id !== 'electrified'))('%s reacts once and the result does not react again', (pair) => {
    const [a, b] = pair.split('+') as [Element, Element], s = duel('agni', 'varuna', 12); addZone(s, KIND[a], { id: 0, team: 0 }, 0, 0, 1.6, 600); run(s, 6); addZone(s, KIND[b], { id: 1, team: 1 }, 0.6, 0, 1.6, 600); const e = run(s, 300); expect(only(e, 'reaction')).toHaveLength(1); expect(only(e, 'reaction')[0].id).toBe(REACTIONS[pair].id);
  });
  it('lightning through a pool electrifies it', () => { const s = duel('vidyut', 'agni', 8); addZone(s, 'pool', { id: 1, team: 1 }, 0, 0, 2.5, 900); run(s, 6); const e = run(s, 60, tap(0, 0, 'a1')); expect(only(e, 'reaction').map((r) => r.id)).toContain('electrified'); expect(s.zones.some((z) => z.kind === 'electric' && z.team === 0)).toBe(true); });
  it('a hundred patches cannot start an endless chain', () => { const s = duel('agni', 'varuna', 12), kinds = ['flame', 'pool', 'rubble', 'gust'] as const; let n = 0; for (let i = 0; i < 600; i++) { if (i % 5 === 0) addZone(s, kinds[(i / 5) % 4], { id: i % 2, team: i % 2 }, Math.sin(i) * 4, Math.cos(i * 1.7) * 4, 1.6, 400); n += only(stepWorld(s, { 0: NO_INPUT, 1: NO_INPUT }), 'reaction').length; } expect(s.zones.length).toBeLessThanOrEqual(48); expect(n).toBeLessThan(120); });
});
