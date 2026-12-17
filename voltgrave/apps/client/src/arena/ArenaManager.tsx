import { lazy, useEffect } from 'react';
import type { ArenaId } from '@voltgrave/shared';
import { live } from '../game/live';
import type { ArenaProps } from './kit';
import { Stormdeck } from './Stormdeck';

/** Maps arena ids to their scenes. Only the first is in the main download: the others load when someone goes there. */
const SCENES: Record<ArenaId, React.ComponentType<ArenaProps>> = { stormdeck: Stormdeck, cinderway: lazy(() => import('./Cinderway')), lanternwell: lazy(() => import('./Lanternwell')) };

function Arrived({ id }: { id: ArenaId }) { useEffect(() => { live.arena = id; return () => { live.arena = null; }; }, [id]); return null; }

export function ArenaManager({ id, ...props }: { id: ArenaId } & ArenaProps) {
  const Scene = SCENES[id];
  return <><Scene key={id} {...props} /><Arrived key={`at-${id}`} id={id} /></>;
}
