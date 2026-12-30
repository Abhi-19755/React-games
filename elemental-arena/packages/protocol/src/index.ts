import { ARENA_IDS, type ArenaId, WARRIOR_IDS, type WarriorId } from '@ea/config';
import type { GameEvent, Input, World } from '@ea/simulation';
import { z } from 'zod';

/** Raised whenever old clients and new servers stop understanding each other. */
export const PROTOCOL = 1;
export const NET = {
  /** Server ticks between two snapshots: 30 a second. */
  snapshotEvery: 2,
  /** How far behind the newest snapshot other fighters are drawn, in ticks. */
  delay: 5,
  /** Furthest back the server will look for where a victim was: 150 ms. */
  maxRewind: 9,
  /** Inputs waiting on the server before two are folded into one. */
  queueSoft: 6, queueHard: 20,
  /** A dropped player may come back within this many seconds, counted over the whole match. */
  graceSeconds: 20,
  maxBatch: 12, chatLength: 120,
} as const;

const warrior = z.enum(WARRIOR_IDS as unknown as [WarriorId, ...WarriorId[]]);
const arena = z.enum(ARENA_IDS as unknown as [ArenaId, ...ArenaId[]]);
const num = (lo: number, hi: number) => z.number().min(lo).max(hi);
/** [seq, mx, mz, yaw, buttons, lock] */
const wireInput = z.tuple([z.number().int().min(0).max(2 ** 31), num(-1, 1), num(-1, 1), num(-100, 100), z.number().int().min(0).max(2047), z.number().int().min(-1).max(15)]);
export type WireInput = z.infer<typeof wireInput>;

/** Everything a client may send. The server checks each message against this before it looks at it. */
export const CLIENT = {
  hello: z.object({ v: z.number().int(), name: z.string().max(40), token: z.string().max(64).optional() }).strict(),
  quick: z.object({ warrior }).strict(),
  cancel: z.object({}).strict(),
  create: z.object({ warrior, arena }).strict(),
  join: z.object({ warrior, code: z.string().trim().toUpperCase().regex(/^[A-Z2-9]{5}$/) }).strict(),
  pick: z.object({ warrior: warrior.optional(), arena: arena.optional(), ready: z.boolean().optional() }).strict(),
  input: z.object({ i: z.array(wireInput).min(1).max(NET.maxBatch), view: z.number().min(0).max(2 ** 31) }).strict(),
  rematch: z.object({}).strict(),
  leave: z.object({}).strict(),
  chat: z.object({ text: z.string().min(1).max(NET.chatLength) }).strict(),
  time: z.object({ t: z.number() }).strict(),
} as const;
export type ClientMessage = keyof typeof CLIENT;
export type Payload<K extends ClientMessage> = z.infer<(typeof CLIENT)[K]>;

export interface Seat { slot: number; name: string; warrior: WarriorId; ready: boolean; here: boolean; again: boolean }
export interface RoomInfo { code: string; open: boolean; arena: ArenaId; phase: 'waiting' | 'fighting' | 'after'; seats: Seat[]; you: number; host: number }
export interface Snapshot { tick: number; /** Last input of yours that is part of this world. */ ack: number; world: World; events: [number, GameEvent][] }
export interface ServerMessages {
  room: RoomInfo | null; queue: { waiting: boolean }; start: { me: number; /** Names this fight, so someone who drops and returns knows it is the same one. */ match: string; world: World };
  snap: Snapshot; chat: { from: number; name: string; text: string }; notice: { text: string }; hold: { name: string; left: number } | null;
}
export type Reply<T> = ({ ok: true } & T) | { ok: false; error: string };

const round = (_: string, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v);
/** The world as it goes over the wire: short numbers, and nothing about how the computer thinks or what chance will do next. */
export const pack = (w: World): World => JSON.parse(JSON.stringify({ ...w, seed: 0, brains: {} }, round)) as World;
export const toWire = (i: Input): WireInput => [i.seq, i.mx, i.mz, i.yaw, i.buttons, i.lock];
export const fromWire = ([seq, mx, mz, yaw, buttons, lock]: WireInput): Input => {
  const l = Math.hypot(mx, mz), k = l > 1 ? 1 / l : 1;
  return { seq, mx: mx * k, mz: mz * k, yaw, buttons, lock };
};
