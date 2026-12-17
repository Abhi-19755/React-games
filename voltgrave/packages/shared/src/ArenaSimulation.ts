import { CombatSystem } from './CombatSystem';
import { Fighter } from './Fighter';
import { PhysicsController } from './PhysicsController';
import { IDLE_INPUT, type ArenaDefinition, type CombatEvent, type FighterDefinition, type PlayerInput } from './types';

export const TICK_RATE = 60;
export const TICK = 1 / TICK_RATE;

/**
 * One arena and the fighters in it, advanced in fixed ticks.
 * The browser and the Colyseus server run the same class. Online, the server's copy decides.
 */
export class ArenaSimulation {
  readonly physics: PhysicsController;
  readonly combat: CombatSystem;
  readonly fighters: Fighter[] = [];
  /** Filled during `step`. Read it after each step: the next one clears it. */
  readonly events: CombatEvent[] = [];
  private readonly inputs: PlayerInput[] = [];
  tick = 0;

  constructor(readonly arena: ArenaDefinition) { this.physics = new PhysicsController(arena, TICK); this.combat = new CombatSystem(this.physics); }

  addFighter(def: FighterDefinition): number {
    const spawn = this.arena.spawns[this.fighters.length];
    if (!spawn) throw new Error(`${this.arena.name} only has ${this.arena.spawns.length} spawns`);
    this.fighters.push(new Fighter(this.physics, def, spawn, this.fighters.length));
    this.inputs.push({ ...IDLE_INPUT });
    return this.fighters.length - 1;
  }

  setInput(index: number, input: PlayerInput) { Object.assign(this.inputs[index], input); }
  reset() { this.combat.reset(); this.events.length = 0; this.fighters.forEach((f) => f.respawn()); }

  step() {
    this.events.length = 0;
    this.fighters.forEach((f, i) => {
      f.step(this.inputs[i], this.fighters[1 - i], this.events);
      if (f.state.position.y < this.arena.killY) f.respawn();
    });
    this.physics.step();
    this.combat.resolve(this.fighters, this.events, TICK);
    this.tick++;
  }

  save() { return { tick: this.tick, fighters: this.fighters.map((f) => f.save()), combat: this.combat.save(this.fighters) }; }
  load(d: ReturnType<ArenaSimulation['save']>) {
    this.tick = d.tick; this.fighters.forEach((f, i) => f.load(d.fighters[i])); this.combat.load(d.combat, this.fighters); this.physics.step();
  }

  dispose() { this.physics.dispose(); }
}
