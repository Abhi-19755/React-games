import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { forge } from './glb';
import { dolmen } from './recipes/dolmen';
import { kiln } from './recipes/kiln';
import { quillon } from './recipes/quillon';
import { voltgrave } from './recipes/voltgrave';

const out = fileURLToPath(new URL('../../../apps/client/public/models/', import.meta.url)), only = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const r of [kiln, dolmen, quillon, voltgrave]) {
  if (only.length && !only.includes(r.id)) continue;
  const t = performance.now(), file = `${out}${r.id}.glb`, { tris } = await forge(r, file);
  console.log(`${r.id.padEnd(8)} ${(tris / 1000).toFixed(1)}k triangles  ${(statSync(file).size / 1e6).toFixed(2)} MB  ${((performance.now() - t) / 1000).toFixed(1)}s`);
}
