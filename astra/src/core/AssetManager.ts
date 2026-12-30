import type { AnimationClip } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CHARACTER_URL, CLIP_URL, FALLBACK_CHARACTER, type CharacterId } from '../data/assets';
import type { WeaponId } from '../data/types';

export interface LoadReport { done: number; total: number; failed: string[] }

/** Loads each file once, on demand, and shares it. Failures are retried, then reported instead of thrown away. */
class AssetManager {
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly pending = new Map<string, Promise<GLTF>>();
  private readonly ready = new Map<string, GLTF>();
  readonly failed = new Set<string>();

  private file(url: string): Promise<GLTF> {
    let p = this.pending.get(url);
    if (!p) {
      p = this.attempt(url, 3).then((g) => { this.ready.set(url, g); this.failed.delete(url); return g; }, (e: unknown) => { this.failed.add(url); this.pending.delete(url); throw e; });
      this.pending.set(url, p);
    }
    return p;
  }
  private async attempt(url: string, tries: number): Promise<GLTF> {
    for (let i = 1; ; i++) try { return await this.loader.loadAsync(url); } catch (e) {
      if (i >= tries) throw new Error(`Could not load ${url}`, { cause: e });
      await new Promise((r) => setTimeout(r, 300 * i * i));
    }
  }
  /** Loads the characters and weapon animation a fight needs. A missing character falls back; missing animation is an error. */
  async preload(characters: readonly CharacterId[], weapons: readonly WeaponId[], progress?: (r: LoadReport) => void): Promise<LoadReport> {
    const clips = [CLIP_URL.shared, ...new Set(weapons.map((w) => CLIP_URL[w]))], models = [...new Set<CharacterId>([...characters])].map((c) => CHARACTER_URL[c]);
    const r: LoadReport = { done: 0, total: clips.length + models.length, failed: [] }, tick = () => { r.done++; progress?.({ ...r }); };
    await Promise.all([
      ...clips.map((u) => this.file(u).then(tick)),
      ...models.map((u) => this.file(u).then(tick, async () => { r.failed.push(u); await this.file(CHARACTER_URL[FALLBACK_CHARACTER]); tick(); })),
    ]);
    return r;
  }
  character(id: CharacterId): GLTF {
    const g = this.ready.get(CHARACTER_URL[id]) ?? this.ready.get(CHARACTER_URL[FALLBACK_CHARACTER]);
    if (!g) throw new Error(`Character "${id}" was used before it was loaded`); return g;
  }
  clips(weapon: WeaponId): AnimationClip[] {
    const own = this.ready.get(CLIP_URL[weapon]), shared = this.ready.get(CLIP_URL.shared);
    if (!own || !shared) throw new Error(`Animation for "${weapon}" was used before it was loaded`); return [...own.animations, ...shared.animations];
  }
}
export const assets = new AssetManager();
