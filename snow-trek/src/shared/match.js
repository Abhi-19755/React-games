// One running match. It has no idea whether it runs in Node or in the page.
import { makeMap, rng } from './map.js';
import { BLEED, COLD, GRACE, HELI, ITEMS, LOOT, MATCH_SECONDS, MONSTERS, NEED, RUN, SLOTS, SURVIVORS, TICK, WALK } from './rules.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const r1 = (v) => Math.round(v * 100) / 100;

export class Match {
  /** seats: [{ id, name, team: 's'|'m', kind, bot }] ; emit(message, playerId?) */
  constructor({ km, seed, seats, emit }) {
    this.map = makeMap(km, seed); this.emit = emit; this.rand = rng(seed ^ 0x5bd1e995); this.time = 0; this.over = null;
    this.weather = 'clear'; this.weatherAt = 100 + this.rand() * 80; this.nav = false; this.navAt = 12; this.exitAt = null; this.drops = []; this.dropId = 1; this.scentAt = GRACE;
    this.sites = new Map(this.map.sites.filter((s) => ['beacon', 'cache', 'hut'].includes(s.type)).map((s) => [s.id, { p: 0, open: false, found: false, noise: 0 }]));
    const lair = this.map.sites.find((s) => s.type === 'lair'); this.lair = lair; this.exit = this.map.sites.find((s) => s.type === 'exit');
    this.players = seats.map((q, i) => {
      const at = q.team === 's' ? this.map.camp : lair, a = i * 0.8, d = q.team === 's' ? 5 : 8, R = q.team === 's' ? SURVIVORS[q.kind] : MONSTERS[q.kind];
      return { ...q, R, x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d, yaw: a, mv: 0, hp: R.hp || 100, max: R.hp || 100, warm: 100, food: 100, inv: q.team === 's' ? [...R.kit, ...Array(SLOTS - R.kit.length).fill(null)] : [], state: 'ok', hold: 0, bleed: 0, revive: 0, hit: 0, skill: 0, hide: 0, stun: 0, slow: 0, exit: 0, seen: 0, allow: 6, task: 0, think: 0, anger: 0, rest: 0 };
    });
  }
  survivors(state) { return this.players.filter((p) => p.team === 's' && (!state || p.state === state)); }
  monsters() { return this.players.filter((p) => p.team === 'm'); }
  get(id) { return this.players.find((p) => p.id === id); }
  say(text, team) { for (const p of this.players) if (!p.bot && (!team || p.team === team)) this.emit({ t: 'say', text }, p.id); }
  fx(kind, x, z, extra) { this.emit({ t: 'fx', kind, x: r1(x), z: r1(z), ...extra }); }
  beacons() { return this.map.sites.filter((s) => s.type === 'beacon'); }
  done() { return this.beacons().filter((b) => this.sites.get(b.id).p >= 1).length; }

  // ---- messages from a player
  input(id, m) {
    const p = this.get(id); if (!p || this.over || typeof m !== 'object' || !m) return;
    if (m.t === 'in') {
      if (![m.x, m.z, m.yaw].every(Number.isFinite)) return; p.yaw = m.yaw; p.mv = Math.max(0, Math.min(2, m.mv | 0)); p.crouch = !!m.cr;
      if (p.state !== 'ok' || p.stun > 0) return;
      const d = Math.hypot(m.x - p.x, m.z - p.z); // nobody moves faster than their legs allow
      if (d <= p.allow) { p.allow -= d; p.x = m.x; p.z = m.z; } else this.emit({ t: 'fix', x: r1(p.x), z: r1(p.z) }, p.id);
    } else if (m.t === 'attack') this.attack(p); else if (m.t === 'ability') this.ability(p); else if (m.t === 'use') this.use(p, m.slot | 0); else if (m.t === 'drop') this.drop(p, m.slot | 0);
    else if (m.t === 'act') this.act(p); else if (m.t === 'hold') p.hold = m.on ? 0.6 : 0; else if (m.t === 'task') this.work(p, !!m.ok);
  }
  give(p, item) { const i = p.inv.indexOf(null); if (i < 0) return false; p.inv[i] = item; return true; }
  drop(p, i) { if (p.team !== 's' || p.state === 'dead' || !p.inv[i]) return; this.drops.push({ id: this.dropId++, item: p.inv[i], x: r1(p.x - Math.sin(p.yaw) * 1.2), z: r1(p.z - Math.cos(p.yaw) * 1.2) }); p.inv[i] = null; }
  act(p) { // E: pick up, open
    if (p.team !== 's' || p.state !== 'ok') return;
    const d = this.drops.find((q) => dist(q, p) < 2.4); if (d) { if (this.give(p, d.item)) { this.drops.splice(this.drops.indexOf(d), 1); this.emit({ t: 'say', text: `Picked up: ${ITEMS[d.item].name}` }, p.id); } else this.emit({ t: 'say', text: 'Your bag is full. Press G to drop something.' }, p.id); return; }
    const s = this.map.sites.find((q) => ((q.type === 'cache' && dist(q, p) < 3.4) || (q.type === 'hut' && dist(q, p) < 7)) && !this.sites.get(q.id).open);
    if (s) { this.sites.get(s.id).open = true; for (let k = 0; k < (s.type === 'hut' ? 3 : 2); k++) this.drops.push({ id: this.dropId++, item: LOOT[Math.floor(this.rand() * LOOT.length)], x: r1(p.x + (k - 0.5) * 0.8), z: r1(p.z + 0.7) }); this.emit({ t: 'say', text: 'Supplies found. Press E to take them.' }, p.id); }
  }
  use(p, i) {
    const it = p.inv[i]; if (p.team !== 's' || p.state !== 'ok' || !it) return; const spend = () => { p.inv[i] = null; };
    if (it === 'medkit') { const q = this.survivors('ok').filter((s) => s !== p && dist(s, p) < 3 && s.hp < 60)[0] || p; if (q.hp >= 100) return; q.hp = Math.min(100, q.hp + 60); spend(); }
    else if (it === 'thermos') { if (p.warm > 95) return; p.warm = Math.min(100, p.warm + 50); spend(); } else if (it === 'food') { if (p.food > 95) return; p.food = Math.min(100, p.food + 55); spend(); }
    else if (it === 'fuse') { const b = this.beaconNear(p); if (b) { spend(); this.progress(b, 0.25); } else this.emit({ t: 'say', text: 'Fuses fit the radio beacons.' }, p.id); }
    else if (it === 'flare') {
      spend(); const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let best = null, bd = 45;
      for (const m of this.monsters()) { const d = dist(m, p); if (m.state === 'ok' && d < bd && ((m.x - p.x) * fx + (m.z - p.z) * fz) / (d || 1) > (d < 6 ? 0.6 : 0.955)) { best = m; bd = d; } }
      this.fx('flare', p.x, p.z, { yaw: r1(p.yaw), d: r1(best ? bd : 45) }); this.noise(p, 700); if (best) { best.stun = 3; best.hide = 0; this.hurt(best, 60, p); }
    } else if (it === 'axe') this.attack(p);
  }
  attack(p) {
    if (p.state !== 'ok' || p.hit > 0 || p.stun > 0) return; const m = p.team === 'm', reach = m ? p.R.reach : 2.8, axe = p.inv.includes('axe');
    p.hit = m ? p.R.every : 0.75; p.swing = (p.swing || 0) + 1; if (m) p.hide = 0; const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    for (const q of this.players) if (q.team !== p.team && (q.state === 'ok' || (q.state === 'down' && m))) { const d = dist(p, q); if (d < reach && ((q.x - p.x) * fx + (q.z - p.z) * fz) / (d || 1) > 0.35) { this.hurt(q, m ? p.R.damage * (p.bot ? 0.9 : 1) : axe ? (p.kind === 3 ? 38 : 28) : 7, p); break; } }
  }
  ability(p) {
    if (p.team !== 'm' || p.state !== 'ok' || p.skill > 0 || p.stun > 0) return; p.skill = p.R.cooldown;
    if (p.kind === 0) { p.allow += 13; this.emit({ t: 'leap' }, p.id); if (p.bot) { p.x -= Math.sin(p.yaw) * 7; p.z -= Math.cos(p.yaw) * 7; } p.slam = 0.75; }
    if (p.kind === 1) p.hide = 7; if (p.kind === 2) { const l = this.survivors().filter((s) => s.state !== 'dead' && s.state !== 'out' && dist(s, p) < 400); this.emit({ t: 'smell', list: l.map((s) => s.id), for: 7 }, p.id); if (!l.length) this.emit({ t: 'say', text: 'No scent within 400 m.' }, p.id); }
    if (p.kind === 3) { for (const s of this.survivors('ok')) if (dist(s, p) < 38) { s.slow = 4.5; this.emit({ t: 'say', text: 'The howl freezes your legs.' }, s.id); } }
    this.fx(p.R.ability.toLowerCase(), p.x, p.z, { by: p.id });
  }
  hurt(q, n, by) {
    if (q.state === 'down') { q.bleed -= 30; return; } if (q.state !== 'ok') return; q.hp -= n; q.struck = (q.struck || 0) + 1; this.fx('hit', q.x, q.z, { who: q.id });
    if (q.hp > 0) return; q.hp = 0;
    if (q.team === 'm') { q.state = 'gone'; q.back = 25; this.say(`The ${q.R.name} was driven off.`); } else { q.state = 'down'; q.bleed = BLEED; q.revive = 0; this.say(`${q.name} is down${by ? '' : ' from the cold'}.`); }
  }
  noise(at, reach) { for (const m of this.monsters()) if (m.state === 'ok' && dist(m, at) < reach) { if (m.bot) m.goal = { x: at.x, z: at.z, until: this.time + 40 }; else this.emit({ t: 'heard', x: r1(at.x), z: r1(at.z) }, m.id); } }
  beaconNear(p) { return this.beacons().find((b) => dist(b, p) < 5.5 && this.sites.get(b.id).p < 1); }
  work(p, ok) { // one step of a beacon challenge
    const b = p.team === 's' && p.state === 'ok' && this.beaconNear(p); if (!b || p.task > 0) return; p.task = 0.7; const s = this.sites.get(b.id);
    if (!ok) { s.p = Math.max(0, s.p - 0.04); this.noise(b, 900); this.fx('spark', b.x, b.z); return; }
    const tool = b.kind === 'ice' ? p.inv.includes('axe') : p.inv.includes('toolbox'); this.progress(b, tool ? 0.12 : 0.06);
  }
  progress(b, n) {
    const s = this.sites.get(b.id); if (s.p >= 1) return; s.p = Math.min(1, s.p + n); if (s.p < 1) return; const k = this.done(); this.noise(b, 2500); this.fx('beacon', b.x, b.z);
    if (k >= NEED && this.exitAt === null) { this.exitAt = this.time + HELI; this.say('Signal sent. A helicopter lands at the green smoke in one minute.', 's'); this.say('The survivors called a helicopter. Stop them at the green smoke.', 'm'); } else if (k < NEED) this.say(`Beacon repaired. ${NEED - k} more to go.`, 's');
  }
  warmth(p) { return this.map.sites.some((s) => (s.type === 'camp' && dist(s, p) < 9) || (s.type === 'tent' && dist(s, p) < 8) || (s.type === 'hut' && dist(s, p) < 8)); }

  tick(dt = TICK) {
    if (this.over) return; this.time += dt;
    if ((this.weatherAt -= dt) < 0) { const o = ['clear', 'snow', 'storm'].filter((w) => w !== this.weather); this.weather = o[Math.floor(this.rand() * 2)]; this.weatherAt = this.weather === 'storm' ? 60 + this.rand() * 50 : 110 + this.rand() * 130; }
    if ((this.navAt -= dt) < 0) { this.nav = !this.nav; this.navAt = this.nav ? 9 + this.rand() * 5 : (this.weather === 'storm' ? 70 : 40) + this.rand() * 35; }
    if (this.time > this.scentAt) { this.scentAt = this.time + 30; for (const m of this.monsters()) { const s = this.nearest(m, this.survivors().filter((q) => q.state === 'ok' || q.state === 'down')); if (s && !m.bot) this.emit({ t: 'scent', yaw: r1(Math.atan2(-(s.x - m.x), -(s.z - m.z)) + (this.rand() - 0.5) * 0.5), far: dist(s, m) > 600 }, m.id); } }
    for (const p of this.players) {
      const top = p.team === 'm' ? p.R.speed * (p.hide > 0 ? 1.35 : 1) : RUN; p.allow = Math.min(p.slam > 0 ? 24 : top * 1.2, p.allow + top * 1.2 * dt);
      for (const k of ['hit', 'skill', 'hide', 'stun', 'slow', 'task', 'hold']) if (p[k] > 0) p[k] -= dt;
      if (p.slam > 0 && (p.slam -= dt) <= 0) { this.fx('slam', p.x, p.z); for (const s of this.survivors('ok')) if (dist(s, p) < 5.5) this.hurt(s, 26, p); }
      if (p.state === 'gone' && (p.back -= dt) < 0) { p.state = 'ok'; p.hp = p.max; p.x = this.lair.x + 6; p.z = this.lair.z; p.allow = 6; this.emit({ t: 'fix', x: p.x, z: p.z }, p.id); }
      if (p.team === 's') this.live(p, dt);
      if (p.bot && p.state === 'ok' && p.stun <= 0) (p.team === 's' ? this.botSurvivor : this.botMonster).call(this, p, dt);
    }
    for (const s of this.map.sites) if (s.type === 'beacon') { const q = this.sites.get(s.id); if (!q.found && this.survivors('ok').some((p) => dist(p, s) < 45)) { q.found = true; this.say('You found a radio beacon.', 's'); } }
    const alive = this.survivors().filter((p) => p.state === 'ok' || p.state === 'down'), out = this.survivors('out').length;
    if (!alive.length || this.time > MATCH_SECONDS || !this.survivors('ok').length) { this.over = { winner: out >= 2 || (out >= 1 && this.survivors().length < 4) ? 's' : 'm', out, seconds: Math.round(this.time) }; this.emit({ t: 'over', ...this.over }); }
  }
  live(p, dt) {
    if (p.state === 'ok') {
      p.near = this.warmth(p); p.warm = Math.max(0, Math.min(100, p.warm + dt * (p.near ? 5 : -COLD[this.weather]))); p.food = Math.max(0, p.food - dt * 0.075);
      if (p.warm <= 0) p.hp -= dt * 0.8; if (p.food <= 0) p.hp -= dt * 0.5; if (p.near && p.food > 20 && p.hp < 100) p.hp = Math.min(100, p.hp + dt * 0.8); if (p.hp <= 0) { p.hp = 0.01; this.hurt(p, 1, null); }
      if (p.hold > 0) { const d = this.survivors('down').find((q) => dist(q, p) < 2.8); if (d) { d.revive += dt / (p.kind === 2 ? 2.5 : 5); if (d.revive >= 1) { d.state = 'ok'; d.hp = 40; d.warm = Math.max(d.warm, 35); d.food = Math.max(d.food, 20); this.say(`${d.name} is back up.`); } } }
      if (this.exitAt !== null && this.time > this.exitAt && dist(p, this.exit) < 8) { if ((p.exit += dt) > 3) { p.state = 'out'; this.say(`${p.name} got away.`); } } else p.exit = 0;
    } else if (p.state === 'down') { p.bleed -= dt; if (p.bleed <= 0) { p.state = 'dead'; p.inv.forEach((it, i) => { if (it) this.drops.push({ id: this.dropId++, item: it, x: r1(p.x + Math.cos(i) * 1.1), z: r1(p.z + Math.sin(i) * 1.1) }); }); p.inv.fill(null); this.say(`${p.name} is dead.`); } }
  }
  nearest(p, list) { let b = null, d = Infinity; for (const q of list) { const e = dist(p, q); if (e < d) { d = e; b = q; } } return b; }

  // ---- computer players
  go(p, to, speed, dt, stop = 1.5) {
    const d = dist(p, to); if (d < stop) { p.mv = 0; return true; } let a = Math.atan2(-(to.x - p.x), -(to.z - p.z)); if (p.dodge > 0) { p.dodge -= dt; a += p.side; }
    const h = this.map.height, ahead = (b) => (h(p.x - Math.sin(b) * 5, p.z - Math.cos(b) * 5) - h(p.x, p.z)) / 5;
    if (ahead(a) > 1.0) { for (const o of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) if (ahead(a + o) < 1.0) { p.side = o; p.dodge = 1.6; a += o; break; } }
    const up = Math.max(0, ahead(a)); p.yaw += Math.atan2(Math.sin(a - p.yaw), Math.cos(a - p.yaw)) * Math.min(1, dt * 7); const v = Math.min(speed / (1 + up * 0.9), d / dt) * (p.slow > 0 ? 0.5 : 1); p.x -= Math.sin(p.yaw) * v * dt; p.z -= Math.cos(p.yaw) * v * dt; p.mv = v > 5 ? 2 : 1; return false;
  }
  botSurvivor(p, dt) {
    const threat = this.nearest(p, this.monsters().filter((m) => m.state === 'ok' && m.hide <= 0)), td = threat ? dist(p, threat) : 1e9;
    if (td < 22) { const i = p.inv.indexOf('flare'); if (i >= 0 && threat.stun <= 0 && td < 16) { p.yaw = Math.atan2(-(threat.x - p.x), -(threat.z - p.z)); if (this.rand() < dt * 1.2) this.use(p, i); return; } if (p.inv.includes('axe') && td < 9) { if (this.go(p, threat, RUN * 0.8, dt, 2.1)) this.attack(p); return; } return void this.go(p, { x: p.x * 2 - threat.x, z: p.z * 2 - threat.z }, RUN * 0.86, dt); }
    const down = this.nearest(p, this.survivors('down')); if (down && dist(p, down) < 150) { if (this.go(p, down, RUN * 0.8, dt, 2)) p.hold = 0.5; return; }
    const say = (it) => p.inv.indexOf(it); if (p.hp < 45 && say('medkit') >= 0) this.use(p, say('medkit')); if (p.warm < 40 && say('thermos') >= 0) this.use(p, say('thermos')); if (p.food < 30 && say('food') >= 0) this.use(p, say('food'));
    if (p.warm < 42) p.chill = true; if (p.warm > 85) p.chill = false; if (p.chill) return void this.go(p, this.nearest(p, this.map.sites.filter((s) => ['camp', 'tent', 'hut'].includes(s.type))), RUN * 0.8, dt, 5);
    const b = this.beaconNear(p); if (b && this.exitAt === null) { p.mv = 0; if ((p.think += dt) > 3.4) { p.think = 0; this.work(p, this.rand() < 0.93); } return; }
    if (this.exitAt !== null) return void this.go(p, this.exit, RUN * 0.8, dt, 4); // everybody heads for the green smoke
    const human = this.nearest(p, this.survivors('ok').filter((q) => !q.bot)); if (human) { const i = this.survivors().indexOf(p), d = dist(p, human); return void this.go(p, { x: human.x + Math.cos(i * 1.9) * 4.5, z: human.z + Math.sin(i * 1.9) * 4.5 }, d > 14 ? RUN * 0.98 : human.mv === 2 ? RUN * 0.85 : WALK, dt, 2.2); }
    const next = this.nearest(this.survivors('ok')[0] || p, this.beacons().filter((q) => this.sites.get(q.id).p < 1)); if (next) this.go(p, next, RUN * 0.72, dt, 4);
  }
  botMonster(p, dt) {
    if (this.time < GRACE) { p.mv = 0; return; } const sees = this.nearest(p, this.survivors('ok').filter((s) => dist(s, p) < (s.crouch ? 22 : this.weather === 'storm' ? 50 : 115)));
    if (p.rest > 0) { p.rest -= dt; return void this.go(p, { x: p.x * 2 - (sees?.x ?? this.lair.x), z: p.z * 2 - (sees?.z ?? this.lair.z) }, p.R.speed * 0.6, dt); }
    if (sees) { const d = dist(p, sees); p.anger += dt; if (p.anger > 24 || p.hp < p.max * 0.3) { p.anger = 0; p.rest = 26; } if (p.skill <= 0 && (p.kind === 0 ? d > 5 && d < 11 : p.kind === 1 ? d > 14 : d < 26) && this.rand() < dt) this.ability(p); if (this.go(p, sees, p.R.speed * (p.kind === 2 ? 0.88 : 0.94), dt, p.R.reach * 0.75)) { p.yaw = Math.atan2(-(sees.x - p.x), -(sees.z - p.z)); this.attack(p); } return; }
    p.anger = Math.max(0, p.anger - dt); if (!p.goal || this.time > p.goal.until || dist(p, p.goal) < 8) { const s = this.survivors('ok'), q = s[Math.floor(this.rand() * s.length)]; if (!q) return; const a = this.rand() * 6.28, R = 70 + this.rand() * 260; p.goal = { x: q.x + Math.cos(a) * R, z: q.z + Math.sin(a) * R, until: this.time + 60 }; } this.go(p, p.goal, p.R.speed * 0.7, dt, 6);
  }

  /** what one player is told, many times a second */
  view(id) {
    const me = this.get(id), monster = me?.team === 'm';
    const pl = this.players.filter((p) => !(p.team === 'm' && !monster && (p.hide > 0 || p.state === 'gone' || dist(p, me) > 700))).map((p) => [p.id, r1(p.x), r1(p.z), r1(p.yaw), p.mv, p.state, p.swing || 0, p.struck || 0, p.hide > 0 ? 1 : 0, p.stun > 0 ? 1 : 0, p.team === me?.team || p.state === 'down' ? Math.round(p.hp) : -1, p.crouch ? 1 : 0, p.state === 'down' ? r1(p.revive) : 0]);
    const beacons = this.beacons().map((b) => { const s = this.sites.get(b.id); return [b.id, r1(s.p), s.found || monster ? 1 : 0]; });
    return { t: 's', time: r1(this.time), w: this.weather, nav: this.nav, exit: this.exitAt === null ? null : r1(this.exitAt - this.time), pl, b: beacons, open: [...this.sites].filter(([, s]) => s.open).map(([i]) => i), drops: this.drops.filter((d) => dist(d, me) < 80), me: { hp: r1(me.hp), max: me.max, warm: r1(me.warm), food: r1(me.food), inv: me.inv, skill: r1(Math.max(0, me.skill)), hide: me.hide > 0, stun: me.stun > 0, slow: me.slow > 0, near: !!me.near, bleed: r1(me.bleed), out: r1(me.exit), back: r1(me.back || 0) } };
  }
}
