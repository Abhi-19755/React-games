import type { AbilityBook } from '../AbilitySystem';

/** Khadga: fire. Keeps pressure on, and turns enemy attacks into openings. */
export const SWORD = {
  agniSlash: { fire: (c) => { c.projectile({ kind: 'crescent', speed: 24, radius: 0.95, life: 42, damage: 26, guard: 20, pierce: 6, status: c.status('burn', 3, 7) }); } },
  blazingDash: {
    cast: (c) => { const t = c.target, d = t ? c.self.distanceTo(t) : 7; c.dash(Math.min(46, Math.max(16, (d - 0.9) * 6)), 11, { from: 6 }); c.act.armor = true; },
    // The cut travels with the runner, so everyone passed on the way is hit.
    tick: (c, t) => { if (t === 6) c.area({ shape: { kind: 'circle', radius: 1.7 }, look: 'fire', damage: 32, duration: 17, follow: true, knockback: 4, guard: 24, heavy: true, status: c.status('burn', 3, 7) }); },
    fire: () => {},
  },
  infernoCyclone: {
    fire: (c) => { c.act.armor = true; },
    tick: (c, t) => {
      if (t === 9 || t === 17) c.area({ shape: { kind: 'circle', radius: 3.4 }, look: 'fire', damage: 15, pull: 4, knockback: 0, guard: 10, status: c.status('burn', 2, 6) });
      if (t === 27) c.area({ shape: { kind: 'circle', radius: 3.8 }, look: 'fire', damage: 24, knockback: 9, guard: 24, heavy: true, status: c.status('burn', 3, 7) });
    },
  },
  solarBlade: { fire: (c) => { c.projectile({ kind: 'solar', speed: 52, radius: 0.3, life: 80, damage: 46, guard: 34, knockback: 7, heavy: true, splash: { radius: 2.4, damage: 18 }, status: c.status('burn', 2, 6) }); } },
  agniAstra: {
    tick: (c, t) => {
      if (t !== 20) return;
      // The place is chosen early and shown, so an enemy who keeps moving has a chance.
      const at = c.aimPoint(26); c.area({ position: at, shape: { kind: 'circle', radius: 7 }, look: 'fire', damage: 150, guard: 120, knockback: 10, lift: 9, delay: 50, height: 8, heavy: true, unblockable: true, status: c.status('burn', 5, 10) });
      c.area({ position: at, shape: { kind: 'circle', radius: 5.5 }, look: 'lava', damage: 7, guard: 0, knockback: 0, delay: 56, duration: 300, interval: 40, height: 1.2 });
    },
    fire: () => {},
  },
  flameShield: { fire: (c) => { c.barrier('fire', 70, 6); c.area({ shape: { kind: 'circle', radius: 2.4 }, look: 'fire', damage: 6, knockback: 5, guard: 6 }); } },
  divineParry: { fire: (c) => { c.buff('reflectNext', 0.62); } },
  ashStep: {
    fire: (c) => {
      // With no direction held and an enemy targeted, step through them to their back.
      const t = c.target, near = t && c.self.distanceTo(t) < 5.5 && c.steer === null, from = c.blink(c.steer ?? (near ? c.self.yawTo(t.position) : c.self.yaw + Math.PI), near ? c.self.distanceTo(t) + 1.7 : 5, 'fire'); c.self.ward = 12;
      if (near) c.self.yaw = c.self.yawTo(t.position); c.area({ position: from, shape: { kind: 'circle', radius: 2.2 }, look: 'fire', damage: 14, knockback: 4, delay: 10 });
    },
  },
  fireArmor: { fire: (c) => { c.buff('armor', 8); } },
  phoenixBlessing: { fire: (c) => { c.self.heal(c.self.stats.health * 0.2); c.buff('regen', 6, c.self.stats.health * 0.035); c.buff('immune', 1.5); c.self.status.cleanse(); } },
} satisfies AbilityBook;
