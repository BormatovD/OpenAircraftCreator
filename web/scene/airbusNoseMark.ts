import * as THREE from "three";
import { airbusSwirl } from "./airbusDemonstratorLiveries.ts";

// A small mark under the windscreen has only ~16 vertical texels on the
// fuselage atlas. Project its own coverage mask in metres, on the actual skin.
// The station is independent of cabin plugs. Both sides read left to right.
let coverage: THREE.CanvasTexture | undefined;
function noseCoverage() {
  if (coverage) return coverage;
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 256;
  const g = canvas.getContext("2d")!;
  g.setTransform(207, 0, 0, 207, 23, 24);
  airbusSwirl(g, "white");
  g.font = "900 235px 'Arial Black', Arial, sans-serif";
  const run = g.measureText("AIRBUS");
  const width = run.actualBoundingBoxLeft + run.actualBoundingBoxRight;
  const height = run.actualBoundingBoxAscent + run.actualBoundingBoxDescent;
  g.setTransform(1240 / width, 0, 0, 186 / height, 259, 35);
  g.fillStyle = "white";
  g.fillText("AIRBUS", run.actualBoundingBoxLeft, run.actualBoundingBoxAscent);
  coverage = new THREE.CanvasTexture(canvas);
  coverage.anisotropy = 8;
  return coverage;
}

export function paintNoseMark(m: THREE.MeshStandardMaterial, enabled: boolean) {
  if (!!m.userData.noseMark === enabled) return;
  m.userData.noseMark = enabled;
  m.needsUpdate = true;
  if (!enabled) {
    m.onBeforeCompile = THREE.Material.prototype.onBeforeCompile;
    return;
  }
  m.onBeforeCompile = shader => {
    shader.uniforms.noseMark = { value: noseCoverage() };
    shader.vertexShader = "varying vec3 skinPoint;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n skinPoint = position;");
    shader.fragmentShader = "uniform sampler2D noseMark; varying vec3 skinPoint;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec2 markUV = (skinPoint.xy - vec2(1.72, .049)) / vec2(1.40, .224);
        if (skinPoint.z < 0.) markUV.x = 1. - markUV.x;
        float ink = texture2D(noseMark, markUV).a;
        if (any(greaterThan(abs(markUV - .5), vec2(.5)))) ink = 0.;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.0052,.0273,.181), ink);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .58, ink);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
        metalnessFactor *= 1. - ink;`);
  };
}
