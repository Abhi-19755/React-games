export const WARRIOR_IDS = ['agni', 'varuna', 'prithvi', 'vayu', 'vidyut'] as const;
export type WarriorId = (typeof WARRIOR_IDS)[number];
export const ELEMENTS = ['fire', 'water', 'earth', 'wind', 'lightning'] as const;
export type Element = (typeof ELEMENTS)[number];
export const ARENA_IDS = ['temple', 'monastery', 'volcano', 'islands', 'forest'] as const;
export type ArenaId = (typeof ARENA_IDS)[number];
export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced', 'master', 'legendary'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Which part of the body strikes: a hand, elbow, knee or foot on either side. */
export type StrikeLimb = 'RH' | 'LH' | 'RE' | 'RK' | 'RF' | 'LF';
/**
 * l1 to l4: the light combo. h1: heavy, can be charged. up: launcher. sw: sweep. spin: heavy out of a sprint.
 * dash: light out of a sprint. air: light in the air. slam: heavy in the air. rip: the answer to a parry.
 */
export const MOVE_KEYS = ['l1', 'l2', 'l3', 'l4', 'h1', 'up', 'sw', 'spin', 'dash', 'air', 'slam', 'rip'] as const;
export type MoveKey = (typeof MOVE_KEYS)[number];

/** All times are in ticks, 60 to a second. */
export interface MoveSpec {
  key: MoveKey;
  name: string;
  /** Animation this move plays, from the blow library in tools/forge. */
  blow: string;
  limb: StrikeLimb;
  startup: number; active: number; recovery: number;
  damage: number; stamina: number;
  /** Stamina taken from a blocking defender. */
  blockDamage: number;
  /** Damage to poise. When poise is gone the fighter staggers. */
  poise: number;
  knockback: number; lift: number; hitStun: number;
  /** Radius of the striking capsule, in metres. The capsule itself follows the animated limb. */
  radius: number;
  /** Forward movement during the blow. */
  step?: { from: number; to: number; speed: number };
  /** From this tick on, a blow that connected may be cancelled into an ability or a dodge. */
  cancel: number;
  /** From this tick on, the next blow of a combo may begin. */
  chain: number;
  next?: { light?: MoveKey; heavy?: MoveKey };
  charge?: { at: number; max: number; bonus: number };
  /** Between these ticks light blows do not interrupt it. */
  armor?: [number, number];
  /** Shock on landing. */
  shock?: { radius: number; damage: number };
  knockdown?: boolean; guardBreak?: boolean;
  /** Can hit someone lying down or only those on the ground. */
  low?: boolean;
  /** Share of the damage dealt as the warrior's element: only this part passes through a block. */
  elemental: number;
}

export type CastClip =
  | 'throw' | 'throwBoth' | 'dashCast' | 'palmBlast' | 'raiseWall' | 'waterArc' | 'shieldTurn' | 'whip' | 'freezePalm' | 'liftThrow' | 'stoneRaise' | 'groundPunch' | 'armorFlex'
  | 'slash' | 'airDash' | 'pullIn' | 'cyclone' | 'javelin' | 'blink' | 'chain' | 'counter' | 'counterStrike' | 'ultSky' | 'ultSphere' | 'ultQuake' | 'ultWhirl' | 'ultStorm';
export interface AbilitySpec {
  id: string; name: string; native: string; text: string;
  energy: number; cooldown: number;
  /** Tick at which the effect happens, and the whole length of the action. */
  release: number; length: number;
  clip: CastClip;
  /** Tick from which the action may be cancelled into a dodge. */
  cancel: number;
  air?: boolean;
  /** Reach used by the AI and the aim marker. */
  range: number;
  /** Every number the effect needs. */
  n: Readonly<Record<string, number>>;
}
export interface WarriorStats { health: number; energy: number; energyRegen: number; stamina: number; staminaRegen: number; speed: number; sprint: number; jump: number; defence: number; poise: number; ultGain: number }
export interface Warrior {
  id: WarriorId; name: string; native: string; title: string; element: Element; colors: { main: string; glow: string; dark: string };
  style: string; art: string; temper: string; story: string; stats: WarriorStats;
  passive: { id: string; name: string; text: string; n: Readonly<Record<string, number>> };
  abilities: readonly [AbilitySpec, AbilitySpec, AbilitySpec, AbilitySpec]; ultimate: AbilitySpec;
  /** 1 to 5, for the selection screen. */
  rating: { power: number; speed: number; defence: number; range: number; technique: number };
}
