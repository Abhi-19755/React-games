import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { Effect, ShaderPass, ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo } from 'react';
import { HalfFloatType, NoToneMapping, ShaderMaterial, Uniform } from 'three';
import type { Graphics } from '../stores/settings';
import type { Palette } from './world/types';

/** Saturation, contrast, a split tone and the damage tint, in one step that never pushes a deep colour below zero. */
class Grade extends Effect {
  constructor(saturation: number, contrast: number) {
    super('EaGrade', `uniform float saturation,contrast,hurt;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = clamp(inputColor.rgb, 0., 1.); float l = dot(c, vec3(.2126, .7152, .0722)); c = clamp(mix(vec3(l), c, saturation), 0., 1.);
  vec3 v = pow(c, vec3(1. / 2.2)), lo = .5 * pow(2. * v, vec3(contrast)), hi = 1. - .5 * pow(max(2. * (1. - v), 0.), vec3(contrast)); v = mix(lo, hi, step(.5, v));
  v = mix(v, v * vec3(.93, .98, 1.1), (1. - smoothstep(0., .4, l)) * .5); v = mix(v, v * vec3(1.05, 1.01, .94), smoothstep(.45, 1., l) * .6);
  float edge = smoothstep(.35, .95, length(uv - .5) * 1.5); v = mix(v, vec3(.55, .03, .02), edge * hurt * .6);
  outputColor = vec4(pow(v, vec3(2.2)), inputColor.a);
}`, { uniforms: new Map([['saturation', new Uniform(saturation)], ['contrast', new Uniform(contrast)], ['hurt', new Uniform(0)]]) });
  }
}
/** Written by the stage each frame: how red the edges of the picture are. */
export const hurt = { value: 0 };
/** Ambient occlusion, bloom, tone mapping, colour and edge smoothing, in that order. */
export function PostEffects({ palette, g }: { palette: Palette; g: Graphics }) {
  const gl = useThree((s) => s.gl); useEffect(() => { const was = gl.toneMapping; gl.toneMapping = NoToneMapping; return () => { gl.toneMapping = was; }; }, [gl]);
  // One invalid pixel would be smeared over the whole screen by bloom, so every channel is cleaned first.
  const clean = useMemo(() => new ShaderPass(new ShaderMaterial({ uniforms: { inputBuffer: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D inputBuffer; void main(){ vec4 c=texture2D(inputBuffer,vUv); gl_FragColor=vec4(c.r>=0.?min(c.r,40.):0.,c.g>=0.?min(c.g,40.):0.,c.b>=0.?min(c.b,40.):0.,1.); }' }), 'inputBuffer'), []);
  const grade = useMemo(() => new Grade(palette.saturation, palette.contrast), [palette]); useEffect(() => () => clean.dispose(), [clean]); useEffect(() => () => grade.dispose(), [grade]);
  useFrame(() => { gl.toneMappingExposure = palette.exposure; grade.uniforms.get('hurt')!.value = hurt.value; });
  return (
    <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
      {g.ao ? <N8AO aoRadius={1.5} intensity={2.3} distanceFalloff={0.6} quality="performance" halfRes /> : <></>}
      <primitive object={clean} />
      {g.bloom ? <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.3} intensity={0.62} radius={0.68} /> : <></>}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <primitive object={grade} /><Vignette darkness={0.4} offset={0.3} />
      {g.aa ? <SMAA /> : <></>}
    </EffectComposer>
  );
}
