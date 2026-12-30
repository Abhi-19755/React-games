import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { RealmLand } from '../realms';
import { terrainMaterial } from '../shaders/terrain';
import { ChunkManager } from './ChunkManager';
import { perf } from '../utils/perf';

export function Terrain({ land, detail }: { land: RealmLand; detail: number }) {
  const chunks = useMemo(() => new ChunkManager(land.land, terrainMaterial(land.realm), detail), [land, detail]);
  useEffect(() => () => chunks.dispose(), [chunks]);
  useFrame(({ camera }) => { chunks.update(camera); perf.chunks = chunks.stats.visible; });
  return <primitive object={chunks.group} />;
}
