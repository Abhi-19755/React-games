import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color, DirectionalLight, HemisphereLight, Mesh, Object3D, PMREMGenerator, Scene, SphereGeometry, Vector3, type WebGLRenderTarget } from 'three';
import type { RealmDefinition } from '../realms/types';
import { world } from '../shaders/common';
import { skyMaterial } from '../shaders/sky';
import type { Flash, WeatherSystem } from './WeatherSystem';
import { sunAt } from './WeatherSystem';

/** Sun or moon, sky dome, image-based light from that same sky, and the day passing over all of them. */
export function Lighting({ realm, weather, shadow, focus, onFlash, paused }: { realm: RealmDefinition; weather: WeatherSystem; shadow: number; focus: { x: number; y: number; z: number }; onFlash(f: Flash): void; paused: () => boolean }) {
  const { gl, scene } = useThree();
  const rig = useMemo(() => {
    const p = realm.palette, sun = new DirectionalLight(p.sun, p.sunPower), target = new Object3D(), sky = new HemisphereLight(p.ambientSky, p.ambientGround, p.ambient), dome = new Mesh(new SphereGeometry(1, 48, 24), skyMaterial(p)); dome.frustumCulled = false; dome.renderOrder = -10; dome.scale.setScalar(900); sun.target = target;
    if (shadow) { sun.castShadow = true; sun.shadow.mapSize.set(shadow, shadow); const c = sun.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.near = 1; c.far = 260; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.intensity = 0.92; }
    return { sun, target, sky, dome, base: sunAt(realm.hour).strength, color: new Color(p.sun), fog: new Color(p.fog), night: new Color('#9dbdf0'), warm: new Color('#ff9a52'), lastLight: -1, pmrem: new PMREMGenerator(gl), env: null as WebGLRenderTarget | null, right: new Vector3(), up: new Vector3(), at: new Vector3(), f: new Vector3() };
  }, [realm, shadow, gl]);
  useEffect(() => () => { rig.env?.dispose(); rig.pmrem.dispose(); rig.dome.geometry.dispose(); rig.dome.material.dispose(); rig.sun.dispose(); scene.environment = null; }, [rig, scene]);
  useFrame((_, dt) => {
    const p = realm.palette, step = Math.min(dt, 0.1); if (!paused()) { world.uTime.value += step; weather.step(step, onFlash); }
    const s = sunAt(weather.hour), k = Math.min(1.35, Math.max(0.35, s.strength / rig.base)) * (1 - (weather.raining ? weather.intensity * 0.4 : 0)), started = sunAt(realm.hour).night; world.uSunDir.value.set(s.x, s.y, s.z); world.uWind.value = weather.wind; world.uWet.value = weather.wet; world.uFlash.value = weather.flash;
    // The palette is painted for the realm's opening hour. As the day moves on it warms, cools and dims from there.
    const c = rig.sun.color.copy(rig.color); if (s.night && !started) c.lerp(rig.night, 0.85); else if (!s.night) c.lerp(rig.warm, Math.max(0, 0.45 - s.y) * 0.8); world.uSunColor.value.copy(c).multiplyScalar(0.55 + 0.4 * k); rig.sun.intensity = p.sunPower * k + weather.flash * 3.2; rig.sky.intensity = p.ambient * (0.45 + 0.55 * k) + weather.flash * 1.6; world.uFogColor.value.copy(rig.fog).multiplyScalar(0.35 + 0.65 * k); world.uFogDensity.value = p.fogDensity * (1 + (weather.raining ? weather.intensity * 0.7 : 0)); world.uGroundFog.value = p.groundFog; world.uFogBase.value = realm.terrain.raise - 4;
    const u = rig.dome.material.uniforms; u.uLight.value = 0.3 + 0.7 * k; u.uMoon.value = s.night ? 1 : 0; u.uStars.value = s.night ? Math.max(p.stars, 0.6) : p.stars * 0.4; u.uCover.value = Math.min(0.95, p.cloudCover + (weather.raining ? weather.intensity * 0.3 : 0));
    // The shadow box follows the action in whole texels, so edges do not crawl.
    const d = world.uSunDir.value; rig.right.set(d.z, 0, -d.x).normalize(); rig.up.crossVectors(d, rig.right); const texel = shadow ? 76 / shadow : 1, a = Math.round((focus.x * rig.right.x + focus.z * rig.right.z) / texel) * texel, f = rig.f.set(focus.x, focus.y, focus.z), off = a - f.dot(rig.right), b = f.dot(rig.up), off2 = Math.round(b / texel) * texel - b; rig.at.copy(f).addScaledVector(rig.right, off).addScaledVector(rig.up, off2); rig.target.position.copy(rig.at); rig.sun.position.copy(rig.at).addScaledVector(d, 130); rig.target.updateMatrixWorld();
    if (Math.abs(k - rig.lastLight) > 0.09) { rig.lastLight = k; const s2 = new Scene(), dome = new Mesh(rig.dome.geometry, rig.dome.material); dome.frustumCulled = false; s2.add(dome); const tone = gl.toneMapping; gl.toneMapping = 0; const next = rig.pmrem.fromScene(s2, 0.02, 0.1, 50); gl.toneMapping = tone; rig.env?.dispose(); rig.env = next; scene.environment = next.texture; scene.environmentIntensity = 0.95; }
  }, -2);
  return <><primitive object={rig.dome} /><primitive object={rig.sun} /><primitive object={rig.target} /><primitive object={rig.sky} /></>;
}
