import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Effect, ShaderPass, ToneMappingMode } from 'postprocessing';
import { HalfFloatType, NoToneMapping, ShaderMaterial, Uniform } from 'three';
import type { Palette } from '../realms/types';
import { QUALITY, type Quality } from '../store/settingsStore';

/**
 * Saturation and contrast in one step. The stock effects can push a deep colour below zero, which then turns black;
 * this one clamps between steps and uses an S-curve, so dark cloth keeps its colour.
 */
class Grade extends Effect {
  constructor(saturation: number, contrast: number) {
    super('AstraGrade', `uniform float saturation; uniform float contrast;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = clamp(inputColor.rgb, 0., 1.);
  c = clamp(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, saturation), 0., 1.);
  vec3 v = pow(c, vec3(1. / 2.2));
  vec3 lo = .5 * pow(2. * v, vec3(contrast)), hi = 1. - .5 * pow(max(2. * (1. - v), 0.), vec3(contrast));
  outputColor = vec4(pow(mix(lo, hi, step(.5, v)), vec3(2.2)), inputColor.a);
}`, { uniforms: new Map([['saturation', new Uniform(saturation)], ['contrast', new Uniform(contrast)]]) });
  }
}

/** Ambient occlusion, bloom, tone mapping, colour grading and edge smoothing, in that order. */
export function PostEffects({ palette, quality }: { palette: Palette; quality: Quality }) {
  const q = QUALITY[quality], gl = useThree((s) => s.gl);
  // Tone mapping happens once, at the end of the chain, so bloom sees the true brightness.
  useEffect(() => { const was = gl.toneMapping; gl.toneMapping = NoToneMapping; return () => { gl.toneMapping = was; }; }, [gl]);
  // One invalid pixel would be smeared over the whole screen by bloom, so each channel is cleaned first (a NaN fails every comparison).
  const clean = useMemo(() => new ShaderPass(new ShaderMaterial({ uniforms: { inputBuffer: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D inputBuffer; void main(){ vec4 c=texture2D(inputBuffer,vUv); gl_FragColor=vec4(c.r>=0.?min(c.r,48.):0.,c.g>=0.?min(c.g,48.):0.,c.b>=0.?min(c.b,48.):0.,1.); }' }), 'inputBuffer'), []);
  const grade = useMemo(() => new Grade(palette.saturation, palette.contrast), [palette]);
  useEffect(() => () => clean.dispose(), [clean]); useEffect(() => () => grade.dispose(), [grade]);
  useFrame(() => { gl.toneMappingExposure = palette.exposure; });
  return (
    <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
      {q.ao ? <N8AO aoRadius={1.6} intensity={2.2} distanceFalloff={0.6} quality="performance" halfRes /> : <></>}
      <primitive object={clean} />
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.35} intensity={0.75} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <primitive object={grade} /><Vignette darkness={0.42} offset={0.28} />
      {quality === 'low' ? <></> : <SMAA />}
    </EffectComposer>
  );
}
