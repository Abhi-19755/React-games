import type { AbilityBook } from '../AbilitySystem';

/** Shula: ice and lightning. Owns the middle distance and punishes anyone who crosses it carelessly. */
export const SPEAR = {
  piercingStrike: { cast: (c) => c.dash(9, 7, { from: 6 }), fire: (c) => { c.area({ position: c.ahead(0.4), shape: { kind: 'line', length: 6.2, width: 1, speed: 0 }, look: 'ice', damage: 40, guard: 50, knockback: 6, heavy: true, unblockable: true, status: c.status('chill', 2.5) }); } },
  lightningSpear: { fire: (c) => { c.projectile({ kind: 'spear', speed: 58, radius: 0.26, life: 90, gravity: 3, damage: 40, guard: 30, knockback: 6, heavy: true, status: c.status('shock', 5), chain: { count: 3, range: 8, damage: 18 } }); } },
  spearCyclone: { fire: (c) => { c.act.armor = true; }, tick: (c, t) => { if (t >= 9 && t <= 30 && (t - 9) % 7 === 0) c.area({ shape: { kind: 'circle', radius: 3.8 }, look: 'ice', damage: t === 30 ? 22 : 14, knockback: t === 30 ? 8 : 1.5, guard: 14, heavy: t === 30 }); } },
  frozenImpale: { cast: (c) => c.dash(16, 7, { from: 6 }), fire: (c) => { c.area({ position: c.ahead(0.3), shape: { kind: 'line', length: 4.2, width: 1.2, speed: 0 }, look: 'ice', damage: 26, guard: 24, knockback: 0.5, status: c.status('freeze', 2.5) }); } },
  rudraAstra: {
    fire: (c) => {
      const home = c.aimPoint(30);
      for (let i = 0; i < 14; i++) c.after(i * 9, () => { const foes = c.engine.foes(c.self).filter((f) => c.self.distanceTo(f) < 34), f = foes[i % Math.max(1, foes.length)], a = c.random(0, Math.PI * 2), r = f ? c.random(0, 1.1) : c.random(0, 6), o = f ? f.position : home, x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r; c.projectile({ kind: 'skySpear', speed: 44, radius: 0.5, life: 60, damage: 20, guard: 16, knockback: 2, position: { x, y: o.y + 18, z }, velocity: { x: 0, y: -44, z: 0 }, splash: { radius: 1.9, damage: 14 } }); });
      c.after(140, () => { const t = c.target, p = t ? { ...t.position } : home; c.area({ position: p, shape: { kind: 'circle', radius: 6.5 }, look: 'thunder', damage: 90, guard: 90, knockback: 10, lift: 8, delay: 20, height: 8, heavy: true, unblockable: true, status: c.status('shock', 6) }); });
    },
  },
  spearGuard: { fire: (c) => { c.buff('spearGuard', 3.5); } },
  iceBarrier: { fire: (c) => { c.barrier('ice', 75, 7); } },
  counterThrust: { fire: (c) => { c.buff('counterStance', 2.5); } },
  lightningEscape: {
    cast: (c) => { const t = c.target, back = t ? c.self.yawTo(t.position) + Math.PI : c.self.yaw + Math.PI, yaw = c.steer ?? back; c.act.yaw = yaw; c.dash(26, 7, { yaw: yaw + 0.55, from: 3, invulnerable: true }); },
    // The second stride bends back the other way.
    tick: (c, t) => { if (t === 11) c.dash(26, 8, { yaw: c.act.yaw! - 0.55, from: 11, invulnerable: true }); if (t === 4 || t === 11 || t === 18) c.area({ position: { ...c.self.position }, shape: { kind: 'circle', radius: 1.6 }, look: 'thunder', damage: 9, knockback: 2, guard: 6, delay: 6, status: c.status('shock', 4) }); },
    fire: () => {},
  },
  divineProtection: { fire: (c) => { c.buff('immune', 3); } },
} satisfies AbilityBook;
