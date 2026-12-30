import RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from '../data/types';
import type { Heightmap } from '../world/TerrainGenerator';

let ready: Promise<void> | undefined;
/** Loads Rapier's WASM once. Await this before building a PhysicsWorld. */
export const initPhysics = () => (ready ??= RAPIER.init());

export type StaticShape =
  | { kind: 'box'; position: Vec3; half: Vec3; yaw?: number; pitch?: number }
  | { kind: 'cylinder'; position: Vec3; halfHeight: number; radius: number }
  /** An invisible edge of the playable area. Stops fighters, ignored by the camera and projectiles. */
  | { kind: 'fence'; position: Vec3; half: Vec3; yaw?: number };

const WORLD = 0x0001, FIGHTER = 0x0002, FENCE = 0x0004;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;
const RAY = groups(0xffff, WORLD);

export interface Body { readonly body: RAPIER.RigidBody; readonly collider: RAPIER.Collider; readonly controller: RAPIER.KinematicCharacterController; readonly centre: number }
export type ColliderHandle = RAPIER.Collider;

/** The only module that talks to Rapier. No DOM and no Three.js, so the whole fight also runs in Node. */
export class PhysicsWorld {
  private readonly world: RAPIER.World;
  private readonly bodies = new Set<Body>();
  private dirty = true;

  constructor(terrain: Heightmap, shapes: readonly StaticShape[], timestep: number) {
    this.world = new RAPIER.World({ x: 0, y: -26, z: 0 }); this.world.timestep = timestep;
    const n = terrain.cells, heights = new Float32Array((n + 1) * (n + 1));
    // Rapier stores height fields column by column, with rows along Z.
    for (let ix = 0; ix <= n; ix++) for (let iz = 0; iz <= n; iz++) heights[iz + ix * (n + 1)] = terrain.data[ix + iz * (n + 1)];
    this.world.createCollider(RAPIER.ColliderDesc.heightfield(n, n, heights, { x: terrain.size, y: 1, z: terrain.size }).setCollisionGroups(groups(WORLD, 0xffff)));
    for (const s of shapes) this.addStatic(s);
    this.world.step();
  }

  addStatic(s: StaticShape): ColliderHandle {
    const d = s.kind === 'cylinder' ? RAPIER.ColliderDesc.cylinder(s.halfHeight, s.radius) : RAPIER.ColliderDesc.cuboid(s.half.x, s.half.y, s.half.z);
    d.setTranslation(s.position.x, s.position.y, s.position.z).setCollisionGroups(s.kind === 'fence' ? groups(FENCE, FIGHTER) : groups(WORLD, 0xffff));
    if (s.kind !== 'cylinder') {
      const cy = Math.cos((s.yaw ?? 0) / 2), sy = Math.sin((s.yaw ?? 0) / 2), p = s.kind === 'box' ? (s.pitch ?? 0) / 2 : 0, cp = Math.cos(p), sp = Math.sin(p);
      d.setRotation({ x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp });
    }
    this.dirty = true; return this.world.createCollider(d);
  }
  removeStatic(h: ColliderHandle) { this.world.removeCollider(h, false); this.dirty = true; }

  createBody(radius: number, height: number, feet: Vec3): Body {
    const centre = height / 2, body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(feet.x, feet.y + centre, feet.z));
    const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(centre - radius, radius).setCollisionGroups(groups(FIGHTER, 0xffff)), body);
    const controller = this.world.createCharacterController(0.02);
    controller.enableAutostep(0.42, 0.15, false); controller.enableSnapToGround(0.4); controller.setMaxSlopeClimbAngle(0.87); controller.setMinSlopeSlideAngle(0.95);
    const b = { body, collider, controller, centre }; this.bodies.add(b); this.dirty = true; return b;
  }
  removeBody(b: Body) { if (!this.bodies.delete(b)) return; this.world.removeCharacterController(b.controller); this.world.removeRigidBody(b.body); this.dirty = true; }

  /** Sweeps a capsule by `delta`. `ghost` passes through other fighters, for dodges and the fallen. */
  move(b: Body, delta: Vec3, snap: boolean, ghost: boolean): { x: number; y: number; z: number; grounded: boolean } {
    if (snap) b.controller.enableSnapToGround(0.4); else b.controller.disableSnapToGround();
    b.controller.computeColliderMovement(b.collider, delta, undefined, ghost ? groups(FIGHTER, WORLD | FENCE) : undefined, (o) => o.handle !== b.collider.handle);
    const m = b.controller.computedMovement(), p = b.body.translation();
    b.body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
    return { x: m.x, y: m.y, z: m.z, grounded: b.controller.computedGrounded() };
  }
  teleport(b: Body, feet: Vec3) { const p = { x: feet.x, y: feet.y + b.centre, z: feet.z }; b.body.setTranslation(p, true); b.body.setNextKinematicTranslation(p); this.dirty = true; }
  setSolid(b: Body, solid: boolean) { b.collider.setCollisionGroups(solid ? groups(FIGHTER, 0xffff) : groups(FIGHTER, WORLD | FENCE)); }

  step() { this.world.step(); this.dirty = false; }
  private refresh() { if (this.dirty) { this.world.propagateModifiedBodyPositionsToColliders(); this.world.step(); this.dirty = false; } }

  /** Distance along a unit direction to the first solid part of the world, or `max`. Fighters and fences do not count. */
  raycast(o: Vec3, d: Vec3, max: number): number {
    this.refresh(); const hit = this.world.castRay(new RAPIER.Ray(o, d), max, true, undefined, RAY); return hit ? hit.timeOfImpact : max;
  }
  /** Like a ray, but with thickness, so a camera does not peek through corners. */
  spherecast(o: Vec3, d: Vec3, radius: number, max: number): number {
    this.refresh(); const hit = this.world.castShape(o, { x: 0, y: 0, z: 0, w: 1 }, d, new RAPIER.Ball(radius), 0, max, true, undefined, RAY); return hit ? hit.time_of_impact : max;
  }
  /** Height of the ground or of whatever stands on it, looking down from `y`. */
  floor(x: number, z: number, y = 200): number {
    // A ray that lands exactly on the seam between two terrain cells can slip through, so look again a hair to the side.
    for (const o of [0, 0.004, -0.007]) { const d = this.raycast({ x: x + o, y, z: z + o }, { x: 0, y: -1, z: 0 }, 400); if (d < 400) return y - d; }
    return y;
  }
  dispose() { this.bodies.clear(); this.world.free(); }
}
