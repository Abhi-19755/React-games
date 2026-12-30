// Sky, sun, haze, falling snow, and the change between weathers.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { SUN } from '../shared/map.js';
import { HAZE, U } from './materials.js';
import { QUALITY, WEATHER, useGame } from '../store.js';

const sun = new THREE.Vector3(...SUN);
const skyU = { uFog: { value: new THREE.Color() }, uClear: { value: 1 }, uCloud: { value: 0.35 }, uDisc: { value: 1 } };

function skyMesh() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, ...skyU },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`varying vec3 vD; uniform vec3 uFog; uniform float uClear, uCloud, uDisc, uTime; uniform sampler2D uNoise; ${HAZE}
    void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0); vec3 hz = hazeColor(d, uFog);
      vec3 zen = mix(uFog * 0.92, vec3(0.045, 0.135, 0.36), uClear), mid = mix(uFog, vec3(0.17, 0.36, 0.68), uClear);
      vec3 c = mix(mix(hz, mid, smoothstep(0.0, 0.26, h)), zen, smoothstep(0.12, 0.75, h));
      float s = max(dot(d, vec3(${SUN.join(',')})), 0.0);
      c += vec3(1.0, 0.80, 0.56) * (pow(s, 9.0) * 0.16 + pow(s, 180.0) * 0.9) * uClear;
      vec2 q = d.xz / (h + 0.13); // high cirrus, then cumulus near the ridges
      float ci = texture2D(uNoise, q * vec2(0.035, 0.10) + uTime * 0.0006).r * 0.65 + texture2D(uNoise, q * vec2(0.12, 0.25) + 0.4 + uTime * 0.001).g * 0.35;
      float cm = texture2D(uNoise, q * 0.045 + uTime * 0.0011).r * 0.7 + texture2D(uNoise, q * 0.17 + uTime * 0.0014).r * 0.3;
      float a = smoothstep(0.62 - uCloud * 0.12, 0.80, ci) * 0.40 + smoothstep(0.66 - uCloud * 0.22, 0.80 - uCloud * 0.08, cm) * 0.75;
      a *= smoothstep(0.015, 0.16, d.y); vec3 cc = mix(uFog * 1.12, vec3(1.0, 0.97, 0.94) * 1.05, uClear) * (0.80 + 0.35 * (cm - 0.4)); cc += vec3(1.0, 0.7, 0.4) * pow(s, 8.0) * 0.8 * uClear;
      c = mix(c, cc, clamp(a, 0.0, 0.92));
      c += vec3(1.0, 0.90, 0.74) * smoothstep(0.99945, 0.99975, s) * 26.0 * uDisc * (1.0 - a * 0.7);
      if (d.y < 0.0) c = mix(hz, uFog * vec3(1.05, 1.08, 1.12), smoothstep(0.0, -0.25, d.y));
      gl_FragColor = vec4(c, 1.0); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10; return mesh;
}

function Snowfall({ count, amount }) {
  const pts = useMemo(() => {
    const g = new THREE.BufferGeometry(), p = new Float32Array(count * 3), r = new Float32Array(count); for (let i = 0; i < count; i++) { p.set([Math.random(), Math.random(), Math.random()], i * 3); r[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uDrift: { value: new THREE.Vector3() }, uAmount: amount, uPx: { value: 1 }, uTint: skyU.uFog },
      vertexShader: /* glsl */`attribute float aR; uniform vec3 uDrift; uniform float uTime, uAmount, uPx; varying float vA;
      void main(){ vec3 B = vec3(28.0, 18.0, 28.0); vec3 p = position * B + uDrift * (0.75 + 0.5 * aR); p.xz += 0.5 * vec2(sin(uTime * 0.9 + aR * 40.0), cos(uTime * 0.7 + aR * 60.0));
        p = mod(p - cameraPosition, B) - B * 0.5; float d = length(p); vA = step(aR, uAmount) * smoothstep(0.7, 2.2, d) * (1.0 - smoothstep(8.0, 13.5, d));
        vec4 mv = viewMatrix * vec4(p + cameraPosition, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * (0.022 + 0.042 * fract(aR * 17.0)) / max(-mv.z, 0.4); gl_PointSize = clamp(gl_PointSize, 1.0, 26.0); }`,
      fragmentShader: 'varying float vA; uniform vec3 uTint; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, d) * vA * 0.85; if (a < 0.01) discard; gl_FragColor = vec4(mix(uTint, vec3(1.0), 0.75) * 1.05, a); }' });
    const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 20; return o;
  }, [count, amount]);
  useFrame(({ gl, camera, size }, dt) => { const w = U.uWind.value, d = pts.material.uniforms.uDrift.value; dt = Math.min(dt, 0.1); d.x += dt * w * 9.5; d.z += dt * w * 5.5; d.y -= dt * (1.1 + w * 1.5); pts.material.uniforms.uPx.value = (size.height * gl.getPixelRatio()) / Math.tan((camera.fov * Math.PI) / 360) ; });
  return <primitive object={pts} />;
}

export function Atmosphere() {
  const { gl, scene } = useThree(), quality = useGame((s) => s.quality), light = useRef(), grey = useRef(), Q = QUALITY[quality];
  const sky = useMemo(skyMesh, []), amount = useMemo(() => ({ value: 0 }), []), cur = useMemo(() => { const w = WEATHER[useGame.getState().weather]; return { ...w, color: [...w.color] }; }, []);
  useEffect(() => { // surroundings used for ambient light and reflections on the ice
    scene.fog = new THREE.FogExp2(0xffffff, 0.0002); const s = new THREE.Scene(), m = skyMesh(); s.add(m);
    skyU.uFog.value.setRGB(...WEATHER.clear.color); skyU.uDisc.value = 0; skyU.uClear.value = 1; const pm = new THREE.PMREMGenerator(gl), rt = pm.fromScene(s, 0.02); scene.environment = rt.texture; skyU.uDisc.value = 1; pm.dispose();
    return () => { rt.dispose(); scene.environment = null; };
  }, [gl, scene]);
  const target = useMemo(() => new THREE.Object3D(), []), tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, dt) => {
    dt = Math.min(dt, 0.1); U.uTime.value += dt; const w = WEATHER[useGame.getState().weather], k = 1 - Math.exp(-dt * 0.9);
    for (const n of ['fog', 'sun', 'sky', 'snow', 'wind', 'cloud']) cur[n] += (w[n] - cur[n]) * k; for (let i = 0; i < 3; i++) cur.color[i] += (w.color[i] - cur.color[i]) * k;
    if (scene.fog) { scene.fog.color.setRGB(...cur.color); scene.fog.density = cur.fog; } skyU.uFog.value.setRGB(...cur.color); U.uWind.value = cur.wind; amount.value = cur.snow;
    const clear = THREE.MathUtils.clamp((cur.sun - 0.25) / 0.7, 0, 1); skyU.uClear.value = clear; skyU.uCloud.value = cur.cloud; skyU.uDisc.value = clear;
    scene.environmentIntensity = 0.98 * cur.sky * (0.3 + 0.7 * clear); if (grey.current) grey.current.intensity = 1.9 * (1 - clear);
    const l = light.current; if (!l) return; l.intensity = 5.0 * cur.sun;
    // keep the shadow map around the viewer, moving in whole texels so edges don't crawl
    const R = 62, texel = (R * 2) / Q.shadow; camera.getWorldDirection(tmp); tmp.y = 0; tmp.normalize().multiplyScalar(R * 0.62).add(camera.position); tmp.set(Math.round(tmp.x / texel) * texel, Math.round(tmp.y / 2) * 2, Math.round(tmp.z / texel) * texel);
    target.position.copy(tmp); target.updateMatrixWorld(); l.position.copy(tmp).addScaledVector(sun, 160);
  });
  return (
    <>
      <primitive object={sky} /><hemisphereLight ref={grey} args={['#dfe6ee', '#aab4c0', 0]} /><primitive object={target} />
      <directionalLight key={Q.shadow} ref={light} target={target} color="#ffead0" castShadow shadow-mapSize={[Q.shadow, Q.shadow]} shadow-bias={-0.0004} shadow-normalBias={0.05} shadow-radius={2}
        shadow-camera-left={-62} shadow-camera-right={62} shadow-camera-top={62} shadow-camera-bottom={-62} shadow-camera-near={10} shadow-camera-far={320} />
      <Snowfall key={Q.flakes} count={Q.flakes} amount={amount} />
    </>
  );
}
