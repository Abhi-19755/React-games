import type { Client, Room } from '@colyseus/sdk';
import { cleanCode, CODE_LENGTH, PROTOCOL, ROOM, type FighterId, type JoinOptions } from '@voltgrave/shared';

const TOKEN = 'voltgrave.rejoin';
let endpoint: Promise<string | null> | undefined;

/**
 * Finds the game server: an explicit VITE_SERVER_URL, the dev server's neighbour, or whoever served this page.
 * Resolves to null when there is none, so the menu can say so instead of failing on click.
 */
export function findServer(): Promise<string | null> {
  return (endpoint ??= (async () => {
    const set = import.meta.env.VITE_SERVER_URL as string | undefined;
    const base = set || (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:2567` : new URL('.', location.href).href.replace(/\/$/, ''));
    try {
      const url = base.replace(/^ws/, 'http'), res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(set ? 45_000 : 15_000) }), info = await res.json();
      return info.game === 'voltgrave' ? url : null;
    } catch { return null; }
  })());
}
/** Forget a failed lookup, so "Try again" really does. */
export const forgetServer = () => { endpoint = undefined; };

const explain = (e: unknown): string => {
  const m = e instanceof Error ? e.message : String(e);
  if (/version/i.test(m)) return m;
  if (/not found|invalid.*room|locked|full|no rooms/i.test(m)) return 'That room does not exist, or it is already full. Check the code with your friend.';
  if (/expired|reconnect/i.test(m)) return 'That match has already ended.';
  return 'Could not reach the server. Check your connection and try again.';
};

/** Gets you into a room. What happens once you are there is MultiplayerManager's business. */
export class MatchmakingManager {
  private async client() { const url = await findServer(); if (!url) { forgetServer(); throw new Error('Could not reach the server. Check your connection and try again.'); } 
    // Only people who play online download the networking library.
    const { Client } = await import('@colyseus/sdk'); return new Client(url);
  }
  private async enter(how: (c: Client) => Promise<Room>): Promise<Room> { 
    const c = await this.client();
    // A serverless host can answer from a copy of the server that has never heard of the room. Asking again usually finds the right one.
    for (let tries = 0; ; tries++) try { return await how(c); } catch (e) {
      if (tries >= 2 || !/not found|invalid.*room|seat|expired/i.test(e instanceof Error ? e.message : String(e))) throw new Error(explain(e));
      await new Promise((r) => { setTimeout(r, 350); });
    }
  }
  private options(name: string, fighter: FighterId): JoinOptions { return { protocol: PROTOCOL, name, fighter }; }

  quick(name: string, fighter: FighterId) { return this.enter((c) => c.joinOrCreate(ROOM, this.options(name, fighter))); }
  create(name: string, fighter: FighterId) { return this.enter((c) => c.create(ROOM, { ...this.options(name, fighter), private: true })); }
  join(code: string, name: string, fighter: FighterId) {
    const c = cleanCode(code); if (c.length !== CODE_LENGTH) return Promise.reject(new Error(`Room codes have ${CODE_LENGTH} characters.`));
    return this.enter((x) => x.joinById(c, this.options(name, fighter)));
  }
  /** A reload mid-match leaves a token behind for this tab. */
  static remember(token: string | null) { try { if (token) sessionStorage.setItem(TOKEN, token); else sessionStorage.removeItem(TOKEN); } catch { /* private mode */ } }
  static pending(): string | null { try { return sessionStorage.getItem(TOKEN); } catch { return null; } }
  rejoin(token: string) { return this.enter((c) => c.reconnect(token)); }
}
