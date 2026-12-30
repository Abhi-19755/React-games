import type { ArenaId } from '@ea/config';
import { LayoutBuilder, type Prop } from '../layout';
import { distanceToPath, generateTerrain, type Heightmap } from '../terrain';
import type { ArenaScene } from '../types';
import { forest } from './forest';
import { islands } from './islands';
import { monastery } from './monastery';
import { temple } from './temple';
import { volcano } from './volcano';

export const SCENES: Record<ArenaId, ArenaScene> = { temple, monastery, volcano, islands, forest };
export interface ArenaLand { realm: ArenaScene; land: Heightmap; props: Prop[] }
/** Heights and scenery of an arena. The same every time, because the layout is seeded. */
export function buildArena(id: ArenaId): ArenaLand {
  const realm = SCENES[id], land = generateTerrain(realm.terrain), river = realm.terrain.river;
  const b = new LayoutBuilder(land, realm.terrain.seed * 17, (x, z) => (!!river && distanceToPath(x, z, river.points) < river.width * 1.35) || (Math.abs(x) < 7 && z > 0 && z < 110) || (id === 'temple' && Math.abs(x) < 20 && z < -40 && z > -110)); realm.layout(b); if (!realm.clouds.low) for (const f of realm.falls ?? []) b.cliff(f); return { realm, land, props: b.props };
}
