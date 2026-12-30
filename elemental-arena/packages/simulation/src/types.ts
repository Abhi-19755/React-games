import type { ArenaId, Difficulty, Element, MoveKey, WarriorId, ZoneKind } from '@ea/config';

/** The whole world is plain data: it can be copied, sent over a network, saved, or rewound. */
export const STATES = ['IDLE', 'WALK', 'RUN', 'SPRINT', 'JUMP', 'FALL', 'LAND', 'ATTACK', 'HEAVY_ATTACK', 'BLOCK', 'PARRY', 'DODGE', 'DASH', 'CAST', 'ULTIMATE', 'STAGGER', 'KNOCKDOWN', 'RECOVERY', 'DEAD'] as const;
export type State = (typeof STATES)[number];

/** Bits of `Input.buttons`. */
export const BTN = { light: 1, heavy: 2, block: 4, dodge: 8, jump: 16, sprint: 32, a1: 64, a2: 128, a3: 256, a4: 512, ult: 1024 } as const;
export interface Input {
  /** Goes up by one each tick. The server drops repeats and anything out of order. */
  seq: number;
  /** Wanted movement in world space, length 0 to 1. */
  mx: number; mz: number;
  /** Where the camera looks, in radians. */
  yaw: number;
  buttons: number;
  /** Fighter locked on to, or -1. */
  lock: number;
}
export const NO_INPUT: Input = { seq: 0, mx: 0, mz: 0, yaw: 0, buttons: 0, lock: -1 };

export type StatusId = 'burn' | 'wet' | 'shock' | 'root' | 'slow' | 'haste' | 'stoneArmor' | 'shield' | 'held';
export interface Status { id: StatusId; left: number; power: number; by: number }
export type StunKind = 'hitA' | 'hitB' | 'hitHeavy' | 'stagger' | 'parried' | 'guardBreak' | 'guardHit' | 'launched' | 'held';

export interface Fighter {
  id: number; warrior: WarriorId; team: number; name: string; bot: Difficulty | null;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; grounded: boolean;
  hp: number; stamina: number; energy: number; ult: number; poise: number;
  /** Heat for Agni, charge for Vidyut. */
  spirit: number; spiritLeft: number;
  state: State; /** Ticks since the state began, and how long it lasts (0 for open-ended). */ t: number; length: number;
  move: MoveKey | null; cast: number; charge: number; charging: boolean;
  /** Fighters this attack has already hit. */
  hits: number[]; /** Whether the current attack connected, so it may be cancelled. */ landed: boolean;
  stun: StunKind | null; /** Which way a dodge or dash goes. */ dx: number; dz: number;
  freeze: number; safe: number; staminaPause: number; poisePause: number;
  buffer: { action: Action; left: number } | null; held: number; /** Ticks the guard has been up, and since it was last lowered. */ guard: number; guardRest: number; counter: number;
  cooldowns: number[]; statuses: Status[]; jumps: number;
  /** Combo suffered: hits, damage and time since the last. */
  combo: { hits: number; damage: number; since: number; by: number }; juggle: number;
  control: { count: number; left: number };
  /** Ticks of the current blow during which light hits do not interrupt it. */
  armor: [number, number] | null;
  aimX: number; aimZ: number; input: Input; dodged: boolean;
  /** Infinite resources and no cooldowns, for training. */
  free: boolean; stats: { damage: number; hits: number; best: number; parries: number; dodges: number; blocked: number; casts: number; reactions: number };
}
export type Action = 'light' | 'heavy' | 'dodge' | 'jump' | 'a1' | 'a2' | 'a3' | 'a4' | 'ult';

export interface Shot {
  id: number; kind: 'fireball' | 'waterBlade' | 'rock' | 'windSlash' | 'spear'; element: Element; owner: number; team: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; radius: number; age: number; life: number; damage: number; knockback: number; hits: number[]; power: number; curve: number;
  /** Zones this shot has already met. */
  met: number[];
}
export interface Zone {
  id: number; kind: ZoneKind; owner: number; team: number; x: number; z: number; r: number; /** Walls of fire are bars, not discs. */ half: number; yaw: number;
  age: number; delay: number; life: number; vx: number; vz: number; reacted: boolean; big: boolean;
}
/** A blow that has been announced and lands later: ultimates, geysers and the seismic ring. */
export interface Strike {
  id: number; kind: 'phoenix' | 'prison' | 'prisonBurst' | 'pillar' | 'quake' | 'ring' | 'bolt' | 'lastBolt' | 'tornadoBurst' | 'geyser' | 'vacuumPop'; owner: number; team: number;
  x: number; z: number; r: number; delay: number; age: number; hits: number[];
}
export interface Wall { id: number; owner: number; team: number; x: number; z: number; yaw: number; half: number; thick: number; height: number; hp: number; age: number; life: number; charged: number }
export interface Prop { kind: 'pillar' | 'crate' | 'rock'; x: number; z: number; r: number; h: number; hp: number; breakable: boolean }

export type Mode = 'duel' | 'training' | 'survival' | 'brawl';
export type Phase = 'intro' | 'fight' | 'roundEnd' | 'matchEnd';
export interface MatchState { mode: Mode; phase: Phase; t: number; round: number; /** Ticks left in the round. */ clock: number; wins: Record<number, number>; toWin: number; sudden: boolean; /** Winning team of the last round and of the match; -1 while open or drawn. */ roundWinner: number; winner: number; wave: number }
export interface Brain { next: number; plan: Plan; until: number; side: number; answered: string; answer: 'none' | 'block' | 'parry' | 'dodge' | 'jump'; answerAt: number; comboRoll: number; react: number; /** Rises while the opponent keeps attacking. */ alert: number; guarding: boolean }
export type Plan = 'approach' | 'circle' | 'retreat' | 'pressure' | 'wait' | 'escape';
export interface World {
  tick: number; seed: number; arena: ArenaId; nextId: number; fighters: Fighter[]; shots: Shot[]; zones: Zone[]; strikes: Strike[]; walls: Wall[]; props: Prop[]; match: MatchState; brains: Record<number, Brain>; reactions: { x: number; z: number; left: number }[]; /** Length of a round. */ roundTicks: number;
}

/** What happened during a tick, for sound, effects, statistics and the network. Never read back by the simulation. */
export type GameEvent =
  | { type: 'hit'; by: number; to: number; damage: number; element: Element | null; x: number; y: number; z: number; heavy: boolean; counter: boolean; source: string }
  | { type: 'blocked'; by: number; to: number; x: number; y: number; z: number; element: Element | null }
  | { type: 'parry'; by: number; to: number; x: number; y: number; z: number }
  | { type: 'perfectDodge'; by: number } | { type: 'guardBreak'; to: number; by: number } | { type: 'absorbed'; to: number; damage: number; broke: boolean }
  | { type: 'swing'; by: number; move: MoveKey } | { type: 'cast'; by: number; slot: number } | { type: 'release'; by: number; slot: number; x: number; z: number }
  | { type: 'jump'; by: number; air: boolean } | { type: 'land'; by: number; speed: number } | { type: 'dodge'; by: number }
  | { type: 'shotEnd'; kind: Shot['kind']; x: number; y: number; z: number; hit: boolean; power: number } | { type: 'boom'; kind: Strike['kind'] | 'shock' | 'infernoPunch' | 'counter'; by: number; x: number; z: number; r: number }
  | { type: 'warn'; strike: Strike } | { type: 'blink'; by: number; x: number; z: number; tx: number; tz: number } | { type: 'chain'; from: number; to: number[] } | { type: 'whip'; by: number; to: number; x: number; z: number }
  | { type: 'reaction'; id: string; name: string; x: number; z: number; r: number; by: number } | { type: 'wall'; id: number; what: 'rise' | 'hit' | 'break' | 'absorb'; x: number; z: number; yaw: number }
  | { type: 'propHit'; index: number; x: number; z: number } | { type: 'propBreak'; index: number; kind: Prop['kind']; x: number; z: number; dx: number; dz: number }
  | { type: 'ko'; id: number; by: number } | { type: 'round'; round: number } | { type: 'fight' } | { type: 'sudden' } | { type: 'roundEnd'; winner: number; time: boolean } | { type: 'matchEnd'; winner: number } | { type: 'wave'; wave: number } | { type: 'charged'; by: number };
