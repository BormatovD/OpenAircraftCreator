import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { applyDefinition, bypassRatio, nacelleRaise } from "../src/levers.ts";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { buildAircraft, installationLimits } from "../web/scene/aircraft.ts";

test("the LEAP-1A pylon joins the nacelle and wing without entering a translating sleeve", () => {
  const stock = AIRCRAFT.a320neo;
  const adjusted = [4, 15].map(bpr => {
    const resized = applyDefinition(stock, [bypassRatio(bpr)]);
    const raise = Math.max(0, Math.min(.25, installationLimits(resized).raise));
    return applyDefinition(resized, [nacelleRaise(raise)]);
  });
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const heights = (objects: THREE.Mesh[], x: number, z: number) => {
    ray.ray.origin.set(x, 10, z);
    return ray.intersectObjects(objects).map(hit => hit.point.y);
  };
  for (const def of [stock, ...adjusted]) {
    const model = buildAircraft(def);
    const nacelles = model.parts.get("nacelles")!.group.children as THREE.Mesh[];
    const wings = model.parts.get("wing.box")!.group.children as THREE.Mesh[];
    for (const side of [-1, 1]) {
      const parts = nacelles.filter(mesh => mesh.userData.side === side);
      const role = (mesh: THREE.Mesh) => mesh.geometry.userData.installationRole;
      const fairing = parts.find(mesh => role(mesh) === "fairing")!.geometry;
      assert.equal(fairing.userData.fairingProfile, "leap1a");
      const fairingMesh = new THREE.Mesh(fairing, material);
      const sleeves = parts.filter(mesh => mesh.geometry.userData.reverserMotion?.role === "sleeve");
      const axis: THREE.Vector3 = sleeves[0].geometry.userData.reverserOrigin;
      const fixedSkin = parts.filter(mesh => role(mesh) === "cowlDoor" ||
        mesh.geometry.userData.reverserMotion?.role === "frame").map(mesh => new THREE.Mesh(mesh.geometry, material));
      const wingSkin = wings.filter(mesh => mesh.userData.side === side).map(mesh => new THREE.Mesh(mesh.geometry, material));
      const vertices = fairing.getAttribute("position");
      fairing.computeBoundingBox();
      const bounds = fairing.boundingBox!;
      for (const sleeve of sleeves) {
        const skin = sleeve.geometry.getAttribute("position");
        for (let i = 0; i < skin.count; i++) {
          const z = skin.getZ(i);
          if (skin.getY(i) >= axis.y) assert.ok(z < bounds.min.z || z > bounds.max.z,
            "the pylon blocks an axially translating reverser half");
        }
      }
      let wingContact = 0;
      for (let i = 0; i < vertices.count; i += 4) {
        const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
        assert.ok(Number.isFinite(x + y + z));
        const [upper, lower] = heights(wingSkin, x, z);
        if (upper === undefined || lower === undefined) continue;
        assert.ok(y <= upper + .004, `pylon protrudes through the wing at BPR ${def.engine.bypassRatio}`);
        if (y > lower + .005 && y < upper - .005) wingContact++;
      }
      assert.ok(wingContact > 70, `pylon and wing overlap too little at BPR ${def.engine.bypassRatio}`);
      if (def === stock) for (const station of [1.32, 1.80, 2.26, 2.64, 3.18]) {
        // Sample away from the crown split and the axial cowl joins.
        const z = axis.z + side * .025;
        const [, floor] = heights([fairingMesh], axis.x + station, z);
        const [crown] = heights(fixedSkin, axis.x + station, z);
        assert.ok(floor < crown && crown - floor < .026, `pylon foot misses the nacelle at ${station} m`);
      }
    }
    model.root.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
  }
  material.dispose();
});
