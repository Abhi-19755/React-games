import { WARRIOR_IDS, type WarriorId } from '@ea/config';
import type { AnimationClip } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

import { ROOT } from '../root';

const MODEL = (id: WarriorId) => `${ROOT}models/${id}.glb`, CLIPS = (id: WarriorId | 'shared') => `${ROOT}models/clips-${id}.glb`;
export interface Progress { done: number; total: number; bytes: number; failed: string[] }

/** Loads each file once and shares it. A failure is retried twice, then reported so the game can say so. */
class Assets {
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly pending = new Map<string, Promise<GLTF>>();
  private readonly ready = new Map<string, GLTF>();
  arrived: () => void = () => undefined; /** Settles once everything the game needs at the start is here. */ readonly whenLoaded = new Promise<void>((r) => { this.arrived = r; });
  readonly progress: Progress = { done: 0, total: 0, bytes: 0, failed: [] };

  private get(url: string): Promise<GLTF> {
    let p = this.pending.get(url);
    if (!p) {
      this.progress.total++;
      p = this.fetch(url, 2).then((g) => { this.ready.set(url, g); this.progress.done++; return g; }, (e: unknown) => { this.pending.delete(url); this.progress.total--; this.progress.failed.push(url); throw e; });
      this.pending.set(url, p);
    }
    return p;
  }
  private async fetch(url: string, retries: number): Promise<GLTF> {
    try { const r = await fetch(url); if (!r.ok) throw new Error(`${url} answered ${r.status}`); const b = await r.arrayBuffer(); this.progress.bytes += b.byteLength; return await this.loader.parseAsync(b, ''); }
    catch (e) { if (!retries) throw e; await new Promise((r) => setTimeout(r, 400)); return this.fetch(url, retries - 1); }
  }
  /** Loads warriors with their animations. */
  async load(ids: readonly WarriorId[]) { await Promise.all([this.get(CLIPS('shared')), ...[...new Set(ids)].flatMap((id) => [this.get(MODEL(id)), this.get(CLIPS(id))])]); }
  loadAll() { return this.load(WARRIOR_IDS); }
  has(id: WarriorId) { return this.ready.has(MODEL(id)) && this.ready.has(CLIPS(id)); }
  model(id: WarriorId): GLTF { const g = this.ready.get(MODEL(id)); if (!g) throw new Error(`${id} is not loaded`); return g; }
  clips(id: WarriorId): AnimationClip[] { return [...(this.ready.get(CLIPS(id))?.animations ?? []), ...(this.ready.get(CLIPS('shared'))?.animations ?? [])]; }
}
export const assets = new Assets();
