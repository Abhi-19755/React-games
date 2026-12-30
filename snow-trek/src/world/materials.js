// Snow, rock and air. Everything here is generated: no image files.
import * as THREE from 'three';
import { SUN, RES } from '../shared/map.js';
import { hash12 } from '../vendor/cpuNoise.js';

const v3 = (a) => `vec3(${a.map((n) => n.toFixed(5)).join(',')})`;

// ---- shared uniforms
export const U = {
  uTime: { value: 0 }, uWind: { value: 0.35 }, uSunPower: { value: 1 },
  uHeight: { value: null }, uNormalMap2: { value: null }, uLight: { value: null }, uMask: { value: null }, uNoise: { value: null },
  uDetail: { value: null }, uDetailRaw: { value: null }, uSize: { value: 14000 },
};

// ---- air: haze that thins with altitude and glows towards the sun
export const HAZE = /* glsl */`
vec3 hazeColor(vec3 dir, vec3 base) {
  float s = max(dot(dir, ${v3(SUN)}), 0.0);
  float warm = pow(s, 5.0) * 0.55 + pow(s, 40.0) * 0.5;
  return base * (1.0 + vec3(1.0, 0.62, 0.30) * warm);
}`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogWorld;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogWorld = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogWorld; ${HAZE}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
 vec3 fogRay = vFogWorld - cameraPosition; float fogDist = length(fogRay);
 float fogH = max(0.0, 0.5 * (vFogWorld.y + cameraPosition.y));
 float fogF = 1.0 - exp(-fogDist * fogDensity * (0.35 + 0.65 * exp(-fogH / 190.0)));
 gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor(fogRay / max(fogDist, 0.001), fogColor), fogF);
#endif`;

// ---- tileable detail noise: r = soft, g = fine, b = ridged, a = white grain
export function makeNoise(size = 256) {
  const d = new Uint8Array(size * size * 4);
  const tile = (x, y, f, s) => { // value noise that repeats every f cells
    const X = (x / size) * f, Y = (y / size) * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => hash12((p % f) + s, (q % f) + s * 1.7);
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let soft = 0, fine = 0, rid = 0, A = 0.5;
    for (let o = 0; o < 5; o++) { soft += A * tile(x, y, 4 << o, 11 + o * 17); fine += A * tile(x, y, Math.min(128, 16 << o), 71 + o * 13); rid += A * (1 - Math.abs(tile(x, y, 5 << o, 131 + o * 19) * 2 - 1)); A *= 0.5; }
    const q = (y * size + x) * 4; d[q] = soft * 262; d[q + 1] = fine * 262; d[q + 2] = rid * 262; d[q + 3] = hash12(x + 5, y + 9) * 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// ---- baked light applied to any material that knows its world position
const lightsBegin = C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSun;');
if (lightsBegin === C.lights_fragment_begin) throw new Error('three.js light chunk changed: sun shadows would be lost');

const SURFACE = /* glsl */`
uniform sampler2D uNoise; uniform sampler2D uMask; uniform sampler2D uLight; uniform float uTime; uniform float uWind; uniform highp float uSize;
varying highp vec3 vW;
float gSun = 1.0; float gAO = 1.0; float gRough = 0.8; float gGlint = 0.0; vec3 gN = vec3(0.0, 1.0, 0.0); vec3 gCol = vec3(1.0);
vec4 tri(vec3 p, vec3 w) { return texture2D(uNoise, p.zy) * w.x + texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy) * w.z; }
float gFine = 1.0;
float rockH(vec3 p, vec3 w) { vec4 a = tri(p * 0.021, w), b = mix(vec4(0.5, 0.5, 0.62, 0.5), tri(p * 0.11, w), gFine); return a.b * 1.5 + b.b * 0.35 + b.g * 0.10; }
// p = world position, n = world normal, d = distance to camera
void surface(vec3 p, vec3 n, float d, float snowBias, float path, float ice) {
  float near = 1.0 - smoothstep(25.0, 130.0, d), mid = 1.0 - smoothstep(250.0, 900.0, d); gFine = 1.0 - smoothstep(120.0, 420.0, d);
  vec4 macro = texture2D(uNoise, p.xz * 0.0031), det = mix(vec4(0.5), texture2D(uNoise, p.xz * 0.043), 0.15 + 0.85 * mid);
  // rock: triplanar strata, lit by its own relief
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  vec3 rp = p + (macro.rgb - 0.5) * 34.0; float rh = rockH(rp, w); // bent, so the pattern never lines up
  // snow sticks to anything not too steep (slope rule from Terrain3D's auto shader, with the rock relief breaking the edge)
  float snow = smoothstep(-0.10, 0.10, (n.y - 0.715) + (macro.r - 0.5) * 0.22 + (det.r - 0.5) * 0.16 - (rh - 1.0) * 0.20 + snowBias);
  vec3 gx = vec3(0.0); float e = 0.35 + d * 0.004;
  if (snow < 0.99) { gx = vec3(rockH(rp + vec3(e, 0, 0), w), rockH(rp + vec3(0, e, 0), w), rockH(rp + vec3(0, 0, e), w)) - rh; gx -= n * dot(gx, n); }
  vec3 rn = normalize(n - gx * (0.9 / e) * mix(0.45, 1.0, mid));
  float strata = texture2D(uNoise, vec2(p.y * 0.035 + macro.r * 0.6, macro.g * 0.7)).g;
  vec3 rock = mix(vec3(0.105, 0.108, 0.125), vec3(0.30, 0.275, 0.255), clamp(strata * 0.9 + (rh - 0.9) * 0.5, 0.0, 1.0));
  rock *= 0.55 + 0.6 * smoothstep(0.55, 1.35, rh);
  float dust = smoothstep(0.15, 0.6, rn.y) * smoothstep(0.9, 1.25, rh + (det.g - 0.5) * 0.6); // powder caught on ledges
  rock = mix(rock, vec3(0.78, 0.82, 0.88), dust * 0.75 * mid);
  // snow: wind ripples lying across the wind, grain close up
  vec2 wv = vec2(p.x * 0.86 + p.z * 0.5, -p.x * 0.5 + p.z * 0.86);
  vec2 ruv = wv * vec2(0.085, 0.26) + det.rg * 0.10; float ex = 0.012;
  float r0 = texture2D(uNoise, ruv).r; vec2 rg = vec2(texture2D(uNoise, ruv + vec2(ex, 0)).r, texture2D(uNoise, ruv + vec2(0, ex)).r) - r0;
  vec2 grain = texture2D(uNoise, p.xz * 1.7).rg - 0.5;
  float calm = 1.0 - 0.75 * path;
  vec2 tilt = rg * 3.4 * near * calm + grain * 0.20 * near + (det.rg - 0.5) * 0.22 * mid;
  tilt = vec2(tilt.x * 0.86 - tilt.y * 0.5, tilt.x * 0.5 + tilt.y * 0.86);
  if (path > 0.01) { vec2 bg = texture2D(uNoise, p.xz * 0.55).gb - vec2(0.5, 0.62); tilt += bg * 1.5 * path * near; }
  vec3 sn = normalize(n + vec3(tilt.x, 0.0, tilt.y));
  vec3 sc = mix(vec3(0.86, 0.905, 0.965), vec3(0.965, 0.97, 0.975), macro.g) * (0.955 + 0.09 * det.r);
  sc = mix(sc, vec3(0.60, 0.655, 0.74) * (0.86 + 0.28 * texture2D(uNoise, p.xz * 0.35).g), path * 0.95);
  // blown snow snaking over the ground
  float blow = smoothstep(0.54, 0.78, texture2D(uNoise, wv * vec2(0.012, 0.075) - vec2(uTime * 0.045 * (0.6 + uWind), 0.0)).r) * uWind * mid;
  sc += blow * 0.10;
  gCol = mix(rock, sc, snow); gN = normalize(mix(rn, sn, snow)); gRough = mix(0.93, 0.80, snow);
  // glitter: single grains that catch the sun
  float g = texture2D(uNoise, p.xz * 2.9).a; vec3 vd = normalize(cameraPosition - p);
  float tw = fract(g * 37.0 + dot(vd, vec3(17.0, 23.0, 13.0)));
  gGlint = step(0.965, g) * smoothstep(0.90, 1.0, tw) * snow * (1.0 - smoothstep(4.0, 26.0, d));
  if (ice > 0.01) {
    float cr = texture2D(uNoise, p.xz * 0.021).b, c2 = texture2D(uNoise, p.xz * 0.083 + 0.3).b;
    float crack = smoothstep(0.80, 0.90, cr) * 0.8 + smoothstep(0.83, 0.93, c2) * 0.45;
    float bare = smoothstep(0.34, 0.47, texture2D(uNoise, wv * vec2(0.010, 0.026)).r) * smoothstep(0.75, 1.0, ice);
    vec3 ic = mix(vec3(0.055, 0.16, 0.225), vec3(0.20, 0.40, 0.48), det.r); ic = mix(ic, vec3(0.72, 0.84, 0.90), clamp(crack, 0.0, 1.0));
    gCol = mix(gCol, ic, bare); gRough = mix(gRough, 0.16 + 0.3 * crack, bare); gN = normalize(mix(gN, vec3(grain.x * 0.03, 1.0, grain.y * 0.03), bare)); gGlint *= 1.0 - bare;
  }
}`;

const FRAG_COLOR = 'diffuseColor.rgb = gCol;';
const LIGHT_TAIL = `
#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO;
totalEmissiveRadiance += vec3(1.0, 0.93, 0.80) * gGlint * gSun * 2.6;`;

function hook(mat, vertexPars, vertexMain, surfaceCall, name, extra = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, extra);
    s.vertexShader = vertexPars + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexMain}`);
    s.fragmentShader = SURFACE + "\n" + s.fragmentShader
      .replace('#include <map_fragment>', surfaceCall + FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * gN);')
      .replace('#include <lights_fragment_begin>', lightsBegin)
      .replace('#include <lights_fragment_end>', LIGHT_TAIL);
  };
  mat.customProgramCacheKey = () => name;
  return mat;
}

const BAKED = `vec4 lm = texture2D(uLight, vW.xz / uSize + 0.5); float camD = distance(vW, cameraPosition);`;

/** The walkable ground: patches from the quadtree, height read in the vertex shader. */
export function terrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  return hook(m, /* glsl */`
attribute vec4 aPatch; // x, z, size, morph start
uniform highp sampler2D uHeight; uniform highp sampler2D uDetailRaw; uniform highp float uSize; varying highp vec3 vW;
vec3 w3(float t) { return vec3(0.5 * (1.0 - t) * (1.0 - t), 0.75 - (t - 0.5) * (t - 0.5), 0.5 * t * t); }
float hAt(vec2 p) {
  vec2 g = (p / uSize + 0.5) * ${(RES - 1).toFixed(1)} + 0.5, i = floor(g), f = g - i; vec3 a = w3(f.x), b = w3(f.y); vec2 s = vec2(0.0); ivec2 c = ivec2(i) - 1;
  for (int v = 0; v < 3; v++) for (int u = 0; u < 3; u++) s += texelFetch(uHeight, clamp(c + ivec2(u, v), ivec2(0), ivec2(${RES - 1})), 0).rg * a[u] * b[v];
  if (s.y < 0.004) return s.x;
  vec2 d = p / 3.0 + 0.5, k = floor(d), e = d - k; a = w3(e.x); b = w3(e.y); float r = 0.0; c = ivec2(k) - 1;
  for (int v = 0; v < 3; v++) for (int u = 0; u < 3; u++) r += texelFetch(uDetailRaw, (c + ivec2(u, v)) & 255, 0).r * a[u] * b[v];
  return s.x + r * 2.6 * s.y; }
`, /* glsl */`
  vec2 cell = floor(position.xz * 32.0 + 0.5); vec2 gp = aPatch.xy + position.xz * aPatch.z;
  float far0 = distance(vec3(gp.x, hAt(gp), gp.y), cameraPosition);
  float k = clamp((far0 - aPatch.w * 0.72) / (aPatch.w * 0.22), 0.0, 1.0);
  gp -= fract(cell * 0.5) * 2.0 * (aPatch.z / 32.0) * k; // slide odd vertices onto the coarser grid, so patches never crack
  transformed = vec3(gp.x, hAt(gp), gp.y); vW = transformed;`,
  BAKED + `
  vec2 nxz = texture2D(uNormalMap2, ((vW.xz / uSize + 0.5) * ${(RES - 1).toFixed(1)} + 0.5) / ${RES.toFixed(1)}).rg; float ny = sqrt(max(0.05, 1.0 - dot(nxz, nxz)));
  vec4 mk = texture2D(uMask, vW.xz / uSize + 0.5); vec2 dg = texture2D(uDetail, (vW.xz / 3.0 + 0.5) / 256.0).gb * 2.6 * (1.0 - mk.g);
  vec3 wn = normalize(vec3(nxz.x / ny - dg.x, 1.0, nxz.y / ny - dg.y));
  surface(vW, wn, camD, 0.0, 0.0, mk.g);
  // forests beyond the drawn trees: a dark, speckled cover
  float wood = mk.b * smoothstep(420.0, 760.0, camD) * smoothstep(0.62, 0.80, wn.y) * (0.55 + 0.45 * smoothstep(0.35, 0.6, texture2D(uNoise, vW.xz * 0.017).g));
  gCol = mix(gCol, vec3(0.115, 0.155, 0.165) + 0.10 * texture2D(uNoise, vW.xz * 0.05).a, wood * 0.72);
  gSun = lm.r; gAO = mix(0.35, 1.0, lm.g);`, 'terrain');
}
// the terrain shader needs one more sampler than the others
export function finishTerrain(mat) {
  const f = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { f(s, r); s.fragmentShader = 'uniform sampler2D uNormalMap2; uniform sampler2D uDetail;\n' + s.fragmentShader; };
  return mat;
}
/** Mountains outside the map. */
export function farMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  return hook(m, 'varying vec3 vW; varying vec3 vWN;\n', 'vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normal;',
    'float camD = distance(vW, cameraPosition); surface(vW * 0.2, normalize(vWN), min(camD, 700.0), -0.02, 0.0, 0.0); gSun = 1.0; gAO = 0.9;', 'far');
}
export const farFix = (mat) => { const f = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { f(s, r); s.fragmentShader = 'varying vec3 vWN;\n' + s.fragmentShader; }; return mat; };
/** Boulders: rock with a cap of snow. */
export function rockMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const f = hook(m, 'varying vec3 vW; varying vec3 vWN;\n',
    'mat4 wIM = modelMatrix * instanceMatrix; vW = (wIM * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(wIM) * normal);',
    BAKED + 'surface(vW, normalize(vWN), camD, 0.06, 0.0, 0.0); gSun = lm.r; gAO = lm.g;', 'rock');
  return farFix(f);
}
/** Adds baked terrain shadow to an ordinary material (trees, tents, hut). */
export function shadeByWorld(mat, { sway = 0, key = 'prop', snowTop = 0 } = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vW; varying float vUp; uniform float uTime; uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        mat4 wIM = modelMatrix * instanceMatrix;
      #else
        mat4 wIM = modelMatrix;
      #endif
      vec3 root = wIM[3].xyz; ${sway ? `float bend = ${sway.toFixed(3)} * uWind * transformed.y * transformed.y * 0.02;
      transformed.x += bend * (0.7 + sin(uTime * 1.6 + root.x * 0.21 + root.z * 0.17)); transformed.z += bend * 0.5 * sin(uTime * 2.3 + root.x * 0.13 + transformed.y);` : ''}
      vW = root; vUp = normalize(mat3(wIM) * normal).y;`);
    s.fragmentShader = 'varying vec3 vW; varying float vUp; uniform highp float uSize; uniform sampler2D uLight; float gSun = 1.0;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 lm = texture2D(uLight, vW.xz / uSize + 0.5); gSun = lm.r;
        ${snowTop ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.93, 0.97), smoothstep(${(0.75 - snowTop * 0.4).toFixed(2)}, 0.95, vUp));` : ''}`)
      .replace('#include <lights_fragment_begin>', lightsBegin);
  };
  mat.customProgramCacheKey = () => `${key}${sway}${snowTop}`;
  return mat;
}
