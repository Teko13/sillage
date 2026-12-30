import * as THREE from "three";

const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
const centroid = (s: string) => s.replace(/(^|\n)(\s*)varying /g, "$1$2centroid varying ");

/**
 * Avec l'antialiasing matériel, les normales sont extrapolées hors du triangle
 * au bord des silhouettes et noircissent quelques pixels. L'échantillonnage
 * « centroid » supprime ce liseré sur le fond clair de la page.
 */
export function cleanEdges<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    for (const n of ["normal_pars_vertex", "uv_pars_vertex", "shadowmap_pars_vertex"])
      s.vertexShader = s.vertexShader.replace(`#include <${n}>`, centroid(chunk[n]));
    for (const n of ["normal_pars_fragment", "uv_pars_fragment", "shadowmap_pars_fragment", "lights_physical_pars_fragment"])
      s.fragmentShader = s.fragmentShader.replace(`#include <${n}>`, centroid(chunk[n]));
    s.vertexShader = s.vertexShader.replace("varying vec3 vViewPosition;", "centroid varying vec3 vViewPosition;");
    s.fragmentShader = s.fragmentShader.replace("varying vec3 vViewPosition;", "centroid varying vec3 vViewPosition;")
      .replace("#include <opaque_fragment>", "outgoingLight = clamp(outgoingLight, vec3(0.), vec3(40.));\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "clean-edges";
  return m;
}
