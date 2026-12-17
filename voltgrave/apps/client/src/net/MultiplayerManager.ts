import type { Room } from '@colyseus/sdk';
import { create } from 'zustand';
import { Duel, Prediction, type CombatEvent, type FighterId, type Lobby, type PlayerInput, type Snapshot } from '@voltgrave/shared';
import { MatchmakingManager } from './MatchmakingManager';

export type Link = 'offline' | 'connecting' | 'online' | 'reconnecting';
interface NetState { link: Link; seat: 0 | 1; lobby: Lobby | null; ping: number; error: string; /** Changes with every new match, so the stage rebuilds. */ match: number }
export const useNet = create<NetState>(() => ({ link: 'offline', seat: 0, lobby: null, ping: 0, error: '', match: 0 }));

/** Owns the connection to one room: lobby messages, outgoing inputs, and the predicted copy of the match. */
class MultiplayerManager {
  readonly matchmaking = new MatchmakingManager();
  prediction: Prediction | null = null;
  private room: Room | null = null;
  private inbox: CombatEvent[] = [];
  private outbox: unknown[] = [];
  private pinger = 0;
  private attempt = 0;

  quick(name: string, fighter: FighterId) { return this.connect(() => this.matchmaking.quick(name, fighter)); }
  create(name: string, fighter: FighterId) { return this.connect(() => this.matchmaking.create(name, fighter)); }
  join(code: string, name: string, fighter: FighterId) { return this.connect(() => this.matchmaking.join(code, name, fighter)); }
  rejoin(token: string) { return this.connect(() => this.matchmaking.rejoin(token)); }

  private async connect(how: () => Promise<Room>): Promise<boolean> {
    const mine = ++this.attempt; useNet.setState({ link: 'connecting', error: '', lobby: null });
    try {
      const room = await how();
      // Cancelled while we were waiting.
      if (mine !== this.attempt) { void room.leave(); return false; }
      this.attach(room); return true;
    } catch (e) { if (mine === this.attempt) { MatchmakingManager.remember(null); useNet.setState({ link: 'offline', error: (e as Error).message }); } return false; }
  }

  private attach(room: Room) {
    this.room = room; MatchmakingManager.remember(room.reconnectionToken); room.reconnection.minUptime = 1000;
    useNet.setState({ link: 'online', error: '' });
    room.onMessage('seat', (seat: 0 | 1) => useNet.setState({ seat }));
    room.onMessage('lobby', (lobby: Lobby) => this.onLobby(lobby));
    room.onMessage('snap', (s: Snapshot) => { if (this.prediction) this.inbox.push(...this.prediction.receive(s)); });
    room.onMessage('pong', (t: number) => useNet.setState((s) => { const p = performance.now() - t; return { ping: s.ping ? s.ping * 0.7 + p * 0.3 : p }; }));
    room.onDrop(() => useNet.setState({ link: 'reconnecting' }));
    room.onReconnect(() => { MatchmakingManager.remember(room.reconnectionToken); useNet.setState({ link: 'online' }); });
    room.onLeave(() => { if (this.room === room) this.end('The connection to the match was lost.'); });
    this.pinger = window.setInterval(() => room.send('ping', performance.now()), 1500);
  }

  private onLobby(lobby: Lobby) {
    const before = useNet.getState().lobby, [a, b] = lobby.seats;
    // A page that rejoined mid-fight has no copy of the match yet, so it builds one here too.
    if ((lobby.phase === 'loading' || lobby.phase === 'fight') && a && b && (!this.prediction || (lobby.phase === 'loading' && before?.phase !== 'loading'))) {
      this.prediction?.duel.dispose(); this.prediction = new Prediction(new Duel([a.fighter, b.fighter], lobby.arena), useNet.getState().seat); this.inbox = []; this.outbox = [];
      useNet.setState((s) => ({ match: s.match + 1 }));
    }
    useNet.setState({ lobby });
  }

  setFighter(id: FighterId) { this.room?.send('fighter', id); }
  setReady(on: boolean) { this.room?.send('ready', on); }
  loaded() { this.room?.send('loaded'); }
  rematch() { this.room?.send('rematch'); }

  /** One local tick: predict, queue the input for sending, and return what to show straight away. */
  advance(input: PlayerInput): CombatEvent[] {
    const out = this.prediction?.advance(input); if (!out) return [];
    this.outbox.push(out.wire); return out.events;
  }
  /** Call once per frame. */
  flush() { if (this.outbox.length && useNet.getState().link === 'online') this.room?.send('input', this.outbox.splice(0, 12)); }
  events() { return this.inbox.splice(0); }

  leave() { this.attempt++; const r = this.room; this.end(''); if (r) { r.reconnection.enabled = false; void r.leave(); } }
  private end(error: string) {
    clearInterval(this.pinger); this.room = null; MatchmakingManager.remember(null); const p = this.prediction; this.prediction = null; p?.duel.dispose(); this.inbox = []; this.outbox = [];
    useNet.setState({ link: 'offline', lobby: null, ping: 0, error });
  }
}
export const net = new MultiplayerManager();
