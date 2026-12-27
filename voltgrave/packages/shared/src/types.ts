/** Plain-data types shared by the client, the asset tools and the server. */
export interface Vec3 { x: number; y: number; z: number }

export type FighterId = 'kiln' | 'dolmen' | 'quillon' | 'voltgrave';
export type ArenaId = 'stormdeck' | 'cinderway' | 'lanternwell';

/** One tick of player intent. Movement is in world space, so the simulation never needs a camera. */
export interface PlayerInput {
  moveX: number;
  moveZ: number;
  run: boolean;
  /** All buttons are held state. The simulation finds the press edge itself. */
  jump: boolean;
  punch: boolean;
  kick: boolean;
  block: boolean;
  special: boolean;
  ultimate: boolean;
  /** Low kick, roll, slide or dive, depending on what the fighter is doing. */
  low: boolean;
  grab: boolean;
}
export const IDLE_INPUT: Readonly<PlayerInput> = {
  moveX: 0, moveZ: 0, run: false, jump: false, punch: false, kick: false, block: false, special: false, ultimate: false, low: false, grab: false,
};

export type ActionKind =
  | 'free' | 'attack' | 'block' | 'blockstun' | 'dodge' | 'roll' | 'hit' | 'launched' | 'down' | 'rise' | 'stunned' | 'ko';
export type DodgeDir = 'F' | 'B' | 'L' | 'R';

export interface CombatState {
  health: number; maxHealth: number;
  /** Guard breaks at 0. */
  guard: number;
  /** The ultimate needs 100. */
  energy: number;
  /** Seconds left, and the full length, for the cooldown dial. */
  specialCooldown: number;
  action: ActionKind;
  /** Seconds in the current action, and how long it lasts (0 = open-ended). */
  actionTime: number; actionLength: number;
  /** Increases with every new action, so the renderer can tell a repeat from a continuation. */
  actionId: number;
  move: MoveId | null;
  dodge: DodgeDir;
  heavyHit: boolean;
  invulnerable: boolean;
  /** Hits and damage taken in the combo this fighter is currently stuck in. */
  comboHits: number; comboDamage: number;
  frozen: boolean;
  /** Bosses only: past their breaking point, and fighting harder for it. */
  enraged: boolean;
}

export type MoveId = 'p1' | 'p2' | 'p3' | 'k1' | 'k2' | 'hp' | 'hk' | 'air' | 'low' | 'slide' | 'dive' | 'throw' | 'special' | 'ultimate';
export type HitWeight = 'light' | 'medium' | 'heavy' | 'special' | 'ultimate';

export type HitShape =
  /** A bar sticking out in front of the fighter. */
  | { kind: 'front'; reach: number; width: number; low: number; high: number }
  /** A disc around the fighter. */
  | { kind: 'around'; radius: number; low: number; high: number };

export interface HitSpec {
  /** Ticks after the move starts: first active, and last active plus one. */
  from: number; to: number;
  shape: HitShape;
  damage: number;
  /** Ticks the target cannot act. Ignored when `lift` launches them. */
  stun: number;
  push: number;
  /** Upward speed. Above 0 the target is knocked off their feet. */
  lift: number;
  guardDamage: number;
  weight: HitWeight;
  /** A hold. Ignores blocking, but only catches someone standing and in control of themselves. */
  grab?: boolean;
}
export type ProjectileKind = 'shard' | 'wave' | 'arc';
export interface ProjectileSpec {
  kind: ProjectileKind; at: number; speed: number; angle: number; radius: number; height: number; low: number; life: number;
  hit: Omit<HitSpec, 'from' | 'to' | 'shape'>;
}
export interface MoveSpec {
  id: MoveId; name: string;
  /** Animation the forge bakes for this move. */
  anim: string;
  /** Length in ticks. */
  total: number;
  hits: HitSpec[];
  projectiles?: ProjectileSpec[];
  /** Forward drive. `home` steers to the opponent; `up` launches the attacker at `from`. */
  motion?: { from: number; to: number; speed: number; home?: boolean; up?: number }[];
  /** Follow-ups accepted once the hit is out. */
  chain?: Partial<Record<'punch' | 'kick', MoveId>>;
  /** Tick range in which light hits do not interrupt. */
  armor?: [number, number];
  invulnerable?: [number, number];
  heal?: number;
  /** Limb that leaves the swing trail. */
  limb:
  | 'LeftForeArm'
  | 'LeftHand'
  | 'RightHand'
  | 'RightFoot'
  | 'LeftFoot';
}

export interface Projectile { id: number; kind: ProjectileKind; owner: number; position: Vec3; yaw: number; age: number; spec: ProjectileSpec }

/** What happened this tick. The client turns these into sparks, numbers and camera kicks. */
export type CombatEvent =
  | { type: 'hit'; attacker: number; target: number; position: Vec3; damage: number; weight: HitWeight; counter: boolean; combo: number; armored: boolean }
  | { type: 'block' | 'parry' | 'guardbreak'; attacker: number; target: number; position: Vec3; weight: HitWeight }
  | { type: 'move'; fighter: number; move: MoveId }
  | { type: 'shoot'; fighter: number; position: Vec3; kind: ProjectileKind }
  | { type: 'fizzle'; position: Vec3; kind: ProjectileKind }
  | { type: 'dodge' | 'evade' | 'land' | 'ko' | 'enrage'; fighter: number; position: Vec3 };

export type MoveState = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land';

export interface FighterState {
  position: Vec3;
  velocity: Vec3;
  /** Radians about +Y. 0 faces +Z. */
  yaw: number;
  grounded: boolean;
  move: MoveState;
  /** Seconds spent in the current move state. */
  moveTime: number;
  combat: CombatState;
  /** Downward speed at the last touchdown. Drives landing weight on the client. */
  impactSpeed: number;
}

export interface MovementStats {
  walkSpeed: number;
  runSpeed: number;
  acceleration: number;
  deceleration: number;
  /** Radians per second. */
  turnRate: number;
  jumpSpeed: number;
  /** 0..1 share of ground acceleration available in the air. */
  airControl: number;
}

export interface BodyStats { radius: number; height: number }

export interface FighterDefinition {
  id: FighterId;
  name: string;
  epithet: string;
  blurb: string;
  accent: string;
  /** Path below the client's public folder. */
  model: string;
  movement: MovementStats;
  combat: { health: number; power: number; specialCooldown: number };
  moves: Record<MoveId, MoveSpec>;
  body: BodyStats;
  /** Draws the model larger. Body and reach are already scaled in the data. */
  scale?: number;
  /** An apparition: drawn with a pale outline so it is never mistaken for the player. */
  spectral?: boolean;
  /** Present on bosses. At `at` of their health they shrug off the attacker and change gear. */
  boss?: { at: number; power: number; cooldown: number };
}

export type Collider =
  | { kind: 'box'; position: Vec3; half: Vec3; yaw?: number; tag: PropTag }
  /** A ramp whose low edge faces +Z. `position` is the centre of its base. Drawn as steps. */
  | { kind: 'ramp'; position: Vec3; half: Vec3; tag: PropTag }
  | { kind: 'cylinder'; position: Vec3; halfHeight: number; radius: number; tag: PropTag };

/** Tells the renderer what a collider looks like. Physics ignores it. */
export type PropTag =
  | 'deck' | 'parapet' | 'barrier' | 'dais' | 'catcher' | 'step' | 'vent' | 'tank' | 'mast' | 'housing' | 'crate'
  | 'rubble' | 'wall' | 'wreck' | 'pillar' | 'lamp' | 'altar' | 'statue';

export interface ArenaDefinition {
  id: ArenaId;
  name: string;
  subtitle: string;
  halfExtent: { x: number; z: number };
  spawns: { position: Vec3; yaw: number }[];
  /** Falling below this height respawns the fighter. */
  killY: number;
  colliders: Collider[];
}
