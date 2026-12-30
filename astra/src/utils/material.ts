import type { Material, MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three';
import { FOG_PARS, fogUniforms } from '../shaders/common';

/**
 * Adds the world's height fog to a standard material, along with any extra shader edits.
 * Needs `vWorld`, the world position, which it declares and fills for plain and instanced meshes.
 */
export function withFog<T extends MeshStandardMaterial>(m: T, key: string, edit?: (sh: WebGLProgramParametersWithUniforms) => void): T {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fogUniforms());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
      #endif
      vWorld=(modelMatrix*wp).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${FOG_PARS}`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=applyFog(gl_FragColor.rgb,vWorld);');
    edit?.(sh);
  };
  m.customProgramCacheKey = () => key; return m;
}
/** Applies the same fog to a character or weapon material that already edits its own shader. */
export function fogOver(m: Material) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r); Object.assign(sh.uniforms, fogUniforms());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;').replace('#include <project_vertex>', '#include <project_vertex>\n vWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${FOG_PARS}`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=applyFog(gl_FragColor.rgb,vWorld);');
  };
  m.customProgramCacheKey = () => `${key}-fog`;
}
