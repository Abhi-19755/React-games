import { approach, clamp, wrapAngle } from './math';
import type { CharacterBody, PhysicsController } from './PhysicsController';
import { newCombatState } from './combatState';
import type { FighterDefinition, FighterState, MoveState, PlayerInput, Vec3 } from './types';

const GRAVITY = 24;
const MAX_FALL = 30;
/** A jump still counts this long after leaving a ledge, or this long before landing. */
const COYOTE = 0.1;
const JUMP_BUFFER = 0.12;
const LAND_TIME = 0.16;
/** Releasing jump early trims the rise, so taps hop and holds leap. */
const JUMP_CUT = 0.5;

/** How much say the player has this tick. The combat layer fills this in. */
export interface Drive {
  /** 0..1 of normal walking speed and control. At 0 the fighter only brakes. */
  control: number;
  /** Deceleration when control is 0, in m/s². */
  brake: number;
  /** Faces this way instead of the direction of travel. */
  yaw?: number;
  turnRate?: number;
}
const FREE: Drive = { control: 1, brake: 0 };

/** Turns input into movement for one fighter. Deterministic for a given input sequence. */
export class CharacterController {
  readonly state: FighterState;
  private readonly body: CharacterBody;
  private sinceGround = 0;
  private sinceJumpPress = Infinity;
  private jumpHeld = false;
  private rising = false;
  private launching = false;

  constructor(
    private readonly physics: PhysicsController,
    readonly fighter: FighterDefinition,
    private readonly spawn: { position: Vec3; yaw: number },
  ) {
    this.body = physics.createCharacter(fighter.body, spawn.position);
    this.state = {
      position: { ...spawn.position }, velocity: { x: 0, y: 0, z: 0 }, yaw: spawn.yaw,
      grounded: true, move: 'idle', moveTime: 0, impactSpeed: 0, combat: newCombatState(fighter),
    };
  }

  respawn() {
    this.physics.teleport(this.body, this.spawn.position);
    Object.assign(this.state, {
      position: { ...this.spawn.position }, velocity: { x: 0, y: 0, z: 0 }, yaw: this.spawn.yaw,
      grounded: true, move: 'idle', moveTime: 0, impactSpeed: 0, combat: newCombatState(this.fighter),
    } satisfies FighterState);
    this.sinceGround = 0; this.sinceJumpPress = Infinity; this.rising = false; this.launching = false;
  }

  /** Everything needed to resume from this exact tick. Plain numbers and flags, so it can cross a network. */
  save() {
    const { combat: _combat, ...state } = this.state;
    return { state: { ...state, position: { ...state.position }, velocity: { ...state.velocity } }, body: this.physics.feet(this.body), sinceGround: Math.min(this.sinceGround, 99), sinceJumpPress: Math.min(this.sinceJumpPress, 99), flags: [this.jumpHeld, this.rising, this.launching] as [boolean, boolean, boolean] };
  }
  load(d: ReturnType<CharacterController['save']>) {
    Object.assign(this.state, d.state, { position: { ...d.state.position }, velocity: { ...d.state.velocity } });
    this.physics.place(this.body, d.body); this.sinceGround = d.sinceGround; this.sinceJumpPress = d.sinceJumpPress; [this.jumpHeld, this.rising, this.launching] = d.flags;
  }

  /** True when a jump pressed now would work, including just after leaving a ledge. */
  get canJump() { return this.sinceGround <= COYOTE && !this.rising; }

  /** Throws the fighter off the ground at `speed`. */
  launch(speed: number) { this.state.velocity.y = speed; this.state.grounded = false; this.launching = true; this.rising = speed > 0; this.jumpHeld = false; }

  step(input: PlayerInput, dt: number, drive: Drive = FREE) {
    const s = this.state, m = this.fighter.movement, vel = s.velocity;

    // Never trust the magnitude: a client could send (50, 0). NaN becomes 0.
    let ix = Number.isFinite(input.moveX) ? input.moveX : 0;
    let iz = Number.isFinite(input.moveZ) ? input.moveZ : 0;
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    const mag = Math.min(len, 1) * drive.control, moving = mag > 0.05;
    if (!moving) ix = iz = 0;

    const top = (input.run ? m.runSpeed : m.walkSpeed) * drive.control;
    const rate = drive.control === 0 ? (s.grounded ? drive.brake : 2) * dt : (moving ? m.acceleration : m.deceleration) * (s.grounded ? 1 : m.airControl) * dt;
    const dx = ix * top - vel.x, dz = iz * top - vel.z, gap = Math.hypot(dx, dz);
    if (gap > 1e-6) {
      const k = Math.min(1, rate / gap);
      vel.x += dx * k; vel.z += dz * k;
    }
    const face = drive.yaw ?? (moving ? Math.atan2(ix, iz) : undefined);
    if (face !== undefined) {
      const diff = wrapAngle(face - s.yaw);
      const turn = (drive.turnRate ?? m.turnRate) * (s.grounded ? 1 : 0.5) * dt;
      s.yaw = wrapAngle(s.yaw + clamp(diff, -turn, turn));
    }

    if (input.jump && !this.jumpHeld) this.sinceJumpPress = 0; else this.sinceJumpPress += dt;
    this.sinceGround = s.grounded ? 0 : this.sinceGround + dt;
    let jumped = this.launching; this.launching = false;
    const launched = jumped;
    if (!launched && this.sinceJumpPress <= JUMP_BUFFER && this.sinceGround <= COYOTE && !this.rising) {
      vel.y = m.jumpSpeed; jumped = true; this.rising = true; this.sinceJumpPress = Infinity;
    } else if (this.rising && !input.jump && this.jumpHeld && vel.y > 0) {
      vel.y *= JUMP_CUT;
    }
    this.jumpHeld = input.jump;

    // Grounded fighters get no downward push: ground snapping holds them, and pressing into the deck
    // makes Rapier's sweep stall at random.
    if (!jumped) vel.y = s.grounded ? 0 : Math.max(vel.y - GRAVITY * dt, -MAX_FALL);
    const falling = -vel.y;
    const { moved, grounded } = this.physics.moveCharacter(
      this.body, { x: vel.x * dt, y: vel.y * dt, z: vel.z * dt }, s.grounded && !jumped);

    // Feed collisions back so running into a wall really stops you, and the walk cycle with it.
    vel.x = approach(vel.x, moved.x / dt, Math.abs(vel.x - moved.x / dt));
    vel.z = approach(vel.z, moved.z / dt, Math.abs(vel.z - moved.z / dt));
    if (vel.y > 0 && moved.y < vel.y * dt * 0.5) vel.y = 0;
    if (vel.y <= 0 && !jumped) this.rising = false;

    const landed = grounded && !s.grounded && !jumped;
    if (landed) s.impactSpeed = falling;
    s.grounded = grounded && !jumped;
    if (s.grounded) vel.y = 0;
    s.position.x += moved.x; s.position.y += moved.y; s.position.z += moved.z;
    this.setMove(this.nextMove(landed, moving), dt);
  }

  private nextMove(landed: boolean, moving: boolean): MoveState {
    const s = this.state, speed = Math.hypot(s.velocity.x, s.velocity.z);
    if (!s.grounded) return s.velocity.y > 0 ? 'jump' : 'fall';
    if (landed && s.impactSpeed > 4) return 'land';
    if (s.move === 'land' && s.moveTime < LAND_TIME && !moving) return 'land';
    if (speed < 0.25) return 'idle';
    return speed > (this.fighter.movement.walkSpeed + this.fighter.movement.runSpeed) / 2 ? 'run' : 'walk';
  }

  private setMove(next: MoveState, dt: number) {
    if (next === this.state.move) this.state.moveTime += dt;
    else { this.state.move = next; this.state.moveTime = 0; }
  }
}
