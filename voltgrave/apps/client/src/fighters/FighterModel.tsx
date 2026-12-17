import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Color, Group, Mesh, MeshBasicMaterial, Vector4, type MeshStandardMaterial } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { FIGHTERS, MAX_ENERGY, type FighterDefinition, type FighterId, type FighterState } from '@voltgrave/shared';
import { audio } from '../audio/AudioManager';
import { fx } from '../effects/fx';
import { useGame } from '../game/GameStateManager';
import { AnimationController } from './AnimationController';
import { surfaceMaterial } from './surface';

/** Optional JSON map of fighter id to URL, for hosts that keep models somewhere else, such as a CDN. */
const hosted: Partial<Record<FighterId, string>> = JSON.parse(import.meta.env.VITE_MODEL_URLS || '{}');
export const modelUrl = (id: FighterId) => hosted[id] ?? `${import.meta.env.BASE_URL}${FIGHTERS[id].model}`;

/** Draws one fighter (player 0 or 1) at the state held in `state`, which the match loop updates every frame. */
export function FighterModel({ def, state, index, you }: { def: FighterDefinition; state: RefObject<FighterState>; index: number; you: boolean }) {
  const id = def.id, gltf = useGLTF(modelUrl(id)), group = useRef<Group>(null), disc = useRef<Mesh>(null), steps = useRef(0);
  const glow = useMemo(() => ({ value: new Vector4() }), []), accent = useMemo(() => new Color(def.accent), [def.accent]);
  const { scene, anim, materials } = useMemo(() => {
    const scene = clone(gltf.scene), materials: MeshStandardMaterial[] = [];
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const m = surfaceMaterial(o.material, glow); materials.push(m); o.material = m;
      o.castShadow = o.receiveShadow = true;
      // Bounds are measured in bind pose, so a lunging limb could be culled while visible.
      o.frustumCulled = false;
    });
    const rig = gltf.scene.getObjectByName('Armature');
    if (!rig?.userData.clips) throw new Error(`${id}: model has no clip metadata`);
    return { scene, materials, anim: new AnimationController(scene, gltf.animations, rig.userData.clips) };
  }, [gltf, id, glow]);
  const ring = useMemo(() => new MeshBasicMaterial({ color: you ? '#e9f4f2' : '#ff3d2e', transparent: true, opacity: 0.55, depthWrite: false }), [you]);
  useEffect(() => () => { anim.dispose(); materials.forEach((m) => m.dispose()); }, [anim, materials]);

  useEffect(() => { fx.rigs[index] = scene; return () => { if (fx.rigs[index] === scene) fx.rigs[index] = null; }; }, [scene, index]);

  useFrame(({ clock }, dt) => {
    const s = state.current, g = group.current;
    if (!s || !g) return;
    g.position.set(s.position.x, s.position.y, s.position.z); g.rotation.y = s.yaw;
    const { screen, mode } = useGame.getState(); const alone = screen === 'menu' || screen === 'lobby'; g.visible = you || !alone;
    if (!g.visible || (screen === 'paused' && mode !== 'online')) return;
    // Freeze the pose during impact, with a small shudder for whoever was hit.
    const c = s.combat, struck = c.action === 'hit' || c.action === 'launched' || c.action === 'blockstun';
    if (c.frozen && struck) g.position.x += Math.sin(clock.elapsedTime * 110) * 0.022;
    anim.update(s, c.frozen ? 0 : Math.min(dt, 0.05) * fx.timeScale, !alone);
    if (anim.footfalls !== steps.current) { steps.current = anim.footfalls; if (!alone) audio.step(index, def.id, you ? -0.15 : 0.15, Math.min(1, Math.hypot(s.velocity.x, s.velocity.z) / 6)); }
    // Rim light tells the story: white impact, warm charge for a full meter, blaze during an ultimate.
    const flash = fx.flash[index], full = c.energy >= MAX_ENERGY ? 0.28 + 0.16 * Math.sin(clock.elapsedTime * 5) : 0, blaze = c.move === 'ultimate' ? 1.5 : c.move === 'special' ? 0.7 : 0, ghost = (c.action === 'dodge' || c.action === 'roll') && c.invulnerable ? 0.9 : 0;
    const a = full + blaze + ghost + (def.spectral ? 0.8 : 0) + (c.enraged ? 0.55 + 0.2 * Math.sin(clock.elapsedTime * 11) : 0);
    glow.value.set(accent.r * a + flash, accent.g * a + flash, accent.b * a + flash, flash * 0.3);
    if (disc.current) { disc.current.visible = !alone; disc.current.position.y = fx.floor(index) - s.position.y + 0.025; }
  });
  return <group ref={group}><primitive object={scene} scale={def.scale ?? 1} />
    <mesh ref={disc} rotation-x={-Math.PI / 2} material={ring} layers={1}><ringGeometry args={[def.body.radius + 0.16, def.body.radius + 0.2, 48]} /></mesh></group>;
}
