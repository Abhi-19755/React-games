import type { DuelSnapshot } from './Duel';
import { FIGHTERS } from './fighters';
import type { ArenaId, CombatEvent, FighterId, PlayerInput } from './types';

/** Raise this whenever rules, moves or messages change. Mismatched builds would disagree about every hit. */
export const PROTOCOL = 2;
export const ROOM = 'duel';
export const SNAPSHOT_EVERY = 3;
/** Seconds a dropped player has to come back before the match is forfeited. */
export const RECONNECT_SECONDS = 20;
/** No 0/O, 1/I/L: codes get read aloud. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

/** One tick of input on the wire: sequence number, stick as -127..127, buttons as bits. */
export type WireInput = [seq: number, x: number, z: number, bits: number];
const BUTTONS = ['run', 'jump', 'punch', 'kick', 'block', 'special', 'ultimate', 'low', 'grab'] as const;

export function packInput(seq: number, i: PlayerInput): WireInput {
  const q = (v: number) => Math.round(Math.max(-1, Math.min(1, v || 0)) * 127);
  return [seq, q(i.moveX), q(i.moveZ), BUTTONS.reduce((n, b, k) => n | (i[b] ? 1 << k : 0), 0)];
}
/** Both sides decode the same bytes, so the browser predicts with exactly what the server will use. */
export function unpackInput([, x, z, bits]: WireInput): PlayerInput {
  const out = { moveX: x / 127, moveZ: z / 127 } as PlayerInput; BUTTONS.forEach((b, k) => { out[b] = (bits & (1 << k)) !== 0; }); return out;
}
/** Accepts only well-formed input. Everything a client sends is hostile until this says otherwise. */
export function isWireInput(v: unknown): v is WireInput {
  return Array.isArray(v) && v.length === 4 && v.every((n) => Number.isInteger(n)) && v[0] > 0 && v[0] < 2 ** 31 && Math.abs(v[1]) <= 127 && Math.abs(v[2]) <= 127 && v[3] >= 0 && v[3] < 1 << BUTTONS.length;
}
export const isFighterId = (v: unknown): v is FighterId => typeof v === 'string' && Object.hasOwn(FIGHTERS, v);
/** Trims a display name to something safe to show a stranger. */
export const cleanName = (v: unknown) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) : '') || 'Challenger';
export const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);

export type LobbyPhase = 'waiting' | 'select' | 'loading' | 'fight' | 'result';
export interface Seat { name: string; fighter: FighterId; ready: boolean; online: boolean; rematch: boolean }
export interface Lobby {
  phase: LobbyPhase; code: string | null; arena: ArenaId; seats: (Seat | null)[];
  /** Set when a match is decided. `forfeit` means the other side left. */
  winner: number | null; forfeit: boolean;
}
export interface JoinOptions { protocol: number; name: string; fighter: FighterId; private?: boolean }

/** Server to client. */
export interface Snapshot {
  state: DuelSnapshot;
  /** Last input sequence applied, per seat, and how many are waiting. */
  ack: [number, number]; queue: [number, number];
  /** The input each seat is holding, used to guess the opponent's next few ticks. */
  held: [WireInput, WireInput];
  events: CombatEvent[];
}
