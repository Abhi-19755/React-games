import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WEAPON_IDS } from '../../../src/data/types';
import { forge, forgeClips } from '../glb';
import { makeJoints } from '../rig';
import { loadMotions } from './retarget';
import { LOOKS, PROPORTIONS, warrior } from './warriors';
import { sharedClips, weaponClips, type WeaponPath } from './weaponClips';

// npm run forge              rebuilds everything
// npm run forge -- clips     rebuilds animation and blade paths only
// npm run forge -- archer    rebuilds one character
const app = fileURLToPath(new URL('../../../', import.meta.url)), out = `${app}public/models/`, only = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const report = (name: string, file: string, since: number, note = '') => console.log(`${name.padEnd(13)} ${note} ${(statSync(file).size / 1e6).toFixed(2)} MB  ${((performance.now() - since) / 1000).toFixed(1)}s`);

if (!only.length || only.includes('clips')) {
  const t = performance.now(), j = makeJoints(PROPORTIONS), get = await loadMotions(fileURLToPath(new URL('../assets/universal-animation-library.glb', import.meta.url)), j);
  const motions = { walk: get('Walk_Loop'), run: get('Jog_Fwd_Loop'), sprint: get('Sprint_Loop'), roll: get('Roll'), death: get('Death01') };
  const paths: Record<string, WeaponPath> = {}, shared = sharedClips(j, motions);
  for (const w of WEAPON_IDS) {
    const made = weaponClips(j, w, motions), file = `${out}clips-${w}.glb`; Object.assign(paths, made.paths);
    await forgeClips(PROPORTIONS, file, made.clips); report(w, file, t, `${made.clips.length} clips`);
  }
  await forgeClips(PROPORTIONS, `${out}clips-shared.glb`, shared); report('shared', `${out}clips-shared.glb`, t, `${shared.length} clips`);
  writeFileSync(`${app}src/data/weaponPaths.json`, `${JSON.stringify(paths)}\n`);
}
for (const look of LOOKS) {
  if (only.length && !only.includes(look.id)) continue;
  const t = performance.now(), file = `${out}${look.id}.glb`, { tris } = await forge(warrior(look), file, []);
  report(look.id, file, t, `${(tris / 1000).toFixed(1)}k triangles`);
}
