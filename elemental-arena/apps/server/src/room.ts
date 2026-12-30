import type { ArenaId, WarriorId } from '@ea/config';
import { createWorld, NO_INPUT, stepWorld, type GameEvent, type Input, type World } from '@ea/simulation';
import { fromWire, NET, pack, type RoomInfo, type Seat, type ServerMessages, type WireInput } from '@ea/protocol';

export type Send = <K extends keyof ServerMessages>(type: K, data: ServerMessages[K]) => void;
export interface Player { id: string; name: string; send: Send; here: boolean }
interface Sitting { player: Player; warrior: WarriorId; ready: boolean; again: boolean; queue: Input[]; last: Input; seen: number; view: number; grace: number }

/** One table for two. Owns the only true copy of the fight; players send what they press and nothing else. */
export class Room {
  /** How long a match waits for someone who dropped. The owner of the server may change it. */
  static graceSeconds: number = NET.graceSeconds;
  arena: ArenaId; phase: RoomInfo['phase'] = 'waiting'; world: World | null = null; emptyFor = 0;
  private readonly seats: (Sitting | null)[] = [null, null];
  private events: [number, GameEvent][] = []; private trail: { tick: number; at: [number, number, number][] }[] = []; private holding = -1; private count = 0;
  constructor(readonly code: string, /** Found by quick match, so it starts by itself. */ readonly open: boolean, arena: ArenaId, private readonly seed: () => number = () => (Math.random() * 2 ** 31) | 0) { this.arena = arena; }

  get size() { return this.seats.filter(Boolean).length; }
  private get matchId() { return `${this.code}-${this.count}`; }
  get host() { return this.seats[0] ? 0 : 1; }
  slotOf(id: string) { return this.seats.findIndex((s) => s?.player.id === id); }
  join(player: Player, warrior: WarriorId): number {
    const slot = this.seats.findIndex((s) => !s); if (slot < 0 || this.phase !== 'waiting') return -1;
    this.seats[slot] = { player, warrior, ready: this.open, again: false, queue: [], last: { ...NO_INPUT }, seen: 0, view: 0, grace: Room.graceSeconds * 60 };
    this.tell(); this.maybeStart(); return slot;
  }
  pick(id: string, p: { warrior?: WarriorId; arena?: ArenaId; ready?: boolean }) {
    const slot = this.slotOf(id), s = this.seats[slot]; if (!s || this.phase !== 'waiting') return;
    if (p.warrior && !s.ready) s.warrior = p.warrior;
    if (p.arena && slot === this.host) { if (p.arena !== this.arena) for (const o of this.seats) if (o && o !== s) o.ready = false; this.arena = p.arena; }
    if (p.ready !== undefined) s.ready = p.ready; this.tell(); this.maybeStart();
  }
  /** Two people with one name would be impossible to tell apart. */
  private nameOf(slot: number) { const s = this.seats[slot]!, twin = slot === 1 && this.seats[0]?.player.name === s.player.name; return twin ? `${s.player.name.slice(0, 16)} 2` : s.player.name; }
  private maybeStart() { if (this.seats.every((s) => s?.ready)) this.start(); }
  private start() {
    this.world = createWorld({ arena: this.arena, mode: 'duel', seed: this.seed(), fighters: this.seats.map((s, i) => ({ warrior: s!.warrior, name: this.nameOf(i), team: i })) });
    this.phase = 'fighting'; this.count++; this.events = []; this.trail = []; this.holding = -1;
    this.seats.forEach((s) => { Object.assign(s!, { queue: [], last: { ...NO_INPUT }, seen: 0, view: 0, again: false, grace: Room.graceSeconds * 60 }); });
    this.tell(); const world = pack(this.world); this.seats.forEach((s, me) => s!.player.send('start', { me, match: this.matchId, world }));
  }
  /** Takes inputs in order. A repeated or older number is dropped, and the queue can never grow without end. */
  input(id: string, list: readonly WireInput[], view: number) {
    const s = this.seats[this.slotOf(id)]; if (!s || this.phase !== 'fighting' || !this.world) return;
    for (const raw of list) { const i = fromWire(raw); if (i.seq <= s.seen || i.seq > s.seen + 600) continue; s.seen = i.seq; s.queue.push(i); }
    if (s.queue.length > NET.queueHard) s.queue.splice(0, s.queue.length - NET.queueHard);
    s.view = Math.min(this.world.tick, Math.max(s.view, view));
  }
  rematch(id: string) {
    const s = this.seats[this.slotOf(id)]; if (!s || this.phase !== 'after') return; s.again = true;
    if (this.seats.every((o) => o?.again)) { this.start(); return; } this.tell();
  }
  chat(id: string, text: string) {
    const from = this.slotOf(id), s = this.seats[from]; if (!s) return;
    const clean = text.replace(/[\u0000-\u001f\u007f\u202a-\u202e]/g, '').trim(); if (clean) this.all('chat', { from, name: this.nameOf(from), text: clean });
  }
  leave(id: string) {
    const slot = this.slotOf(id), s = this.seats[slot]; if (!s) return; this.seats[slot] = null; s.player.send('room', null);
    if (this.phase === 'fighting' && this.world) { this.forfeit(slot); this.all('notice', { text: `${s.player.name} left the match.` }); } else if (this.phase === 'after') this.all('notice', { text: `${s.player.name} left.` });
    for (const o of this.seats) if (o && this.phase === 'waiting') o.ready = false; this.tell();
  }
  /** Someone's line dropped. Nobody can be ready while they are away. */
  away(id: string) { const s = this.seats[this.slotOf(id)]; if (!s) return; if (this.phase === 'waiting' && !this.open) s.ready = false; this.tell(); }
  /** The match is handed to the other side; the world still plays its ending. */
  private forfeit(slot: number) { const m = this.world!.match; if (m.phase === 'matchEnd') return; m.phase = 'matchEnd'; m.t = 0; m.winner = 1 - slot; this.events.push([this.world!.tick, { type: 'matchEnd', winner: 1 - slot }]); this.snapshot(); }
  /** A dropped player is back on a new line: send them everything. */
  welcomeBack(id: string) { const s = this.seats[this.slotOf(id)]; if (!s) return; this.tell(); if (this.phase === 'fighting' && this.world) { s.queue = []; s.seen = 0; s.last = { ...NO_INPUT }; s.view = this.world.tick; s.player.send('start', { me: this.slotOf(id), match: this.matchId, world: pack(this.world) }); } }

  /** One sixtieth of a second. */
  step() {
    this.emptyFor = this.seats.some((s) => s?.player.here) ? 0 : this.emptyFor + 1;
    const w = this.world; if (this.phase !== 'fighting' || !w) return;
    if (w.match.phase !== 'matchEnd') {
      const gone = this.seats.findIndex((s) => s && !s.player.here);
      if (gone >= 0) {
        const s = this.seats[gone]!; if (this.holding !== gone || s.grace % 60 === 0) { this.holding = gone; this.all('hold', { name: s.player.name, left: Math.ceil(s.grace / 60) }); }
        if (--s.grace > 0) return; this.holding = -1; this.all('hold', null); this.forfeit(gone); this.all('notice', { text: `${s.player.name} did not come back.` }); return;
      }
      if (this.holding >= 0) { this.holding = -1; this.all('hold', null); }
    }
    const inputs: Record<number, Input> = {}; this.seats.forEach((s, i) => { inputs[i] = s ? next(s) : { ...NO_INPUT }; });
    this.trail.push({ tick: w.tick, at: w.fighters.map((f) => [f.x, f.y, f.z]) }); if (this.trail.length > NET.maxRewind + 2) this.trail.shift();
    for (const e of stepWorld(w, inputs, this.rewind)) this.events.push([w.tick, e]);
    if (w.tick % NET.snapshotEvery === 0) this.snapshot();
    if (w.match.phase === 'matchEnd' && w.match.t > 200) { this.phase = 'after'; this.snapshot(); this.tell(); }
  }
  /** Where a victim stood on the attacker's screen, but never further back than the limit. */
  private readonly rewind = (id: number, by: number) => {
    const s = this.seats[by], w = this.world!; if (!s || id === by) return null; const want = Math.max(w.tick - NET.maxRewind, s.view); if (want >= w.tick - 1) return null;
    const t = this.trail.find((e) => e.tick >= want); if (!t?.at[id]) return null; const [x, y, z] = t.at[id]; return { x, y, z };
  };
  private snapshot() { const w = this.world!, world = pack(w); this.seats.forEach((s) => { if (s?.player.here) s.player.send('snap', { tick: w.tick, ack: s.last.seq, world, events: this.events }); }); this.events = []; }
  private all: Send = (type, data) => { for (const s of this.seats) if (s?.player.here) s.player.send(type, data); };
  info(slot: number): RoomInfo { return { code: this.code, open: this.open, arena: this.arena, phase: this.phase, host: this.host, you: slot, seats: this.seats.flatMap((s, i): Seat[] => (s ? [{ slot: i, name: this.nameOf(i), warrior: s.warrior, ready: s.ready, here: s.player.here, again: s.again }] : [])) }; }
  tell() { this.seats.forEach((s, i) => { if (s?.player.here) s.player.send('room', this.info(i)); }); }
}
/** One input per tick, whatever was sent: nobody can move faster by sending more. A backlog is folded, keeping every press. */
function next(s: Sitting): Input {
  const a = s.queue.shift(); if (!a) return s.last;
  if (s.queue.length >= NET.queueSoft) { const b = s.queue.shift()!; s.last = { ...b, buttons: a.buttons | b.buttons }; } else s.last = a; return s.last;
}
