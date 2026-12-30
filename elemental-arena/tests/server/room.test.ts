import { type RoomInfo, NET, pack, type ServerMessages, type Snapshot, type WireInput } from '@ea/protocol';
import { BTN, type World } from '@ea/simulation';
import { describe, expect, it } from 'vitest';
import { cleanName, Lobby } from '../../apps/server/src/lobby';
import { Room, type Player } from '../../apps/server/src/room';

type Box = { [K in keyof ServerMessages]: ServerMessages[K][] };
const person = (id: string): Player & { box: Box } => { const box: Box = { room: [], queue: [], start: [], snap: [], chat: [], notice: [], hold: [] }; return { id, name: id, here: true, box, send: (k, d) => { (box[k] as unknown[]).push(structuredClone(d)); } }; };
const table = () => { const r = new Room('ABCDE', false, 'temple', () => 7), a = person('a'), b = person('b'); r.join(a, 'agni'); r.join(b, 'varuna'); r.pick('a', { ready: true }); r.pick('b', { ready: true }); return { r, a, b, w: () => r.world as World }; };
const go = (r: Room, n: number, each?: (t: number) => void) => { for (let t = 0; t < n; t++) { each?.(t); r.step(); } };
const live = (r: Room) => { r.world!.match.phase = 'fight'; r.world!.match.t = 0; };
const last = <T>(l: T[]) => l[l.length - 1];

describe('a room', () => {
  it('starts only when both are there and ready', () => { const r = new Room('ABCDE', false, 'temple'), a = person('a'), b = person('b'); r.join(a, 'agni'); r.pick('a', { ready: true }); expect(r.phase).toBe('waiting'); r.join(b, 'vayu'); expect(r.phase).toBe('waiting'); r.pick('b', { ready: true }); expect(r.phase).toBe('fighting'); expect(a.box.start[0].me).toBe(0); expect(b.box.start[0].me).toBe(1); expect(r.join(person('c'), 'agni')).toBe(-1); });
  it('lets only the host choose the arena, and asks the guest again after a change', () => { const r = new Room('ABCDE', false, 'temple'), a = person('a'), b = person('b'); r.join(a, 'agni'); r.join(b, 'vayu'); r.pick('b', { ready: true, arena: 'volcano' }); expect(r.arena).toBe('temple'); r.pick('a', { arena: 'volcano' }); expect(r.arena).toBe('volcano'); expect((last(b.box.room) as RoomInfo).seats[1].ready).toBe(false); });
  it('uses one input a tick however many are sent', () => {
    const run = (perTick: number) => { const { r, w } = table(); live(r); let seq = 0; const z = w().fighters[0].z; go(r, 60, () => r.input('a', Array.from({ length: perTick }, (): WireInput => [++seq, 0, -1, 0, 0, -1]), w().tick)); return z - w().fighters[0].z; };
    expect(run(10)).toBeCloseTo(run(1), 1);
  });
  it('drops repeated and old inputs', () => { const { r, w } = table(); live(r); r.input('a', [[5, 0, 0, 0, 0, -1]], 0); r.input('a', [[5, 0, 0, 0, BTN.jump, -1], [3, 0, 0, 0, BTN.jump, -1]], 0); go(r, 6); expect(w().fighters[0].state).toBe('IDLE'); expect(last(r.phase === 'fighting' ? [w()] : []).fighters[0].input.seq).toBe(5); });
  it('keeps a press when it folds a backlog', () => { const { r, w } = table(); live(r); r.input('a', Array.from({ length: 12 }, (_, i): WireInput => [i + 1, 0, 0, 0, i === 0 ? BTN.jump : 0, -1]), 0); go(r, 3); expect(['JUMP', 'FALL']).toContain(w().fighters[0].state); });
  it('scales a movement that is too long', () => { const run = (mx: number, mz: number) => { const { r, w } = table(); live(r); const f = { ...w().fighters[0] }; let s = 0; go(r, 40, () => r.input('a', [[++s, mx, mz, 0, 0, -1]], 0)); return Math.hypot(w().fighters[0].x - f.x, w().fighters[0].z - f.z); }; expect(run(1, -1)).toBeLessThan(run(0, -1) * 1.08); });
  it('tests a blow against where the victim was, but not further back than the limit', () => {
    const hit = (behind: number) => { const { r, w } = table(); live(r); const [p, q] = w().fighters; Object.assign(p, { x: 0, z: 0.55, yaw: Math.PI }); Object.assign(q, { x: 0, z: -0.55, yaw: 0 }); let s = 0; go(r, 30, (t) => { if (t >= 5) q.z = -5; r.input('a', [[++s, 0, 0, Math.PI, t === 0 ? BTN.light : 0, 1]], w().tick - behind); }); return w().fighters[0].stats.hits > 0; };
    expect(hit(0)).toBe(false); expect(hit(9)).toBe(true); const far = hit(60), limit = hit(NET.maxRewind); expect(far).toBe(limit);
  });
  it('holds the match for someone who dropped, then gives it to the other', () => {
    const { r, a, b, w } = table(); live(r); go(r, 10); b.here = false; const at = w().tick; go(r, 120); expect(w().tick).toBe(at); expect(last(a.box.hold)).toMatchObject({ name: 'b' });
    b.here = true; r.welcomeBack('b'); expect(b.box.start).toHaveLength(2); expect(b.box.start[1].match).toBe(b.box.start[0].match); go(r, 10); expect(w().tick).toBe(at + 10); expect(last(a.box.hold)).toBeNull();
    b.here = false; go(r, NET.graceSeconds * 60); expect(w().match.phase).toBe('matchEnd'); expect(w().match.winner).toBe(0); go(r, 260); expect(r.phase).toBe('after');
  });
  it('gives the match away when someone leaves', () => { const { r, a, w } = table(); live(r); r.leave('b'); expect(w().match.winner).toBe(0); expect(last(a.box.notice).text).toContain('b left'); });
  it('fights again only when both ask', () => { const { r, a, w } = table(); live(r); w().match.phase = 'matchEnd'; w().match.t = 0; go(r, 260); expect(r.phase).toBe('after'); r.rematch('a'); expect(r.phase).toBe('after'); r.rematch('b'); expect(r.phase).toBe('fighting'); expect(a.box.start).toHaveLength(2); expect(a.box.start[1].match).not.toBe(a.box.start[0].match); expect(w().match.round).toBe(1); });
  it('does not tell anyone the seed or the plans of the computer', () => { const { r, a } = table(); go(r, 4); const s = last(a.box.snap) as Snapshot; expect(s.world.seed).toBe(0); expect(s.world.brains).toEqual({}); expect(a.box.start[0].world.seed).toBe(0); });
  it('keeps a snapshot small', () => { const { r, w } = table(); live(r); go(r, 30); expect(JSON.stringify(pack(w())).length).toBeLessThan(6000); });
  it('strips control characters from chat', () => { const { r, b } = table(); r.chat('a', 'hi\u0007 \u202ethere\n'); expect(b.box.chat[0].text).toBe('hi there'); r.chat('a', '\n'); expect(b.box.chat).toHaveLength(1); });
});
describe('the lobby', () => {
  const lobby = () => { const l = new Lobby(3), join = (n: string) => { const box = person(n); return { box: box.box, ...l.enter(n, undefined, box.send) }; }; return { l, join }; };
  it('pairs the first two who look for a match', () => { const { l, join } = lobby(), a = join('a'), b = join('b'); l.quick(a.player.id, 'agni'); expect(last(a.box.queue).waiting).toBe(true); l.quick(b.player.id, 'vayu'); expect(a.box.start).toHaveLength(1); expect(b.box.start).toHaveLength(1); expect(l.rooms.size).toBe(1); });
  it('does not pair someone with themselves or with someone who has gone', () => { const { l, join } = lobby(), a = join('a'), b = join('b'); l.quick(a.player.id, 'agni'); l.quick(a.player.id, 'agni'); expect(l.rooms.size).toBe(0); l.drop(a.player.id); l.quick(b.player.id, 'vayu'); expect(l.rooms.size).toBe(0); });
  it('opens a room, lets one friend in and closes it when empty', () => { const { l, join } = lobby(), [a, b, c] = ['a', 'b', 'c'].map(join); expect(l.create(a.player.id, 'agni', 'forest')).toBeNull(); const code = [...l.rooms.keys()][0]; expect(l.join(b.player.id, 'ZZZZZ', 'agni')).toContain('No room'); expect(l.join(b.player.id, code, 'agni')).toBeNull(); expect(l.join(c.player.id, code, 'agni')).toContain('full'); l.leave(a.player.id); l.leave(b.player.id); expect(l.rooms.size).toBe(0); });
  it('gives a seat back to the right person only', () => { const { l, join } = lobby(), a = join('a'), b = join('b'); l.quick(a.player.id, 'agni'); l.quick(b.player.id, 'vayu'); l.drop(a.player.id); expect(l.enter('x', 'wrong', () => undefined).resumed).toBe(false); const back = l.enter('a', a.player.token, () => undefined); expect(back.resumed).toBe(true); expect(back.player.id).toBe(a.player.id); });
  it('keeps a waiting seat through a short drop, and gives it up after a long one', () => { const { l, join } = lobby(), a = join('a'), b = join('b'); l.create(a.player.id, 'agni', 'temple'); const r = [...l.rooms.values()][0]; l.join(b.player.id, r.code, 'vayu'); r.pick(b.player.id, { ready: true }); l.drop(b.player.id); l.sweep(); expect(r.size).toBe(2); expect((last(a.box.room) as RoomInfo).seats[1]).toMatchObject({ here: false, ready: false }); expect(l.enter('b', b.player.token, () => undefined).resumed).toBe(true); l.drop(b.player.id); l.sweep(Date.now() + 16_000); expect(r.size).toBe(1); });
  it('refuses more rooms than it can run', () => { const { l, join } = lobby(); for (const n of ['a', 'b', 'c']) expect(l.create(join(n).player.id, 'agni', 'temple')).toBeNull(); expect(l.create(join('d').player.id, 'agni', 'temple')).toContain('full'); });
  it('cleans names', () => { expect(cleanName('  <b>Ravi</b>  ')).toBe('bRavib'); expect(cleanName('अर्जुन')).toBe('अर्जुन'); expect(cleanName('\u202e\n')).toBe('Wanderer'); expect(cleanName('x'.repeat(60))).toHaveLength(18); });
});
