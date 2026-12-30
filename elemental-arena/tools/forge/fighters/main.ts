import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WARRIOR_IDS } from '../../../packages/game-config/src/types';
import { WARRIORS } from '../../../packages/game-config/src/warriors';
import { forge, forgeClips } from '../glb';
import { makeJoints } from '../rig';
import { sharedClips } from './bodyClips';
import { palms, warriorClips, type StrikePath } from './clipset';
import { loadMotions } from './retarget';
import { LOOKS, PROPORTIONS, warrior } from './warriors';

// pnpm forge            rebuilds everything
// pnpm forge clips      rebuilds animation and strike paths only
// pnpm forge agni       rebuilds one warrior
const root = fileURLToPath(new URL('../../../', import.meta.url)), out = `${root}apps/client/public/models/`, only = process.argv.slice(2).filter((a) => a !== '--');
mkdirSync(out, { recursive: true });
const report = (name: string, file: string, since: number, note = '') => console.log(`${name.padEnd(10)} ${note} ${(statSync(file).size / 1e6).toFixed(2)} MB  ${((performance.now() - since) / 1000).toFixed(1)}s`);

if (!only.length || only.includes('clips')) {
  const t = performance.now(), j = makeJoints(PROPORTIONS), get = await loadMotions(fileURLToPath(new URL('../assets/universal-animation-library.glb', import.meta.url)), j);
  const motions = { walk: get('Walk_Loop'), run: get('Jog_Fwd_Loop'), sprint: get('Sprint_Loop'), roll: get('Roll'), death: get('Death01') };
  const strikes: Record<string, Record<string, StrikePath>> = {}, hands: Record<string, number[][]> = {};
  for (const w of WARRIOR_IDS) {
    const made = warriorClips(j, w, motions), file = `${out}clips-${w}.glb`; strikes[w] = made.paths;
    hands[w] = [...WARRIORS[w].abilities, WARRIORS[w].ultimate].map((a, i) => palms(j, made.clips.find((c) => c.name === `${w}_c${i}`)!, a.release));
    await forgeClips(PROPORTIONS, file, made.clips); report(w, file, t, `${made.clips.length} clips`);
  }
  await forgeClips(PROPORTIONS, `${out}clips-shared.glb`, sharedClips(j, motions)); report('shared', `${out}clips-shared.glb`, t);
  writeFileSync(`${root}packages/game-config/src/strikePaths.json`, `${JSON.stringify({ strikes, hands })}\n`);
}
for (const look of LOOKS) {
  if (only.length && !only.includes(look.id)) continue;
  const t = performance.now(), file = `${out}${look.id}.glb`, { tris, farTris } = await forge(await warrior(look), file, []);
  report(look.id, file, t, `${(tris / 1000).toFixed(1)}k triangles, ${(farTris / 1000).toFixed(1)}k far away`);
}
