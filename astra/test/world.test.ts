import { beforeAll, describe, expect, it } from 'vitest';
import { addExperience, deriveStats, WARRIORS, xpForLevel } from '../src/characters/CharacterStats';
import { EventBus } from '../src/core/EventBus';
import { GameLoop } from '../src/core/GameLoop';
import { ObjectPool } from '../src/core/ObjectPool';
import { survivalWave } from '../src/data/levels';
import { initPhysics } from '../src/physics/PhysicsWorld';
import { areaContains } from '../src/physics/CollisionManager';
import { buildPhysics, buildRealm, REALM_ORDER } from '../src/realms';
import { platformTop, PROPS } from '../src/world/propLayout';
import { NEW_GAME, nextCost, sanitize } from '../src/store/playerStore';
import { seeded } from '../src/shared/random';
import { selector, sequence, utility, when, act } from '../src/enemies/BehaviorTree';

beforeAll(() => initPhysics());
describe('core', () => {
  it('runs the same number of ticks however the frames fall', () => { for (const fps of [30, 60, 144]) { let n = 0; const l = new GameLoop(() => { n++; }); for (let i = 0; i < fps * 2; i++) l.advance(1 / fps); expect(Math.abs(n - 120)).toBeLessThanOrEqual(1); } });
  it('slows time without changing the size of a tick, then recovers', () => { let n = 0; const l = new GameLoop(() => { n++; }); l.slow(0.25, 30); for (let i = 0; i < 30; i++) l.advance(1 / 60); expect(n).toBeLessThan(10); n = 0; for (let i = 0; i < 60; i++) l.advance(1 / 60); expect(n).toBeGreaterThanOrEqual(59); });
  it('does not spiral after a long stall', () => { let n = 0; const l = new GameLoop(() => { n++; }); l.advance(10); expect(n).toBeLessThanOrEqual(5); });
  it('recycles the oldest item when a pool is full, and never grows', () => { let made = 0; const recycled: number[] = [], p = new ObjectPool((i) => { made++; return { i }; }, 3, (x) => recycled.push(x.i)); const a = p.acquire(); p.acquire(); p.acquire(); const d = p.acquire(); expect(d).toBe(a); expect(made).toBe(3); expect(p.active.length).toBe(3); p.clear(); expect(p.active.length).toBe(0); });
  it('unsubscribes event handlers', () => { const b = new EventBus<{ x: number }>(); let n = 0; const off = b.on('x', (v) => { n += v; }); b.emit('x', 2); off(); b.emit('x', 2); expect(n).toBe(2); });
});
describe('behaviour tree', () => {
  const c = { random: () => 0.5, log: [] as string[] }; type C = typeof c;
  it('falls through failures and stops at the first success', () => { const t = selector<C>(sequence(when(() => false), act((x) => { x.log.push('a'); })), act((x) => { x.log.push('b'); }), act((x) => { x.log.push('c'); })); expect(t(c)).toBe('success'); expect(c.log).toEqual(['b']); });
  it('picks the best option, and none when nothing is worth doing', () => { c.log.length = 0; utility<C>([{ score: () => 0.2, run: act((x) => { x.log.push('low'); }) }, { score: () => 0.9, run: act((x) => { x.log.push('high'); }) }])(c); expect(c.log).toEqual(['high']); expect(utility<C>([{ score: () => 0, run: act(() => undefined) }])(c)).toBe('failure'); });
});
describe('areas', () => {
  const p = (x: number, z: number, y = 0) => ({ x, y, z }), at = p(0, 0);
  it('matches circles, travelling lines, cones and jumpable rings', () => {
    expect(areaContains({ position: at, yaw: 0, shape: { kind: 'circle', radius: 3 } }, 0, p(3.2, 0), 0.36)).toBe(true); expect(areaContains({ position: at, yaw: 0, shape: { kind: 'circle', radius: 3 } }, 0, p(3.5, 0), 0.36)).toBe(false);
    const line = { kind: 'line' as const, length: 10, width: 1, speed: 30 }; expect(areaContains({ position: at, yaw: 0, shape: line }, 2, p(0, 8), 0.36)).toBe(false); expect(areaContains({ position: at, yaw: 0, shape: line }, 18, p(0, 8), 0.36)).toBe(true); expect(areaContains({ position: at, yaw: 0, shape: line }, 18, p(2, 5), 0.36)).toBe(false);
    const ring = { kind: 'ring' as const, radius: 10, speed: 12, width: 1 }; expect(areaContains({ position: at, yaw: 0, shape: ring }, 25, p(0, 5), 0.36)).toBe(true); expect(areaContains({ position: at, yaw: 0, shape: ring }, 25, p(0, 5, 1), 0.36)).toBe(false); expect(areaContains({ position: at, yaw: 0, shape: ring }, 25, p(0, 1), 0.36)).toBe(false);
    const cone = { kind: 'cone' as const, radius: 6, angle: 1 }; expect(areaContains({ position: at, yaw: 0, shape: cone }, 0, p(0, 5), 0.36)).toBe(true); expect(areaContains({ position: at, yaw: 0, shape: cone }, 0, p(5, 0), 0.36)).toBe(false);
  });
});
describe('progression', () => {
  it('carries leftover experience through several levels', () => { const r = addExperience(1, 0, xpForLevel(1) + xpForLevel(2) + 5); expect(r).toEqual({ level: 3, xp: 5, ups: 2 }); expect(addExperience(30, 0, 1e6).level).toBe(30); });
  it('makes levels and armour matter', () => { const b = WARRIORS.swordsman.stats, none = { helm: 0, chest: 0, guards: 0 }; expect(deriveStats(b, 10, none).health).toBeGreaterThan(b.health); expect(deriveStats(b, 1, { ...none, chest: 3 }).defense).toBeGreaterThan(b.defense); });
  it('repairs broken saves', () => { expect(sanitize(null)).toEqual(NEW_GAME); const s = sanitize({ level: 'abc', essence: -5, weapon: 'laser', warrior: 'constructor2', weapons: { sword: 99 }, chapter: NaN }); expect(s.level).toBe(1); expect(s.essence).toBe(0); expect(s.weapon).toBe('sword'); expect(s.weapons.sword).toBe(5); expect(s.chapter).toBe(0); });
  it('prices upgrades until they are finished', () => { expect(nextCost(NEW_GAME, { kind: 'weapon', id: 'sword' })).toBeGreaterThan(0); expect(nextCost({ ...NEW_GAME, weapons: { ...NEW_GAME.weapons, sword: 5 } }, { kind: 'weapon', id: 'sword' })).toBe(null); });
  it('brings a boss every fifth survival wave and never too many enemies', () => { const r = seeded(3); for (let i = 1; i < 40; i++) { const w = survivalWave(i, r); expect(!!w.boss).toBe(i % 5 === 0); expect(w.enemies.length + Number(!!w.boss)).toBeGreaterThan(0); expect(w.enemies.length).toBeLessThanOrEqual(5); } });
});
describe('realms', () => {
  for (const id of REALM_ORDER) it(`${id} is large, level where you fight, repeatable, and solid`, () => {
    const r = buildRealm(id), again = buildRealm(id); expect(r.land.size).toBeGreaterThanOrEqual(1000); expect(again.props).toEqual(r.props); expect(r.props.length).toBeGreaterThan(300); expect(r.land.data.every(Number.isFinite)).toBe(true);
    const plat = r.realm.platforms[0]; for (let a = 0; a < 12; a++) expect(Math.abs(r.land.at(Math.sin(a) * 50, Math.cos(a) * 50) - r.realm.terrain.raise)).toBeLessThan(0.5);
    let top = -Infinity; for (const h of r.land.data) top = Math.max(top, h); expect(top - r.realm.terrain.raise).toBeGreaterThan(80);
    // Nothing solid may stand where fighters start.
    for (const p of r.props) if (PROPS[p.kind].solid) expect(Math.hypot(p.x, p.z), p.kind).toBeGreaterThan(plat.radius * 0.7);
    const w = buildPhysics(r, 1 / 60); expect(w.floor(0, 0)).toBeCloseTo(platformTop(plat), 1); for (const [x, z] of [[70, 12], [-55, 60], [200, 40]]) expect(w.floor(x, z)).toBeGreaterThanOrEqual(r.land.at(x, z) - 0.3); w.dispose();
  });
});
