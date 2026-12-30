import { expect, it } from 'vitest';
import { Duel, LIMIT } from '../src/realm/duel';
import { kits, weapons } from '../src/realm/arsenal';
function advance(d: Duel, n: number) {
  for (let i = 0; i < n; i++) d.tick();
}
it('defines forty unique powers', () => {
  expect(new Set(kits.flat().map((p) => p.name)).size).toBe(40);
  expect(kits.every((k) => k.length === 10)).toBe(true);
});
for (const [weapon, kit] of kits.entries()) {
  for (const [i, p] of kit.entries()) {
    it(p.name + ' applies its declared effects and cannot be spammed', () => {
      const d = new Duel(weapon, 0);
      d.player.x = 2;
      d.player.hp = 60;
      d.tick();
      d.act(i);
      expect(d.cooldowns[i]).toBe(p.cd);
      expect(d.foe.hp).toBe(145 - p.damage);
      expect(d.player.hp).toBe(60 + p.heal + p.drain);
      for (const key of ['ward', 'armor', 'haste', 'evade', 'reflect', 'stun', 'burn'] as const)
        expect(d[key]).toBe(p[key]);
      if (p.dash < 0) expect(d.distance).toBeGreaterThan(2);
      if (p.dash > 0) expect(d.player.x).toBeGreaterThan(2);
      if (i < 5) expect(p.damage).toBeGreaterThan(0);
      d.recovery = 0;
      d.act(i);
      expect(d.effects.length).toBe(1);
    });
  }
  it(weapons[weapon].name + ' can win all three stages', () => {
    for (let stage = 0; stage < 3; stage++) {
      const d = new Duel(weapon, stage);
      d.keys.add('KeyJ');
      for (let i = 0; i < 3600 && !d.result; i++) {
        if (d.distance > weapons[weapon].reach) d.keys.add('KeyD');
        else d.keys.delete('KeyD');
        if (d.warning && d.warning < 0.28) d.act(5);
        if (d.recovery < 0.15)
          for (let j = 4; j >= 0; j--)
            if (kit[j].range >= d.distance && !d.cooldowns[j]) {
              d.act(j);
              break;
            }
        d.tick();
      }
      expect(d.result).toBe('Victory');
    }
  });
}
it('prevents spending out of range and freezes while paused', () => {
  const d = new Duel(0, 0);
  d.act(0);
  expect(d.cooldowns[0]).toBe(0);
  d.paused = true;
  advance(d, 600);
  expect(d.time).toBe(0);
});
it('bounds diagonal travel', () => {
  const d = new Duel(0, 0);
  d.keys.add('KeyA');
  d.keys.add('KeyW');
  advance(d, 240);
  expect(Math.hypot(d.player.x, d.player.z)).toBeCloseTo(LIMIT);
});
it('guard and dodge mitigate telegraphed strikes', () => {
  const hp = ['', 'KeyK', 'Space'].map((k) => {
    const d = new Duel(1, 0);
    d.player.x = 2;
    d.attackIn = 0;
    d.tick();
    expect(d.warning).toBeGreaterThan(0);
    advance(d, 40);
    if (k === 'Space') d.act(-2);
    else d.keys.add(k);
    advance(d, 15);
    return d.player.hp;
  });
  expect(hp).toEqual([140, 155, 160]);
});
it('idle players lose', () => {
  const d = new Duel(2, 2);
  advance(d, 1800);
  expect(d.result).toBe('Defeat');
});
it('buffers the next power during a held attack', () => {
  const d = new Duel(0, 0);
  d.player.x = 2;
  d.keys.add('KeyJ');
  d.tick();
  d.act(0);
  expect(d.cooldowns[0]).toBe(0);
  advance(d, 28);
  expect(d.cooldowns[0]).toBeGreaterThan(2);
});
