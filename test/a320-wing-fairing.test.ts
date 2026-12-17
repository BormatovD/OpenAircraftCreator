import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";

// Rays through the stowed inboard slats must meet the moving skins first on
// both sides. A fixed fairing above these hits reads as a lip on the nose.
test("A320neo: the root fairing clears the slats and feathers into the fixed wing", () => {
  const def = AIRCRAFT.a320neo;
  const model = buildAircraft(def);
  const fairings = (model.parts.get("fuselage")!.group.children as THREE.Mesh[])
    .filter(mesh => mesh.geometry.name === "wing-root-fairing");
  const moving = model.parts.get("wing.highLift")!.group.children as THREE.Mesh[];
  const wing = model.parts.get("wing.box")!.group.children as THREE.Mesh[];
  const ray = new THREE.Raycaster();
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  try {
    for (const mesh of wing) mesh.material = material;
    for (const side of [-1, 1]) {
      const fairing = fairings.find(mesh => mesh.userData.side === side)!;
      const slat = moving.find(mesh => mesh.userData.side === side && mesh.userData.hinge?.kind === "slat")!;
      fairing.material = material;
      slat.material = material;
      slat.geometry.computeBoundingBox();
      const { min } = slat.geometry.boundingBox!;
      let hits = 0;
      const sideZ = def.fuselage.widthM / 2;
      for (let span = sideZ + .025; span < sideZ + .55; span += .025) {
        for (let x = min.x; x < min.x + 1; x += .025) {
          ray.set(new THREE.Vector3(x, 2, side * span), new THREE.Vector3(0, -1, 0));
          const leadingEdge = ray.intersectObject(slat)[0];
          if (!leadingEdge) continue;
          hits++;
          const rootPanel = ray.intersectObject(fairing)[0];
          assert.ok(!rootPanel || rootPanel.point.y <= leadingEdge.point.y + .002,
            `fairing above moving slat at x=${x.toFixed(3)}, z=${(side * span).toFixed(3)}`);
        }
      }
      assert.ok(hits > 100);

      // Measure just inside the fairing perimeter along the fixed wing. A
      // perimeter triangle above the wing would show a step in the surface.
      fairing.geometry.computeBoundingBox();
      const { min: start, max: end } = fairing.geometry.boundingBox!;
      const outerSpan = Math.max(Math.abs(start.z), Math.abs(end.z));
      let coveredEdges = 0;
      for (let x = start.x + .7; x < end.x - .2; x += .05) {
        for (let span = outerSpan + .025; span > sideZ; span -= .0125) {
          ray.set(new THREE.Vector3(x, 2, side * span), new THREE.Vector3(0, -1, 0));
          const edge = ray.intersectObject(fairing)[0];
          if (!edge) continue;
          const skin = ray.intersectObjects(wing)[0];
          assert.ok(skin && edge.point.y < skin.point.y - .002,
            `fairing edge above wing skin at x=${x.toFixed(3)}, z=${(side * span).toFixed(3)}`);
          coveredEdges++;
          break;
        }
      }
      assert.ok(coveredEdges > 60);
    }
  } finally {
    material.dispose();
    model.root.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
  }
});
