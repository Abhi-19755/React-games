import { CloseCode, matchMaker, Room, ServerError, type Client } from '@colyseus/core';
import {
  ARENA_ORDER, cleanName, CODE_LENGTH, CODE_LETTERS, Duel, isFighterId, isWireInput, PROTOCOL, RECONNECT_SECONDS, SNAPSHOT_EVERY, TICK, unpackInput,
  type CombatEvent, type JoinOptions, type Lobby, type Seat, type Snapshot, type WireInput,
} from '@voltgrave/shared';

/** Inputs held for one player. Beyond this the oldest are folded together, so a flood gains nothing. */
const MAX_QUEUE = 10;
/** Ticks without input before a player is treated as having let go of everything. */
const STARVED = 20;
const LOAD_TIMEOUT = 25_000;

interface Player { client: Client; seat: 0 | 1; queue: WireInput[]; held: WireInput; ack: number; starved: number; loaded: boolean }
const NOTHING: WireInput = [0, 0, 0, 0];

/**
 * One match between two people. This process owns health, damage, rounds and victory.
 * Clients send button presses and cosmetic choices, and there is no message that can carry anything else.
 */
export class DuelRoom extends Room {
  override maxClients = 2;
  override maxMessagesPerSecond = 90;
  override patchRate = null;
  private code: string | null = null;
  private lobby: Lobby = { phase: 'waiting', code: null, arena: 'stormdeck', seats: [null, null], winner: null, forfeit: false };
  private players = new Map<string, Player>();
  private duel: Duel | null = null;
  private events: CombatEvent[] = [];
  private bank = 0;
  private ticks = 0;
  private loading: { clear(): void } | null = null;

  override async onCreate(options: Partial<JoinOptions>) {
    if (options.private) { this.code = await freeCode(); this.roomId = this.code; await this.setPrivate(true); this.lobby.code = this.code; }

    this.onMessage('input', (client, batch: unknown) => {
      const p = this.players.get(client.sessionId); if (!p || !this.duel || !Array.isArray(batch) || batch.length > 12) return;
      for (const w of batch) {
        // Sequence numbers only go up. Repeats and rewinds are dropped.
        if (!isWireInput(w) || w[0] <= (p.queue.at(-1)?.[0] ?? p.ack)) continue;
        p.queue.push(w);
        if (p.queue.length > MAX_QUEUE) { const old = p.queue.shift()!; p.queue[0] = [p.queue[0][0], p.queue[0][1], p.queue[0][2], p.queue[0][3] | old[3]]; }
      }
    });
    this.onMessage('fighter', (client, id: unknown) => { const s = this.seatOf(client); if (s && isFighterId(id) && !s.ready && this.lobby.phase !== 'loading' && this.lobby.phase !== 'fight') { s.fighter = id; this.tell(); } });
    this.onMessage('ready', (client, on: unknown) => {
      const s = this.seatOf(client); if (!s || this.lobby.phase !== 'select') return;
      s.ready = on === true; if (this.lobby.seats.every((x) => x?.ready && x.online)) this.prepare(); else this.tell();
    });
    this.onMessage('loaded', (client) => {
      const p = this.players.get(client.sessionId); if (!p || this.lobby.phase !== 'loading') return;
      p.loaded = true; if (this.players.size === 2 && [...this.players.values()].every((x) => x.loaded)) this.begin();
    });
    this.onMessage('rematch', (client) => {
      const s = this.seatOf(client); if (!s || this.lobby.phase !== 'result' || this.lobby.forfeit) return;
      s.rematch = true; if (this.lobby.seats.every((x) => x?.rematch)) { this.lobby.seats.forEach((x) => { x!.rematch = false; x!.ready = false; }); this.drop(); this.lobby.phase = 'select'; this.lobby.winner = null; } this.tell();
    });
    this.onMessage('ping', (client, t: unknown) => { if (typeof t === 'number') client.send('pong', t); });
    // Measured here rather than taken from the room clock, which other timers also advance.
    let last = performance.now();
    this.setSimulationInterval(() => { const now = performance.now(); this.run(now - last); last = now; }, 1000 / 60);
  }

  override onAuth(_client: Client, options: Partial<JoinOptions>) {
    if (options?.protocol !== PROTOCOL) throw new ServerError(4001, 'This page and the server are on different versions. Reload the page and try again.');
    return true;
  }

  override onJoin(client: Client, options: Partial<JoinOptions>) {
    const seat = this.lobby.seats[0] ? 1 : 0;
    this.players.set(client.sessionId, { client, seat, queue: [], held: NOTHING, ack: 0, starved: 0, loaded: false });
    this.lobby.seats[seat] = { name: cleanName(options.name), fighter: isFighterId(options.fighter) ? options.fighter : 'kiln', ready: false, online: true, rematch: false };
    if (this.players.size === 2) this.lobby.phase = 'select';
    client.send('seat', seat); this.tell();
  }

  /** The connection broke without the player choosing to leave. */
  override async onDrop(client: Client) {
    const s = this.seatOf(client), p = this.players.get(client.sessionId); if (!s || !p) return;
    s.online = false; s.ready = false; p.queue = []; p.held = NOTHING; this.tell();
    // Some hosts cut every connection after a few minutes, so even someone waiting gets a moment to come back.
    const grace = this.lobby.phase === 'waiting' || this.lobby.phase === 'result' ? 8 : RECONNECT_SECONDS;
    try { await this.allowReconnection(client, grace); } catch { /* they did not come back: onLeave follows */ }
  }
  override onReconnect(client: Client) {
    const s = this.seatOf(client), p = this.players.get(client.sessionId); if (!s || !p) return;
    s.online = true; p.client = client; p.starved = 0; client.send('seat', p.seat);
    if (this.lobby.phase === 'loading') p.loaded = false;
    this.tell(); if (this.duel) this.snapshot();
  }

  override onLeave(client: Client) {
    const p = this.players.get(client.sessionId); if (!p) return;
    this.players.delete(client.sessionId); const during = this.lobby.phase;
    this.lobby.seats[p.seat] = null;
    if (during === 'fight' || during === 'loading') { this.lobby.phase = 'result'; this.lobby.winner = 1 - p.seat; this.lobby.forfeit = true; this.stopLoading(); this.drop(); void this.lock(); }
    else if (during === 'result') { this.lobby.forfeit = true; void this.lock(); }
    else { this.lobby.phase = 'waiting'; this.lobby.seats.forEach((s) => { if (s) s.ready = false; }); }
    this.tell();
  }
  override onDispose() { this.stopLoading(); this.drop(); }

  private seatOf(client: Client): Seat | null { const p = this.players.get(client.sessionId); return p ? this.lobby.seats[p.seat] : null; }
  private tell() { this.broadcast('lobby', this.lobby); }
  private drop() { this.duel?.dispose(); this.duel = null; }
  private stopLoading() { this.loading?.clear(); this.loading = null; }

  /** Both are ready: build the match, then wait for both browsers to have their models. */
  private prepare() {
    this.drop(); const [a, b] = this.lobby.seats as [Seat, Seat]; this.lobby.arena = ARENA_ORDER[Math.floor(Math.random() * ARENA_ORDER.length)]; this.duel = new Duel([a.fighter, b.fighter], this.lobby.arena);
    this.lobby.phase = 'loading'; this.lobby.winner = null; this.lobby.forfeit = false; this.events = []; this.bank = this.ticks = 0;
    for (const p of this.players.values()) Object.assign(p, { queue: [], held: NOTHING, ack: 0, starved: 0, loaded: false });
    this.tell(); this.stopLoading(); this.loading = this.clock.setTimeout(() => this.begin(), LOAD_TIMEOUT);
  }
  private begin() { this.stopLoading(); if (this.lobby.phase !== 'loading') return; this.lobby.phase = 'fight'; this.bank = 0; this.tell(); this.snapshot(); }

  private run(ms: number) {
    if (this.lobby.phase !== 'fight' || !this.duel) return;
    // Nobody gets beaten while they are gone. The clock and the fight both wait.
    if (this.lobby.seats.some((s) => !s?.online)) { this.bank = 0; return; }
    this.bank = Math.min(this.bank + ms / 1000, 0.25);
    while (this.bank >= TICK && this.duel) {
      this.bank -= TICK; const [a, b] = this.bySeat(); this.take(a); this.take(b);
      this.events.push(...this.duel.step(unpackInput(a.held), unpackInput(b.held)));
      if (++this.ticks % SNAPSHOT_EVERY === 0) this.snapshot();
      if (this.duel.director.finished) { this.snapshot(); this.lobby.phase = 'result'; this.lobby.winner = this.duel.director.winner; this.tell(); return; }
    }
  }
  private bySeat() { const list = [...this.players.values()]; return [list.find((p) => p.seat === 0)!, list.find((p) => p.seat === 1)!] as const; }

  /** One input per tick, whatever the client sends. Sending faster does not make anyone faster. */
  private take(p: Player) {
    const next = p.queue.shift();
    if (next) { p.held = next; p.ack = next[0]; p.starved = 0; } else if (++p.starved > STARVED) p.held = NOTHING;
  }
  private snapshot() {
    if (!this.duel || this.players.size < 2) return; const [a, b] = this.bySeat();
    const snap: Snapshot = { state: this.duel.save(), ack: [a.ack, b.ack], queue: [a.queue.length, b.queue.length], held: [a.held, b.held], events: this.events };
    this.broadcast('snap', snap); this.events = [];
  }
}

async function freeCode(): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');
    if (!(await matchMaker.query({ roomId: code })).length) return code;
  }
  throw new ServerError(CloseCode.WITH_ERROR, 'No room codes are free right now. Try again in a moment.');
}
