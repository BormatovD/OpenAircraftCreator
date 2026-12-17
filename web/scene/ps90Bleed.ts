import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { nacelleShell } from "./fleetEngine.ts";
import type { EnginePiece } from "./shapes.ts";

type Finish = "steel" | "iron" | "brass" | "dark";

/** PS-90A §3.3, fig. 3.27. Three compressor bleed valves per stage.
 * The angular clocking, valve profiles and pipe fittings are scene estimates. */
export function ps90Bleed(length: number, coreRadius: number): EnginePiece[] {
  const pitch = (.517 - .334) / 13;
  const skin = (x: number) => coreRadius * (.87 - .09 * (x / length - .430) / .069);
  const r = (fraction: number) => fraction * coreRadius;
  const parts: EnginePiece[] = [];
  for (const stage of [6, 7] as const) {
    const x = (.334 + pitch * stage) * length;
    const base = skin(x);
    function add(meshes: THREE.BufferGeometry[], finish: Finish, label: string, valveIndex?: number, azimuth?: number) {
      const input = meshes.some(mesh => !mesh.index)
        ? meshes.map(mesh => mesh.index ? mesh.toNonIndexed() : mesh) : meshes;
      const geometry = input.length === 1 ? input[0] : mergeGeometries(input)!;
      for (const mesh of new Set([...meshes, ...input])) if (mesh !== geometry) mesh.dispose();
      geometry.name = `PS-90A-HPC-bleed-${stage}-${label}`;
      geometry.userData = { apuFinish: finish, ps90Stage: "hpc", bleedStage: stage, valveIndex, azimuth };
      parts.push({ geometry, label: geometry.name, tone: "detailSteel", spin: null, offset: new THREE.Vector3(-.15, 0, 0) });
    }
    const halfWidth = Math.min(r(.038), .29 * pitch * length);
    const a = x - halfWidth, b = x + halfWidth;
    const ring = nacelleShell([[a, skin(a) - r(.006)], [a, skin(a) + r(.017)],
      [b, skin(b) + r(.017)], [b, skin(b) - r(.006)], [a, skin(a) - r(.006)]], 1, 1);
    add([ring], "iron", "support-band");

    for (let index = 0; index < 3; index++) {
      const azimuth = Math.PI / 2 + (stage === 6 ? -.16 : .16) + index * 2 * Math.PI / 3;
      const place = (g: THREE.BufferGeometry) => g.translate(x, base, 0).rotateX(azimuth);
      const cylinder = (top: number, bottom: number, height: number, at: number, segments = 20, open = false) =>
        new THREE.CylinderGeometry(r(top), r(bottom), r(height), segments, 1, open).translate(0, r(at), 0);
      const valve = (g: THREE.BufferGeometry[], finish: Finish, part: string) =>
        add(g.map(place), finish, `valve-${index + 1}-${part}`, index + 1, azimuth);

      // Flange and gasket rest against the local cylindrical support band.
      const flange = new RoundedBoxGeometry(r(.128), r(.024), r(.155), 2, r(.01))
        .translate(0, r(.011), 0);
      const bonnet = new RoundedBoxGeometry(r(.100), r(.068), r(.112), 2, r(.019))
        .translate(0, r(.058), 0);
      valve([flange, bonnet, cylinder(.046, .051, .022, .100), cylinder(.035, .044, .014, .118)],
        "iron", "body");
      const fasteners = [-1, 1].flatMap(side => [-1, 1].map(end =>
        cylinder(.012, .012, .015, .034, 6).translate(side * r(.046), 0, end * r(.057))));
      valve([...fasteners, cylinder(.023, .030, .018, .133)], "steel", "fasteners");

      // Radial discharge has a visible open rim and dark internal seat.
      valve([cylinder(.032, .036, .020, 0, 24, true).rotateZ(Math.PI / 2)
        .translate(-r(.053), r(.078), 0)], "steel", "discharge");
      valve([cylinder(.024, .024, .012, 0, 24).rotateZ(Math.PI / 2)
        .translate(-r(.051), r(.078), 0)], "dark", "discharge-seat");
      valve([cylinder(.013, .018, .026, .111, 6).translate(r(.025), 0, r(.035))],
        "brass", "control-union");
    }
  }
  return parts;
}
