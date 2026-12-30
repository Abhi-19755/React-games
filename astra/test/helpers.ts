import { CombatEngine, type EngineOptions } from '../src/combat/CombatEngine';
import type { CombatantSpec } from '../src/characters/Combatant';
import type { GameEvents } from '../src/core/EventBus';
import { WARRIORS, type Stats } from '../src/characters/CharacterStats';
import { PhysicsWorld, type StaticShape } from '../src/physics/PhysicsWorld';
import { flatTerrain } from '../src/world/TerrainGenerator';
import type { WeaponId } from '../src/data/types';

export const plainStats = (o: Partial<Stats> = {}): Stats => ({ ...WARRIORS.swordsman.stats, health: 1000, strength: 1, defense: 0, critChance: 0, stamina: 1000, energy: 1000, posture: 100000, attackSpeed: 1, ...o });
export function arena(o: Partial<EngineOptions> = {}, shapes: StaticShape[] = []) { return new CombatEngine(new PhysicsWorld(flatTerrain(), shapes, 1 / 60), o); }
export function fighter(e: CombatEngine, weapon: WeaponId, z = 0, team = 1, o: Partial<CombatantSpec> = {}) {
  const f = e.add({ name: 'x', role: team === 1 ? 'player' : 'enemy', team, model: 'soldier', weapon, stats: plainStats(), position: { x: 0, y: 0.05, z }, yaw: team === 1 ? 0 : Math.PI, ...o }); f.energy = 1000; return f;
}
/** Attacker at the origin facing +Z, and a foe `gap` metres in front of it. */
export function duel(weapon: WeaponId, gap: number, o: Partial<EngineOptions> = {}) {
  const e = arena(o), a = fighter(e, weapon), b = fighter(e, 'sword', gap, 2); a.intent.target = b.id; a.intent.locked = true; run(e, 5); return { e, a, b };
}
export function run(e: CombatEngine, ticks: number, each?: (t: number) => void) { for (let i = 0; i < ticks; i++) { each?.(i); e.step(); } }
export function record<K extends keyof GameEvents>(e: CombatEngine, type: K) { const list: (GameEvents[K] & { at_tick: number })[] = []; e.bus.on(type, (x) => list.push({ ...x, at_tick: e.now })); return list; }
