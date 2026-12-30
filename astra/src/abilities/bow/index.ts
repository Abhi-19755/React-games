import type { AbilityBook } from '../AbilitySystem';

/** Dhanush: wind and celestial light. Controls distance, then punishes it. */
export const BOW = {
  divineArrow: { fire: (c) => { c.projectile({ kind: 'arrow', speed: 92, radius: 0.16, life: 70, damage: 36, guard: 24, knockback: 4, pierce: 1, heavy: true }); } },
  tripleArrow: { fire: (c) => { for (const spread of [-7, 0, 7]) c.projectile({ kind: 'arrow', speed: 54, radius: 0.13, life: 90, gravity: 5, damage: 18, guard: 10, knockback: 2.5, spread }); } },
  poisonArrow: { fire: (c) => { c.projectile({ kind: 'venom', speed: 50, radius: 0.15, life: 90, gravity: 5, damage: 14, guard: 8, knockback: 1.5, status: c.status('poison', 8, 8) }); } },
  arrowRain: {
    fire: (c) => {
      const at = c.aimPoint(34); c.area({ position: at, shape: { kind: 'circle', radius: 5 }, look: 'warn', damage: 0, knockback: 0, duration: 140 });
      // Real arrows from the sky. Each can be blocked, dodged or stopped by a wall.
      for (let i = 0; i < 24; i++) c.after(24 + i * 5, () => {
        // Every other arrow is meant for someone standing in the circle.
        const inside = i % 2 ? c.engine.foes(c.self).filter((f) => Math.hypot(f.position.x - at.x, f.position.z - at.z) < 5) : [], f = inside[i % Math.max(1, inside.length)], a = c.random(0, Math.PI * 2), r = f ? c.random(0, 0.7) : Math.sqrt(c.random(0, 1)) * 4.8, o = f ? f.position : at, x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r; c.projectile({ kind: 'skyArrow', speed: 40, radius: 0.42, life: 60, damage: 11, guard: 5, knockback: 1, position: { x: x - 2, y: at.y + 15, z }, velocity: { x: 5.3, y: -40, z: 0 } });
      });
    },
  },
  brahmastra: { fire: (c) => { c.projectile({ kind: 'brahmastra', speed: 46, radius: 0.7, life: 130, damage: 90, guard: 100, knockback: 9, heavy: true, unblockable: true, splash: { radius: 10, damage: 130 }, homing: c.target ? { target: c.target.id, turn: 2.2 } : undefined }); } },
  windBarrier: { fire: (c) => { c.buff('deflect', 6); c.area({ shape: { kind: 'circle', radius: 4 }, look: 'wind', damage: 4, knockback: 11, guard: 10 }); } },
  shadowStep: { fire: (c) => { const t = c.target; c.blink(c.steer ?? (t ? c.self.yawTo(t.position) + Math.PI : c.self.yaw + Math.PI), 7, 'wind'); c.self.ward = 16; if (t) c.self.yaw = c.self.yawTo(t.position); } },
  celestialShield: { fire: (c) => { c.barrier('celestial', 80, 7); } },
  windCloak: { fire: (c) => { c.buff('windCloak', 8); } },
  divineRecovery: { fire: (c) => { c.self.heal(c.self.stats.health * 0.3); c.self.stamina = c.self.stats.stamina; c.self.status.cleanse(); } },
} satisfies AbilityBook;
