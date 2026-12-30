import { kits, trials, weapons } from './arsenal';
export const STEP = 1 / 60,
  LIMIT = 18;
const decay = (n: number) => Math.max(0, n - STEP);
class Actor {
  z = 0;
  yaw = 0;
  clip = 'idle';
  hold = 0;
  flash = 0;
  constructor(
    public x: number,
    public hp: number,
  ) {}
  pose(name: string, time = 0) {
    this.clip = name;
    this.hold = time;
  }
  move(x: number, z: number) {
    this.x += x;
    this.z += z;
    const scale = Math.max(1, Math.hypot(this.x, this.z) / LIMIT);
    this.x /= scale;
    this.z /= scale;
  }
  tick() {
    this.hold = decay(this.hold);
    this.flash = decay(this.flash);
    if (!this.hold) this.clip = 'idle';
  }
}
export class Duel {
  player = new Actor(-4, 160);
  foe: Actor;
  keys = new Set<string>();
  cooldowns = Array<number>(10).fill(0);
  armor = 0;
  ward = 0;
  haste = 0;
  reflect = 0;
  evade = 0;
  stun = 0;
  burn = 0;
  queued = -1;
  recovery = 0;
  dodge = 0;
  attackIn = 1.7;
  warning = 0;
  target = { x: 0, z: 0 };
  combo = 0;
  time = 0;
  notice = '';
  until = 0;
  paused = false;
  blocking = false;
  effects: {
    x: number;
    z: number;
    dx: number;
    dz: number;
    start: number;
    color: string;
    radius: number;
  }[] = [];
  sound = (_pitch: number) => {};
  constructor(
    public weapon: number,
    public stage: number,
  ) {
    this.foe = new Actor(4, trials[stage].hp);
  }
  get distance() {
    return Math.hypot(this.foe.x - this.player.x, this.foe.z - this.player.z);
  }
  get result() {
    return this.player.hp <= 0 ? 'Defeat' : this.foe.hp <= 0 ? 'Victory' : '';
  }
  get range() {
    return weapons[trials[this.stage].weapon].reach;
  }
  note(msg: string) {
    this.notice = msg;
    this.until = this.time + 1;
  }
  pulse(from: Actor, to: Actor, color: string, radius = 1) {
    this.effects.push({
      x: from.x,
      z: from.z,
      dx: to.x - from.x,
      dz: to.z - from.z,
      start: this.time,
      color,
      radius,
    });
  }
  damage(n: number) {
    const e = this.foe;
    e.hp = Math.max(0, e.hp - n);
    e.flash = 0.14;
    if (!this.warning) e.pose('hitA', 0.22);
    this.sound(105);
  }
  // A failed range check spends neither cooldown nor recovery.
  act(i: number) {
    if (this.result || this.paused) return;
    const p = this.player,
      e = this.foe,
      d = this.distance,
      w = weapons[this.weapon],
      x = Math.sin(p.yaw),
      z = Math.cos(p.yaw);
    if (i === -2) {
      if (this.dodge) return;
      this.dodge = 1.3;
      this.evade = Math.max(0.42, this.evade);
      this.recovery = 0.32;
      const [a, b] = this.direction();
      p.move((a || b ? a : -x) * 3, (a || b ? b : -z) * 3);
      p.pose('dodgeB', 0.38);
      return;
    }
    if (this.recovery) {
      if (i >= 0 && !this.cooldowns[i]) this.queued = i;
      return;
    }
    if (i === -1) {
      if (d > w.reach) {
        this.note('Move closer');
        return;
      }
      this.recovery = w.delay;
      p.pose(['p1', 'p2', 'p3'][this.combo++ % 3], w.delay);
      this.damage(w.damage);
      this.pulse(p, e, w.color);
      return;
    }
    const a = kits[this.weapon][i];
    if (!a || this.cooldowns[i]) return;
    if (i < 5 && d > a.range) {
      this.note('Out of range · ' + a.range + ' m');
      return;
    }
    this.cooldowns[i] = a.cd;
    this.recovery = 0.36;
    p.pose(i >= 5 ? 'block' : i === 4 ? 'ultimate' : 'special', 0.52);
    this.note(a.name);
    this.sound(i < 5 ? 240 : 490);
    const step = Math.min(a.dash, Math.max(0, d - 1.6));
    p.move(x * step, z * step);
    if (d <= a.range) {
      if (a.damage) this.damage(a.damage);
      const push = Math.max(a.push, 1.5 - this.distance);
      e.move(x * push, z * push);
      this.burn = Math.max(a.burn, this.burn);
      if (a.stun) {
        this.warning = 0;
        this.attackIn = 0.7;
        this.stun = Math.max(this.stun, a.stun);
      }
    }
    this.pulse(p, i < 5 ? e : p, i < 5 ? w.color : '#86fff8', i === 4 ? 4 : 2);
    this.ward = Math.min(65, this.ward + a.ward);
    p.hp = Math.min(160, p.hp + a.heal + a.drain);
    for (const key of ['haste', 'evade', 'reflect', 'armor'] as const)
      this[key] = Math.max(this[key], a[key]);
  }
  direction() {
    const held = (k: string) => Number(this.keys.has(k));
    const x = held('KeyD') - held('KeyA'),
      z = held('KeyS') - held('KeyW'),
      l = Math.hypot(x, z) || 1;
    return [x / l, z / l];
  }
  strike() {
    const p = this.player,
      e = this.foe;
    this.attackIn = 1.55 - this.stage * 0.29;
    e.pose('hp', 0.46);
    if (
      this.distance > this.range + 0.6 ||
      Math.hypot(p.x - this.target.x, p.z - this.target.z) > 1.8 ||
      this.evade
    ) {
      this.note('Evaded');
      return;
    }
    let n = 20 + this.stage * 7;
    this.pulse(e, p, '#ff5231');
    if (this.reflect) {
      this.damage(n);
      this.note('Reflected');
      return;
    }
    n = Math.ceil(n * (this.blocking ? 0.24 : 1) * (this.armor ? 0.5 : 1));
    const absorbed = Math.min(n, this.ward);
    this.ward -= absorbed;
    n -= absorbed;
    p.hp = Math.max(0, p.hp - n);
    p.flash = 0.18;
    this.sound(62);
    if (!this.blocking && n) p.pose('hitHeavy', 0.3);
    this.note(n ? '−' + n + ' HP' : 'Absorbed');
  }
  tick() {
    if (this.paused || this.result) return;
    this.time += STEP;
    const p = this.player,
      e = this.foe;
    p.tick();
    e.tick();
    for (const k of ['armor', 'haste', 'reflect', 'evade', 'stun', 'recovery', 'dodge'] as const)
      this[k] = decay(this[k]);
    if (this.burn) {
      e.hp = Math.max(0, e.hp - 4 * Math.min(STEP, this.burn));
      this.burn = decay(this.burn);
      if (this.result) return;
    }
    this.effects = this.effects.filter((f) => this.time - f.start < 0.38);
    this.cooldowns = this.cooldowns.map(decay);
    this.blocking = this.keys.has('KeyK') && !this.recovery;
    const [a, b] = this.direction(),
      speed = (this.haste ? 10 : 6) * (this.blocking ? 0.4 : 1) * STEP;
    p.move(a * speed, b * speed);
    if (!p.hold) p.pose(this.blocking ? 'block' : a || b ? 'run' : 'idle');
    p.yaw = Math.atan2(e.x - p.x, e.z - p.z);
    e.yaw = p.yaw + Math.PI;
    const x = Math.sin(p.yaw),
      z = Math.cos(p.yaw);
    if (this.distance < 1.35) {
      const amount = 1.35 - this.distance;
      p.move(-x * amount, -z * amount);
      if (this.distance < 1.35) e.move(x * (1.35 - this.distance), z * (1.35 - this.distance));
    }
    if (!this.recovery && this.queued >= 0) {
      const next = this.queued;
      this.queued = -1;
      this.act(next);
    }
    if (this.keys.has('KeyJ') && !this.blocking) this.act(-1);
    if (this.result) return;
    if (this.stun) {
      e.pose('stunned');
      return;
    }
    if (this.warning) {
      this.warning = decay(this.warning);
      if (!this.warning) this.strike();
      return;
    }
    this.attackIn = decay(this.attackIn);
    if (this.distance > Math.min(10, this.range - 0.6) && !e.hold) {
      const stride = (3.25 + this.stage * 0.88) * STEP;
      e.move(-x * stride, -z * stride);
      e.pose('run');
    }
    if (!this.attackIn && this.distance < this.range) {
      this.target = { x: p.x, z: p.z };
      this.warning = 0.85 - this.stage * 0.1;
      e.pose('block', this.warning);
      this.sound(330);
    }
  }
}
