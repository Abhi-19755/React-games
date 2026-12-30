import { ARENA_IDS, type ArenaId, type WarriorId } from '@ea/config';
import { randomInt, randomUUID } from 'node:crypto';
import { Room, type Player } from './room';

/** Letters that are hard to confuse when read aloud. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const cleanName = (raw: string) => raw.normalize('NFKC').replace(/[^\p{L}\p{M}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18) || 'Wanderer';

/** Who is here, who is looking for a fight, and which rooms exist. */
export class Lobby {
  readonly players = new Map<string, Player & { token: string; goneAt: number }>(); readonly rooms = new Map<string, Room>(); private readonly waiting: { id: string; warrior: WarriorId }[] = [];
  constructor(readonly maxRooms = 200) {}
  enter(name: string, token: string | undefined, send: Player['send']) {
    const known = token ? [...this.players.values()].find((p) => p.token === token) : undefined;
    if (known) { known.send = send; known.here = true; known.name = cleanName(name); return { player: known, resumed: !!this.roomOf(known.id) }; }
    const p = { id: randomUUID(), token: randomUUID(), name: cleanName(name), send, here: true, goneAt: 0 }; this.players.set(p.id, p); return { player: p, resumed: false };
  }
  /** The line dropped. A seat is kept for a while, in a match and in a waiting room alike. A place in the queue is not. */
  drop(id: string) { const p = this.players.get(id); if (!p) return; p.here = false; p.goneAt = Date.now(); this.stopWaiting(id); this.roomOf(id)?.away(id); }
  roomOf(id: string) { return [...this.rooms.values()].find((r) => r.slotOf(id) >= 0); }
  private open(open: boolean, arena: ArenaId): Room | null { if (this.rooms.size >= this.maxRooms) return null; let code: string; do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (this.rooms.has(code)); const r = new Room(code, open, arena); this.rooms.set(code, r); return r; }
  create(id: string, warrior: WarriorId, arena: ArenaId): string | null { const p = this.players.get(id); if (!p) return 'Say hello first.'; this.leave(id); const r = this.open(false, arena); if (!r) return 'The server is full. Try again shortly.'; r.join(p, warrior); return null; }
  join(id: string, code: string, warrior: WarriorId): string | null { const p = this.players.get(id), r = this.rooms.get(code); if (!p) return 'Say hello first.'; if (!r || r.open) return 'No room has that code.'; if (r.slotOf(id) >= 0) return null; if (r.size >= 2 || r.phase !== 'waiting') return 'That room is full.'; this.leave(id); r.join(p, warrior); return null; }
  quick(id: string, warrior: WarriorId): string | null {
    const p = this.players.get(id); if (!p) return 'Say hello first.'; this.leave(id); const i = this.waiting.findIndex((w) => this.players.get(w.id)?.here);
    if (i < 0) { this.waiting.push({ id, warrior }); p.send('queue', { waiting: true }); return null; }
    const r = this.open(true, ARENA_IDS[randomInt(ARENA_IDS.length)]); if (!r) return 'The server is full. Try again shortly.';
    const [other] = this.waiting.splice(i, 1), q = this.players.get(other.id)!; q.send('queue', { waiting: false }); p.send('queue', { waiting: false }); r.join(q, other.warrior); r.join(p, warrior); return null;
  }
  stopWaiting(id: string) { const i = this.waiting.findIndex((w) => w.id === id); if (i >= 0) { this.waiting.splice(i, 1); this.players.get(id)?.send('queue', { waiting: false }); } }
  leave(id: string) { this.stopWaiting(id); const r = this.roomOf(id); if (!r) return; r.leave(id); if (r.size === 0) this.rooms.delete(r.code); }
  step() { for (const r of this.rooms.values()) { r.step(); if (r.emptyFor > 60 * 60) this.close(r); } }
  private close(r: Room) { for (const p of this.players.values()) if (r.slotOf(p.id) >= 0) r.leave(p.id); this.rooms.delete(r.code); }
  /** Forgets people who have been away for good. */
  sweep(now = Date.now()) { for (const p of this.players.values()) { const r = p.here ? undefined : this.roomOf(p.id); if (r && r.phase !== 'fighting' && now - p.goneAt > 15_000) this.leave(p.id); } for (const p of this.players.values()) if (!p.here && now - p.goneAt > 60_000 && !this.roomOf(p.id)) this.players.delete(p.id); }
}
