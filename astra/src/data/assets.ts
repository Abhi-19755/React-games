import type { WeaponId } from './types';

/**
 * Every external file the game loads. To swap in an authored model, change the path here.
 * Characters must use the 22 Mixamo-named bones and rest pose written by the forge (Blender opens these files directly).
 */
export const CHARACTER_IDS = ['swordsman', 'gadhaWarrior', 'archer', 'spearman', 'soldier', 'guardian', 'rakshasa', 'vetala', 'shilaraja', 'suvarna', 'vajrakaya', 'kalavetala', 'agnisura'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];
export const CHARACTER_URL = Object.fromEntries(CHARACTER_IDS.map((id) => [id, `./models/${id}.glb`])) as Record<CharacterId, string>;
export const CLIP_URL: Record<WeaponId | 'shared', string> = { sword: './models/clips-sword.glb', gadha: './models/clips-gadha.glb', bow: './models/clips-bow.glb', spear: './models/clips-spear.glb', shared: './models/clips-shared.glb' };
/** Shown instead of a character whose file fails to load, so a missing download never stops the game. */
export const FALLBACK_CHARACTER: CharacterId = 'soldier';
