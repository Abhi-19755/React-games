import { ARENAS, MOVES, WARRIORS, type WarriorId } from '@ea/config';
import type { GameEvent, World } from '@ea/simulation';
import { elementSound, sfx } from './sounds';

const VOICE: Record<WarriorId, number> = { agni: 250, varuna: 150, prithvi: 98, vayu: 290, vidyut: 172 };
/** Gives every event of the fight its sound. */
export function playEvents(events: readonly GameEvent[], w: World, me: number) {
  const at = (id: number) => { const f = w.fighters.find((o) => o.id === id); return f ? { x: f.x, z: f.z } : null; }, who = (id: number) => w.fighters.find((o) => o.id === id);
  for (const e of events) switch (e.type) {
    case 'swing': { const f = who(e.by); if (!f) break; const m = MOVES[f.warrior][e.move], heavy = m.startup > 13; sfx.swing(at(e.by), heavy); if (heavy || Math.random() < 0.35) sfx.effort(at(e.by), VOICE[f.warrior], heavy); break; }
    case 'hit': sfx.hit(e, e.heavy); if (e.element && e.heavy) elementSound(e.element, e, 0.5); if (e.damage > 9) { const f = who(e.to); if (f) sfx.effort(e, VOICE[f.warrior] * 0.86, true); } break;
    case 'blocked': sfx.thud(e); if (e.element === 'earth') sfx.hit(e, false); break; case 'parry': sfx.clang(e, true); sfx.divine(e, true); break; case 'guardBreak': sfx.break(at(e.to)); sfx.clang(at(e.to), false); break;
    case 'perfectDodge': sfx.wind(at(e.by)); sfx.divine(at(e.by), true); break; case 'absorbed': sfx.water(at(e.to), e.broke ? 4 : 1); break;
    case 'cast': { const f = who(e.by); if (!f) break; sfx.effort(at(e.by), VOICE[f.warrior], e.slot === 4); if (e.slot === 4) { sfx.divine(at(e.by), true, true); sfx.gong(true); } break; }
    case 'release': { const f = who(e.by); if (!f) break; const a = e.slot === 4 ? WARRIORS[f.warrior].ultimate : WARRIORS[f.warrior].abilities[e.slot]; if (a.id === 'frozenGround') sfx.ice(e, 4); else if (a.id === 'chainLightning' || a.id === 'lightningSpear') sfx.thunder(at(e.by), 1); else if (a.id !== 'thunderCounter') elementSound(WARRIORS[f.warrior].element, at(e.by), 1.2); break; }
    case 'shotEnd': if (e.kind === 'fireball') sfx.fire(e, 3); else if (e.kind === 'rock') { sfx.quake(e, 2); sfx.break(e); } else if (e.kind === 'waterBlade') sfx.water(e, 2); else if (e.kind === 'spear') sfx.thunder(e, 0.6); else sfx.wind(e); break;
    case 'boom': if (e.kind === 'phoenix') { sfx.fire(e, 6); sfx.quake(e, 6); } else if (e.kind === 'bolt') sfx.thunder(e, 2); else if (e.kind === 'lastBolt') { sfx.thunder(e, 6); sfx.quake(e, 5); } else if (e.kind === 'prisonBurst') { sfx.water(e, 6); sfx.quake(e, 3); } else if (e.kind === 'prison') sfx.water(e, 4); else if (e.kind === 'quake') { sfx.quake(e, 7); sfx.break(e); } else if (e.kind === 'pillar') sfx.quake(e, 2); else if (e.kind === 'ring') sfx.quake(e, 4); else if (e.kind === 'tornadoBurst') { sfx.wind(e); sfx.quake(e, 4); } else if (e.kind === 'geyser' || e.kind === 'infernoPunch') sfx.fire(e, 4); else if (e.kind === 'counter') sfx.thunder(e, 2); else if (e.kind === 'shock') sfx.quake(e, 1.4); else sfx.wind(e); break;
    case 'blink': sfx.thunder({ x: e.tx, z: e.tz }, 0.4); break; case 'whip': sfx.water(e, 1); sfx.swing(e, true); break; case 'reaction': if (e.id === 'electrified') sfx.thunder(e, 1); else if (e.id === 'molten' || e.id === 'wildfire') sfx.fire(e, 3); else if (e.id === 'steam') { sfx.water(e, 2); sfx.wind(e); } else if (e.id === 'grounded') sfx.clang(e, false); else sfx.wind(e); break;
    case 'wall': if (e.what === 'rise') sfx.quake(e, 2); else if (e.what === 'break') { sfx.break(e); sfx.quake(e, 2); } else sfx.thud(e); break; case 'propHit': sfx.thud(e); break; case 'propBreak': sfx.break(e); if (e.kind !== 'crate') sfx.quake(e, 2.4); break;
    case 'jump': case 'dodge': sfx.swing(at(e.by), false); break; case 'land': if (e.speed > 3) sfx.foot(at(e.by), ARENAS[w.arena].surface, e.speed > 10); break;
    case 'ko': sfx.gong(true); break; case 'round': sfx.gong(); break; case 'fight': sfx.conch(); break; case 'sudden': sfx.conch(); break; case 'matchEnd': if (e.winner === w.fighters.find((f) => f.id === me)?.team) sfx.win(); else sfx.lose(); break; case 'wave': sfx.conch(); break; default: break;
  }
}
/** Footsteps follow distance covered, so they keep time with the legs. */
export class Steps {
  private readonly run = new Map<number, number>();
  update(w: World, dt: number) { for (const f of w.fighters) { if (!f.grounded || !['WALK', 'RUN', 'SPRINT', 'BLOCK'].includes(f.state)) continue; const v = Math.hypot(f.vx, f.vz), d = (this.run.get(f.id) ?? 0) + v * dt, stride = 0.75 + v * 0.16; if (d >= stride) { sfx.foot({ x: f.x, z: f.z }, ARENAS[w.arena].surface, f.warrior === 'prithvi'); this.run.set(f.id, 0); } else this.run.set(f.id, d); } }
}
