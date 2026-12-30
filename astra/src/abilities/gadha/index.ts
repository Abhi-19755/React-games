import type { AbilityBook } from '../AbilitySystem';

/** Gadha: earth and thunder. Slow, area-wide, and very hard to interrupt. */
export const GADHA = {
  earthSplitter: { fire: (c) => { const at = c.ahead(1); c.area({ position: at, shape: { kind: 'line', length: 14, width: 1.7, speed: 38 }, look: 'crack', damage: 38, guard: 34, knockback: 3, lift: 4.5, duration: 24, height: 1.5, heavy: true }); } },
  thunderSmash: {
    fire: (c) => {
      const at = c.ahead(1.9), first = c.engine.foes(c.self).filter((f) => Math.hypot(f.position.x - at.x, f.position.z - at.z) < 3.6 + f.radius).sort((a, b) => c.self.distanceTo(a) - c.self.distanceTo(b))[0];
      c.area({ position: at, shape: { kind: 'circle', radius: 3.6 }, look: 'thunder', element: 'thunder', damage: 44, guard: 36, knockback: 6, heavy: true, status: c.status('shock', 5) }); if (first) c.after(4, () => c.engine.chain(c.self, first, 2, 9, 22, 'thunder'));
    },
  },
  mountainBreaker: {
    cast: (c) => { const t = c.target, d = t ? Math.min(8, c.self.distanceTo(t) - 1.4) : 5; c.dash(Math.max(0, d) * 5, 12, { from: 8 }); c.act.armor = true; },
    tick: (c, t) => { if (t === 7) c.self.launch(5.2); },
    fire: (c) => { c.area({ position: c.ahead(1.5), shape: { kind: 'circle', radius: 3 }, look: 'quake', damage: 62, guard: 90, knockback: 7, heavy: true, unblockable: true, height: 3 }); },
  },
  earthquake: { fire: (c) => { c.area({ shape: { kind: 'ring', radius: 12, speed: 17, width: 1.6 }, look: 'quake', damage: 34, guard: 40, knockback: 3, lift: 7, duration: 44, heavy: true, unblockable: true }); } },
  vajraPralaya: {
    tick: (c, t) => {
      if (t < 24 || t > 66 || t % 6) return; const foes = c.engine.foes(c.self), f = foes.length && c.random(0, 1) < 0.6 ? foes[Math.floor(c.random(0, foes.length))] : null, a = c.random(0, Math.PI * 2), r = c.random(3, 13);
      const x = f && c.self.distanceTo(f) < 18 ? f.position.x + c.random(-1, 1) : c.self.position.x + Math.sin(a) * r, z = f && c.self.distanceTo(f) < 18 ? f.position.z + c.random(-1, 1) : c.self.position.z + Math.cos(a) * r;
      c.area({ position: { x, y: c.engine.ground(x, z, c.self.position.y), z }, shape: { kind: 'circle', radius: 2.2 }, look: 'thunder', element: 'thunder', damage: 24, guard: 14, knockback: 2, delay: 14, height: 6, status: c.status('shock', 5) });
    },
    fire: (c) => { c.area({ shape: { kind: 'circle', radius: 9 }, look: 'quake', damage: 120, guard: 110, knockback: 11, lift: 10, height: 6, heavy: true, unblockable: true, status: c.status('stun', 1.2) }); c.area({ shape: { kind: 'ring', radius: 16, speed: 22, width: 1.8 }, look: 'thunder', element: 'thunder', damage: 26, guard: 20, knockback: 4, duration: 46 }); },
  },
  mountainShield: { fire: (c) => { c.barrier('stone', 120, 8); } },
  ironBody: { fire: (c) => { c.buff('ironBody', 7); } },
  earthWall: { fire: (c) => { const p = c.ahead(2.3); c.engine.solids.raise({ kind: 'earth', position: { ...p, y: p.y - 0.2 }, yaw: c.self.yaw, half: { x: 2.4, y: 1.45, z: 0.42 }, hp: 130, life: 600, team: c.self.team }); c.area({ position: p, shape: { kind: 'circle', radius: 1.8 }, look: 'quake', damage: 12, knockback: 6, guard: 20 }); } },
  thunderCounter: { fire: (c) => { c.buff('thunderCounter', 4); } },
  immovableWarrior: { fire: (c) => { c.buff('immovable', 10); c.self.status.remove('chill'); c.self.status.remove('root'); } },
} satisfies AbilityBook;
