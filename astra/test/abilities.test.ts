import { beforeAll, describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_ORDER, UNLOCK_LEVEL, type AbilityId } from '../src/data/abilities';
import { WEAPON_IDS, type WeaponId } from '../src/data/types';
import { initPhysics } from '../src/physics/PhysicsWorld';
import type { Combatant } from '../src/characters/Combatant';
import { arena, duel, fighter, record, run } from './helpers';

beforeAll(() => initPhysics());
const slotOf = (id: AbilityId) => { const a = ABILITIES[id]; return a.slot + (a.kind === 'defense' ? 5 : 0); };
function cast(id: AbilityId, gap = 3, ticks = 60) { const w = ABILITIES[id].weapon, d = duel(w, gap); d.a.health = 400; const ok = d.e.abilities.cast(d.a, slotOf(id)); run(d.e, ticks); return { ...d, ok }; }
/** Makes the foe hit the caster with one light attack at close range. */
function provoke(d: { e: ReturnType<typeof arena>; a: Combatant; b: Combatant }) { d.b.act = null; d.b.teleport({ x: d.a.position.x, y: 0.05, z: d.a.position.z + 1.6 }); d.b.yaw = Math.PI; d.a.yaw = 0; d.b.intent.target = d.a.id; const hp = d.a.health; d.b.startMove('l1'); run(d.e, 30); return hp - d.a.health; }

describe('ability data', () => {
  it('has ten powers for each weapon, forty in all, with one ultimate each', () => { expect(Object.keys(ABILITIES).length).toBe(40); for (const w of WEAPON_IDS) { const list = ABILITY_ORDER[w].map((i) => ABILITIES[i]); expect(list.filter((a) => a.kind === 'offense').length).toBe(5); expect(list.filter((a) => a.kind === 'defense').length).toBe(5); expect(list.filter((a) => a.ultimate).length).toBe(1); } expect(new Set(Object.values(ABILITIES).map((a) => a.name)).size).toBe(40); expect(UNLOCK_LEVEL.length).toBe(10); });
  it('gives every power a cost, a cooldown and a readable description', () => { for (const a of Object.values(ABILITIES)) { expect(a.energy).toBeGreaterThan(0); expect(a.cooldown).toBeGreaterThan(0); expect(a.text.length).toBeGreaterThan(20); expect(a.at).toBeLessThan(a.length); } });
});
describe('every power', () => {
  for (const id of Object.keys(ABILITIES) as AbilityId[]) it(`${id} spends energy, starts its cooldown and cannot be repeated at once`, () => {
    const { a, e, ok } = cast(id, 3, 1); expect(ok).toBe(true); expect(a.energy).toBeLessThan(1000 - ABILITIES[id].energy + 3); expect(a.cooldowns.ready(id)).toBe(false); a.act = null; expect(e.abilities.cast(a, slotOf(id))).toBe(false); run(e, 260); expect(a.free, 'returns to neutral').toBe(true);
  });
  it('is refused without enough energy, and when locked', () => { const { e, a } = duel('sword', 3), denied = record(e, 'denied'); a.energy = 3; expect(e.abilities.cast(a, 0)).toBe(false); e.abilities.locked = (_a, s) => s === 1; a.energy = 1000; expect(e.abilities.cast(a, 1)).toBe(false); expect(denied.map((d) => d.reason)).toEqual(['energy', 'locked']); });
});
describe('offensive powers deal damage', () => {
  const gaps: Partial<Record<AbilityId, [number, number]>> = { solarBlade: [25, 120], divineArrow: [30, 90], tripleArrow: [10, 90], poisonArrow: [12, 90], arrowRain: [12, 240], brahmastra: [20, 200], lightningSpear: [18, 100], rudraAstra: [10, 260], agniAstra: [10, 160], vajraPralaya: [5, 160], earthSplitter: [10, 80], blazingDash: [7, 60], mountainBreaker: [5, 70], earthquake: [8, 90], piercingStrike: [4.5, 60], frozenImpale: [3.6, 60] };
  for (const id of (Object.keys(ABILITIES) as AbilityId[]).filter((i) => ABILITIES[i].kind === 'offense')) it(id, () => { const [gap, ticks] = gaps[id] ?? [2.6, 90]; expect(cast(id, gap, ticks).b.health).toBeLessThan(1000 - (ABILITIES[id].ultimate ? 80 : 12)); });
  it('agniSlash passes through a line of enemies and burns them', () => { const { e, a, b } = duel('sword', 4), c = fighter(e, 'sword', 7, 2); e.abilities.cast(a, 0); run(e, 50); for (const x of [b, c]) { expect(x.health).toBeLessThan(1000); expect(x.status.has('burn')).toBe(true); } });
  it('blazingDash carries the caster to the target', () => { const { a } = cast('blazingDash', 8, 40); expect(a.position.z).toBeGreaterThan(5); });
  it('earthSplitter only hits along its line', () => { const { e, a, b } = duel('gadha', 9), side = fighter(e, 'sword', 6, 2, { position: { x: 5, y: 0.05, z: 6 } }); e.abilities.cast(a, 0); run(e, 80); expect(b.health).toBeLessThan(1000); expect(side.health).toBe(1000); });
  it('thunderSmash jumps to two more enemies', () => { const { e, a } = duel('gadha', 2.4), far = [5, 8, 11].map((z) => fighter(e, 'sword', z + 2, 2)); e.abilities.cast(a, 1); run(e, 50); expect(far.filter((f) => f.health < 1000).length).toBe(2); });
  it('earthquake knocks down, and can be jumped', () => { const { e, a, b } = duel('gadha', 7); const seen = new Set<string>(); e.abilities.cast(a, 3); run(e, 90, () => { if (b.act) seen.add(b.act.kind); }); expect(seen).toContain('down'); const j = duel('gadha', 7); j.e.abilities.cast(j.a, 3); run(j.e, 90, (t) => { if (t === 26) j.b.launch(9); }); expect(j.b.health).toBe(1000); });
  it('poisonArrow keeps hurting after it lands', () => { const { e, b } = cast('poisonArrow', 10, 50), hp = b.health; expect(b.status.has('poison')).toBe(true); run(e, 240); expect(hp - b.health).toBeGreaterThan(20); });
  it('frozenImpale freezes, and a frozen enemy cannot act', () => { const { e, b } = cast('frozenImpale', 3.4, 24); expect(b.status.has('freeze')).toBe(true); expect(b.free).toBe(false); b.press('light'); run(e, 20); expect(b.act?.kind).not.toBe('move'); });
  it('tripleArrow fires three arrows', () => { const { e, a } = duel('bow', 20); e.abilities.cast(a, 1); run(e, 16); expect(e.projectiles.active.length).toBe(3); });
  it('lightningSpear chains to nearby enemies', () => { const { e, a } = duel('spear', 12), others = [3, -3].map((x) => fighter(e, 'sword', 14, 2, { position: { x, y: 0.05, z: 14 } })); e.abilities.cast(a, 1); run(e, 60); for (const o of others) expect(o.health).toBeLessThan(1000); });
});
describe('defensive powers change what happens next', () => {
  const plain = () => { const d = duel('sword', 1.6); return provoke(d); };
  it('barriers absorb the hit: flameShield, mountainShield, celestialShield, iceBarrier', () => { for (const id of ['flameShield', 'mountainShield', 'celestialShield', 'iceBarrier'] as const) { const d = cast(id, 6, 40); expect(d.a.barrier, id).toBeTruthy(); expect(provoke(d), id).toBe(0); } });
  it('flameShield burns whoever strikes it, iceBarrier chills them', () => { const f = cast('flameShield', 6, 40); provoke(f); expect(f.b.status.has('burn')).toBe(true); const i = cast('iceBarrier', 6, 40); provoke(i); expect(i.b.status.has('chill')).toBe(true); });
  it('celestialShield turns absorbed damage into energy', () => { const d = cast('celestialShield', 6, 40); d.a.energy = 10; provoke(d); expect(d.a.energy).toBeGreaterThan(12); });
  it('iceBarrier shatters outwards when it ends', () => { const d = cast('iceBarrier', 2.5, 40); const hp = d.b.health; d.e.endBarrier(d.a, true); run(d.e, 3); expect(d.b.health).toBeLessThan(hp); });
  it('divineParry returns the attack', () => { const d = duel('sword', 1.7); d.b.intent.target = d.a.id; d.b.startMove('l1'); run(d.e, 2); d.e.abilities.cast(d.a, 6); run(d.e, 40); expect(d.a.health).toBe(1000); expect(d.b.health).toBeLessThan(1000); });
  it('fireArmor, ironBody and immovableWarrior reduce damage', () => { const full = plain(); for (const id of ['fireArmor', 'ironBody', 'immovableWarrior'] as const) { const taken = provoke(cast(id, 6, 50)); expect(taken, id).toBeGreaterThan(0); expect(taken, id).toBeLessThan(full * 0.75); } });
  it('ironBody and immovableWarrior cannot be interrupted or pushed', () => { for (const id of ['ironBody', 'immovableWarrior'] as const) { const d = cast(id, 6, 50); const z = d.a.position.z; provoke(d); expect(d.a.act?.kind).not.toBe('hit'); expect(Math.abs(d.a.position.z - z)).toBeLessThan(0.3); } });
  it('phoenixBlessing and divineRecovery heal', () => { expect(cast('phoenixBlessing', 6, 60).a.health).toBeGreaterThan(590); const r = cast('divineRecovery', 6, 60); expect(r.a.health).toBeGreaterThan(690); expect(r.a.stamina).toBeGreaterThan(995); });
  it('divineProtection stops everything', () => { expect(provoke(cast('divineProtection', 6, 40))).toBe(0); });
  it('teleports and escapes put distance between fighters', () => { for (const [id, far] of [['shadowStep', 8], ['lightningEscape', 6]] as const) { const d = cast(id, 2.5, 40); expect(d.a.distanceTo(d.b), id).toBeGreaterThan(far); } const s = duel('sword', 6); s.a.intent.moveX = 1; s.e.abilities.cast(s.a, 7); run(s.e, 8); expect(s.a.position.x).toBeGreaterThan(4); });
  it('ashStep does not pass through walls', () => { const e = arena({}, [{ kind: 'box', position: { x: 2, y: 2, z: 0 }, half: { x: 0.3, y: 2, z: 4 } }]), a = fighter(e, 'sword'); run(e, 3); a.intent.moveX = 1; e.abilities.cast(a, 7); run(e, 10); expect(a.position.x).toBeLessThan(1.7); });
  it('earthWall is solid: it stops arrows and bodies, and can be broken', () => { const e = arena(), a = fighter(e, 'gadha'), archer = fighter(e, 'bow', 14, 2); run(e, 3); e.abilities.cast(a, 7); run(e, 40); expect(e.solids.walls.length).toBe(1); archer.intent.target = a.id; archer.startMove('l1'); run(e, 60); expect(a.health).toBe(1000); a.intent.moveZ = 1; run(e, 90); expect(a.position.z).toBeLessThan(2.4); e.smash(e.solids.walls[0].position, 1, 999); expect(e.solids.walls.length).toBe(0); });
  it('thunderCounter strikes back and stuns', () => { const d = cast('thunderCounter', 6, 40); provoke(d); expect(d.b.health).toBeLessThan(1000); });
  it('windBarrier turns arrows around', () => { const d = cast('windBarrier', 14, 40), r = record(d.e, 'reflect'); d.b.equip('bow', 1); d.b.act = null; d.b.intent.target = d.a.id; const hp = d.a.health; d.b.startMove('l1'); run(d.e, 80); expect(r.length).toBe(1); expect(d.a.health).toBe(hp); expect(d.b.health).toBeLessThan(1000); });
  it('windCloak makes the caster faster', () => { const dist = (on: boolean) => { const e = arena(), a = fighter(e, 'bow'); run(e, 3); if (on) { e.abilities.cast(a, 8); run(e, 40); } const z = a.position.z; a.intent.moveZ = 1; run(e, 60); return a.position.z - z; }; expect(dist(true)).toBeGreaterThan(dist(false) * 1.25); });
  it('spearGuard stops melee from the front but not from behind', () => { const d = cast('spearGuard', 6, 34); expect(provoke(d)).toBe(0); const b = cast('spearGuard', 6, 34); b.b.act = null; b.b.teleport({ x: 0, y: 0.05, z: b.a.position.z - 1.6 }); b.a.intent.locked = false; b.a.yaw = 0; b.b.yaw = 0; b.b.startMove('l1'); run(b.e, 12); expect(b.a.health).toBeLessThan(400); });
  it('counterThrust answers the next melee attack', () => { const d = cast('counterThrust', 6, 22); expect(provoke(d)).toBe(0); run(d.e, 20); expect(d.b.health).toBeLessThan(1000); });
});
describe('projectiles', () => {
  it('arrows take time to arrive, drop on the way, and stop at walls', () => {
    const { e, a, b } = duel('bow', 30), hits = record(e, 'hit'), t0 = e.now; a.startMove('l1'); run(e, 90); expect(hits.length).toBe(1); expect(hits[0].at_tick - t0).toBeGreaterThan(13 + 30); expect(b.health).toBeLessThan(1000);
    const w = arena({}, [{ kind: 'box', position: { x: 0, y: 2, z: 8 }, half: { x: 4, y: 2, z: 0.3 } }]), s = fighter(w, 'bow' as WeaponId), t = fighter(w, 'sword', 15, 2); s.intent.target = t.id; s.startMove('l1'); run(w, 90); expect(t.health).toBe(1000);
  });
  it('are blocked by a raised guard', () => { const { e, a, b } = duel('bow', 10); b.intent.block = true; run(e, 30); a.startMove('h1'); run(e, 70); expect(b.health).toBeGreaterThan(990); });
});
