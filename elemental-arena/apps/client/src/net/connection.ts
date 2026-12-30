import { type ClientMessage, type Payload, PROTOCOL, type Reply, type RoomInfo, type ServerMessages } from '@ea/protocol';
import type { WarriorId, ArenaId } from '@ea/config';
import type { Socket } from 'socket.io-client';
import { create } from 'zustand';
import { assets } from '../game/characters/assets';
import { useGame, useRecord } from '../stores/game';
import { OnlineSession } from './online';

interface Line { from: number; name: string; text: string; key: number }
interface NetState { status: 'off' | 'connecting' | 'ready' | 'failed' | 'lost'; room: RoomInfo | null; waiting: boolean; error: string | null; lines: Line[]; muted: boolean; hold: ServerMessages['hold']; ping: number }
export const useNet = create<NetState>()(() => ({ status: 'off', room: null, waiting: false, error: null, lines: [], muted: false, hold: null, ping: 0 }));

let socket: Socket | null = null, session: OnlineSession | null = null, beat = 0, lines = 0, noticeTimer = 0;
/** Remembered for this tab only, so that a reload comes back to the same seat. */
const TOKEN = 'elemental-arena-seat';
const seat = { get: () => { try { return sessionStorage.getItem(TOKEN) ?? undefined; } catch { return undefined; } }, set: (t: string) => { try { sessionStorage.setItem(TOKEN, t); } catch { /* Private windows may refuse. */ } } };
/** Set while a match runs, so that a reload goes straight back to it. */
const FIGHTING = 'elemental-arena-in-match';
const fighting = (on: boolean) => { try { if (on) sessionStorage.setItem(FIGHTING, '1'); else sessionStorage.removeItem(FIGHTING); } catch { /* Private windows may refuse. */ } };
export const wasFighting = () => { try { return sessionStorage.getItem(FIGHTING) === '1'; } catch { return false; } };
const notice = (text: string) => { useGame.setState({ notice: text }); clearTimeout(noticeTimer); noticeTimer = window.setTimeout(() => useGame.setState({ notice: null }), 4500); };
const send = <K extends ClientMessage>(type: K, data: Payload<K>) => { socket?.emit(type, data); };
const ask = async <K extends ClientMessage>(type: K, data: Payload<K>) => { useNet.setState({ error: null }); if (!socket?.connected) { useNet.setState({ error: 'Not connected.' }); return; } try { const r = (await socket.timeout(5000).emitWithAck(type, data)) as Reply<object>; if (!r.ok) useNet.setState({ error: r.error }); } catch { useNet.setState({ error: 'The server did not answer.' }); } };

function endSession() { session = null; const g = useGame.getState(); if (g.session?.kind === 'online' && !g.result) { g.session.dispose(); useGame.setState({ session: null, paused: false, screen: 'online' }); } }

export const net = {
  async connect() {
    if (socket) { if (!socket.connected) { useNet.setState({ status: 'connecting' }); socket.connect(); } return; } useNet.setState({ status: 'connecting', error: null });
    const { io } = await import('socket.io-client'), s = (socket = io(import.meta.env.VITE_SERVER_URL || undefined, { transports: ['websocket'], reconnectionDelay: 400, reconnectionDelayMax: 2500, timeout: 5000 })); let tries = 0;
    const on = <K extends keyof ServerMessages>(type: K, f: (d: ServerMessages[K]) => void) => s.on(type as string, f as (d: unknown) => void);
    s.on('connect', () => { tries = 0; void s.timeout(5000).emitWithAck('hello', { v: PROTOCOL, name: useRecord.getState().name, token: seat.get() }).then((r: Reply<{ token: string; resumed: boolean }>) => { if (!r.ok) { useNet.setState({ status: 'failed', error: r.error }); s.disconnect(); return; } seat.set(r.token); useNet.setState({ status: 'ready', error: null }); if (!r.resumed) { fighting(false); useNet.setState({ room: null, waiting: false, hold: null }); if (session) { notice('The match is no longer there.'); endSession(); } } }, () => s.disconnect().connect()); });
    s.on('connect_error', () => { if (++tries >= 3 && !session) { useNet.setState({ status: 'failed' }); s.disconnect(); } }); s.on('disconnect', (why) => { if (why === 'io client disconnect') return; useNet.setState({ status: 'lost' }); if (why === 'io server disconnect') { useNet.setState({ status: 'failed', error: 'The server closed the connection. The game may be open in another tab.' }); endSession(); } });
    on('room', (room) => { fighting(room?.phase === 'fighting'); useNet.setState((n) => ({ room, waiting: false, lines: room && n.room?.code === room.code ? n.lines : [] })); }); on('queue', (q) => useNet.setState({ waiting: q.waiting }));
    on('start', ({ me, match, world }) => {
      if (session?.match === match) { session.resume(world); useNet.setState({ hold: null }); return; }
      useGame.getState().session?.dispose(); const mine = (session = new OnlineSession(me, match, world, (i, view) => { if (s.connected) s.emit('input', { i, view }); })); useNet.setState({ hold: null });
      // After a reload the match is back before the models are.
      void assets.whenLoaded.then(() => { if (session === mine) useGame.setState({ session: mine, screen: 'fight', paused: false, result: null }); });
    });
    on('snap', (d) => session?.receive(d)); on('chat', (l) => { if (!useNet.getState().muted) useNet.setState((n) => ({ lines: [...n.lines, { ...l, key: ++lines }].slice(-30) })); }); on('notice', (n) => notice(n.text)); on('hold', (hold) => useNet.setState({ hold }));
    clearInterval(beat); beat = window.setInterval(() => { if (!s.connected) return; const t = performance.now(); void s.timeout(4000).emitWithAck('time', { t }).then(() => { const p = performance.now() - t, now = useNet.getState().ping, v = now ? now * 0.7 + p * 0.3 : p; useNet.setState({ ping: v }); if (session) session.ping = v; }, () => undefined); }, 1500);
  },
  /** Leaving the online screen closes the line: nobody stays connected by accident. */
  close() { fighting(false); clearInterval(beat); socket?.emit('leave', {}); socket?.disconnect(); socket = null; session = null; useNet.setState({ status: 'off', room: null, waiting: false, error: null, lines: [], hold: null, ping: 0 }); },
  quick: (warrior: WarriorId) => ask('quick', { warrior }), cancel: () => send('cancel', {}), create: (warrior: WarriorId, arena: ArenaId) => ask('create', { warrior, arena }),
  join(warrior: WarriorId, code: string) { return ask('join', { warrior, code }); }, pick: (p: Payload<'pick'>) => send('pick', p), chat: (text: string) => { const t = text.trim().slice(0, 120); if (t) send('chat', { text: t }); }, rematch: () => send('rematch', {}), leave() { session = null; fighting(false); send('leave', {}); },
  /** For tests: what the running match has had to correct. */
  debug: () => ({ corrections: session?.corrections ?? 0, worst: session?.worst ?? 0, pending: session?.pending.length ?? 0, ping: useNet.getState().ping }),
};
