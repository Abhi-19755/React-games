import type { CombatState, FighterDefinition } from './types';

export const MAX_GUARD = 100;
export const MAX_ENERGY = 100;

export const newCombatState = (f: FighterDefinition): CombatState => ({
  health: f.combat.health, maxHealth: f.combat.health, guard: MAX_GUARD, energy: 0, specialCooldown: 0,
  action: 'free', actionTime: 0, actionLength: 0, actionId: 0, move: null, dodge: 'F', heavyHit: false, invulnerable: false,
  comboHits: 0, comboDamage: 0, frozen: false, enraged: false,
});
