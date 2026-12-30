import type { RealmId } from '../data/types';
import { generateTerrain, distanceToPath, type Heightmap } from '../world/TerrainGenerator';
import { LayoutBuilder, platformShapes, PROPS, solidShapes, type Prop } from '../world/propLayout';
import { PhysicsWorld, type StaticShape } from '../physics/PhysicsWorld';
import type { CollisionManager } from '../physics/CollisionManager';
import { cursedForest } from './CursedForest';
import { forgottenTemple } from './ForgottenTemple';
import { goldenKingdom } from './GoldenKingdom';
import { heavenlyArena } from './HeavenlyArena';
import { realmOfDestruction } from './RealmOfDestruction';
import type { RealmDefinition } from './types';

export const REALMS: Record<RealmId, RealmDefinition> = { temple: forgottenTemple, kingdom: goldenKingdom, arena: heavenlyArena, forest: cursedForest, destruction: realmOfDestruction };
export const REALM_ORDER: readonly RealmId[] = ['temple', 'kingdom', 'arena', 'forest', 'destruction'];
export interface RealmLand { realm: RealmDefinition; land: Heightmap; props: Prop[] }

/** Heights and props of a realm. Pure data: tests and the renderer build from the same result. */
export function buildRealm(id: RealmId): RealmLand {
  const realm = REALMS[id], land = generateTerrain(realm.terrain), river = realm.terrain.river;
  const b = new LayoutBuilder(land, realm.terrain.seed * 17, (x, z) => (!!river && distanceToPath(x, z, river.points) < river.width * 1.35) || (Math.abs(x) < 13 && z > 0 && z < 190)); realm.layout(b);
  return { realm, land, props: b.props };
}
/** Beyond this the peaks are walls, so nobody falls off the world. */
const EDGE = 492;
export function buildPhysics(r: RealmLand, timestep: number): PhysicsWorld {
  const shapes: StaticShape[] = r.realm.platforms.flatMap(platformShapes);
  for (const p of r.props) if (!PROPS[p.kind].breaks) shapes.push(...solidShapes(p));
  for (const [x, z, yaw] of [[0, EDGE, 0], [0, -EDGE, 0], [EDGE, 0, Math.PI / 2], [-EDGE, 0, Math.PI / 2]]) shapes.push({ kind: 'fence', position: { x, y: 100, z }, half: { x: 512, y: 400, z: 2 }, yaw });
  return new PhysicsWorld(r.land, shapes, timestep);
}
/** Registers smashable props. Returns the prop index for each breakable id, so the renderer can hide the right one. */
export function registerBreakables(r: RealmLand, solids: CollisionManager): Map<number, number> {
  const map = new Map<number, number>();
  r.props.forEach((p, i) => { const info = PROPS[p.kind], shape = solidShapes(p)[0]; if (info.breaks && shape) map.set(solids.addBreakable({ kind: p.kind, position: { x: p.x, y: p.y, z: p.z }, radius: info.radius * p.scale, height: 3 * p.scale, hp: info.breaks * p.scale }, shape).id, i); }); return map;
}
