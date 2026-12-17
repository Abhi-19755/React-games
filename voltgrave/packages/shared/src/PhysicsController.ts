import RAPIER from '@dimforge/rapier3d-compat';
import type { ArenaDefinition, BodyStats, Vec3 } from './types';

let ready: Promise<void> | undefined;
/** Loads Rapier's WASM once. Await this before constructing a PhysicsController. */
export const initPhysics = () => (ready ??= RAPIER.init());

/** Characters are solid to each other and the arena; camera rays only see the arena. */
const ARENA_GROUP = 0x0001_ffff;
const FIGHTER_GROUP = 0x0002_ffff;
const RAY_ARENA_ONLY = 0xffff_0001;

function rampDesc(h: Vec3): RAPIER.ColliderDesc {
  const top = h.y * 2;
  const desc = RAPIER.ColliderDesc.convexHull(new Float32Array([
    -h.x, 0, h.z, h.x, 0, h.z, -h.x, 0, -h.z, h.x, 0, -h.z, -h.x, top, -h.z, h.x, top, -h.z,
  ]));
  if (!desc) throw new Error('Degenerate ramp collider');
  return desc;
}

export interface CharacterBody {
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly controller: RAPIER.KinematicCharacterController;
  /** Feet to capsule centre. */
  readonly centre: number;
}

/** The only module that talks to Rapier. No DOM, no Three.js, so it also runs in Node. */
export class PhysicsController {
  private readonly world: RAPIER.World;
  private readonly characters = new Set<CharacterBody>();

  constructor(arena: ArenaDefinition, readonly timestep: number) {
    this.world = new RAPIER.World({ x: 0, y: -24, z: 0 });
    this.world.timestep = timestep;
    for (const c of arena.colliders) {
      const desc = c.kind === 'box' ? RAPIER.ColliderDesc.cuboid(c.half.x, c.half.y, c.half.z)
        : c.kind === 'ramp' ? rampDesc(c.half)
        : RAPIER.ColliderDesc.cylinder(c.halfHeight, c.radius);
      desc.setTranslation(c.position.x, c.position.y, c.position.z);
      // Barriers stop fighters but must not pull the camera in.
      desc.setCollisionGroups(c.tag === 'barrier' ? 0x0004_0002 : ARENA_GROUP);
      if (c.kind === 'box' && c.yaw) {
        desc.setRotation({ x: 0, y: Math.sin(c.yaw / 2), z: 0, w: Math.cos(c.yaw / 2) });
      }
      this.world.createCollider(desc);
    }
    this.world.step();
  }

  createCharacter(stats: BodyStats, feet: Vec3): CharacterBody {
    const centre = stats.height / 2;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(feet.x, feet.y + centre, feet.z));
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(centre - stats.radius, stats.radius).setCollisionGroups(FIGHTER_GROUP), body);
    const controller = this.world.createCharacterController(0.02);
    controller.enableAutostep(0.32, 0.12, false);
    controller.enableSnapToGround(0.3);
    controller.setMaxSlopeClimbAngle(Math.PI / 4);
    const character = { body, collider, controller, centre };
    this.characters.add(character);
    this.world.step();
    return character;
  }

  /** Sweeps the capsule by `delta`. Returns the movement the world allowed. */
  moveCharacter(c: CharacterBody, delta: Vec3, snap: boolean): { moved: Vec3; grounded: boolean } {
    if (snap) c.controller.enableSnapToGround(0.3); else c.controller.disableSnapToGround();
    c.controller.computeColliderMovement(c.collider, delta, undefined, undefined, (other) => other.handle !== c.collider.handle);
    const m = c.controller.computedMovement();
    const p = c.body.translation();
    c.body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
    return { moved: { x: m.x, y: m.y, z: m.z }, grounded: c.controller.computedGrounded() };
  }

  /** Puts a body back without stepping. Call `step` once everyone has been placed. */
  place(c: CharacterBody, feet: Vec3) {
    const p = { x: feet.x, y: feet.y + c.centre, z: feet.z }; c.body.setTranslation(p, true); c.body.setNextKinematicTranslation(p);
  }

  teleport(c: CharacterBody, feet: Vec3) {
    const p = { x: feet.x, y: feet.y + c.centre, z: feet.z };
    c.body.setTranslation(p, true);
    c.body.setNextKinematicTranslation(p);
    this.world.step();
  }

  feet(c: CharacterBody): Vec3 {
    const p = c.body.translation();
    return { x: p.x, y: p.y - c.centre, z: p.z };
  }

  step() { this.world.step(); }

  /** Distance to the first arena surface along a unit direction, or `max`. */
  raycast(origin: Vec3, dir: Vec3, max: number): number {
    const hit = this.world.castRay(new RAPIER.Ray(origin, dir), max, true, undefined, RAY_ARENA_ONLY);
    return hit ? hit.timeOfImpact : max;
  }

  dispose() { this.characters.clear(); this.world.free(); }
}
