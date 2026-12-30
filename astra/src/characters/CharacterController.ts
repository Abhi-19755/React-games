import type { InputState } from '../core/InputManager';
import { cycleTarget, LOCK_RANGE, pickTarget } from '../combat/TargetingSystem';
import type { CombatEngine } from '../combat/CombatEngine';
import type { Combatant } from './Combatant';

/** Turns the player's input into intent, relative to the camera, and keeps track of the locked target. */
export class CharacterController {
  lock: number | null = null;
  private flick = 0;
  constructor(private readonly engine: CombatEngine, readonly player: Combatant) {}

  apply(input: InputState, cameraYaw: number, cameraPitch: number) {
    const p = this.player, i = p.intent, s = Math.sin(cameraYaw), c = Math.cos(cameraYaw);
    // Camera forward is (s, c); its right is (-c, s).
    i.moveX = input.moveY * s - input.moveX * c; i.moveZ = input.moveY * c + input.moveX * s;
    i.sprint = input.sprint; i.heavyHeld = input.heavyHeld; i.aimYaw = cameraYaw; i.aimPitch = cameraPitch;
    i.aim = p.weapon === 'bow' && input.guard; i.block = input.guard && (p.weapon !== 'bow' || input.guardAge < 16);
    for (const a of input.pressed) p.press(a);
    if (input.lockPressed) this.toggle(cameraYaw);
    if (this.flick > 0) this.flick--;
    const locked = this.lock === null ? undefined : this.engine.actor(this.lock);
    if (locked && this.flick === 0 && Math.abs(input.lookFlick) > 60) { this.lock = cycleTarget(p, this.engine.actors, locked, cameraYaw, input.lookFlick > 0 ? 1 : -1).id; this.flick = 26; }
    if (locked && (!locked.alive || p.distanceTo(locked) > LOCK_RANGE * 1.25)) {
      // When a locked enemy falls, move on to the next one instead of leaving the player looking at a body.
      this.lock = locked.alive ? null : pickTarget(p, this.engine.actors, cameraYaw, 28)?.id ?? null;
    }
    i.locked = this.lock !== null; i.target = this.lock ?? this.engine.assist(p)?.id ?? null;
  }
  toggle(cameraYaw: number) { this.lock = this.lock !== null ? null : pickTarget(this.player, this.engine.actors, cameraYaw)?.id ?? null; }
}
