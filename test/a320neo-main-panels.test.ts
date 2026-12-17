import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { a320MainPanels } from "../web/scene/a320MainPanels.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyGearBayPose, gearLegTravel } from "../web/scene/gearBay.ts";

const xAxis = new THREE.Vector3(1, 0, 0);

function pose(mesh: THREE.Mesh, travel: number) {
  const { basePos, retract, gearProfile } = mesh.geometry.userData;
  mesh.position.copy(basePos);
  mesh.rotation.set(retract ? retract.angle * gearLegTravel(gearProfile, travel) : 0, 0, 0);
  applyGearBayPose(mesh, travel, 1);
  mesh.updateMatrixWorld(true);
}

test("A320neo main door reinforcement stays inside the panel outlines and follows both sides", () => {
  const model = buildAircraft(AIRCRAFT.a320neo);
  const parts = model.parts.get("gear.main")!.group.children as THREE.Mesh[];
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const ray = new THREE.Raycaster();
  try {
    for (const side of [-1, 1]) {
      const installed = parts.filter(mesh => mesh.geometry.userData.side === side);
      const panels = installed.map(mesh => mesh.geometry).filter(part => part.userData.doorGrid);
      assert.equal(panels.length, 3);
      const details = a320MainPanels(installed.map(mesh => mesh.geometry));
      try {
        assert.equal(details.length, panels.length * 2);
        for (const panel of panels) {
          const shell = new THREE.Mesh(panel, material);
          const inward = new THREE.Vector3(0, 1, 0);
          if (panel.userData.retract) inward.applyAxisAngle(xAxis, -panel.userData.retract.angle);
          const outward = inward.clone().negate();
          const mounted = details.filter(part => part.userData.mainPanel === panel.name);
          assert.deepEqual(mounted.map(part => part.userData.noseFinish), ["paint", "steel"]);
          for (const detail of mounted) {
            for (const key of ["basePos", "side", "gearProfile", "gearDoor", "retract"]) {
              assert.equal(detail.userData[key], panel.userData[key], `${detail.name} ${key}`);
            }
            for (const key of ["bayOpening", "gearWell", "doorGrid"]) assert.equal(detail.userData[key], undefined);
            const positions = detail.getAttribute("position");
            let lowest = Infinity;
            for (let i = 0; i < positions.count; i++) {
              const point = new THREE.Vector3().fromBufferAttribute(positions, i);
              ray.set(point.clone().addScaledVector(inward, .080), outward);
              const hits = ray.intersectObject(shell);
              assert.ok(hits.length >= 2, `${detail.name} extends past the contour`);
              const innerDepth = hits[0].distance - .080;
              const outerDepth = hits.at(-1)!.distance - .080;
              assert.ok(innerDepth > -.006 && innerDepth < .026, `${detail.name} inner offset ${innerDepth}`);
              assert.ok(outerDepth > 0, `${detail.name} protrudes beyond the outside face`);
              lowest = Math.min(lowest, innerDepth);
            }
            assert.ok(lowest < .010, `${detail.name} does not meet the inner face`);

            const mesh = new THREE.Mesh(detail, material);
            for (const travel of [0, .13, .50, .79, .93, 1]) {
              pose(shell, travel);
              pose(mesh, travel);
              assert.ok(mesh.matrixWorld.equals(shell.matrixWorld), `${detail.name} at ${travel}`);
            }
            shell.position.set(0, 0, 0);
            shell.rotation.set(0, 0, 0);
            shell.updateMatrixWorld(true);
          }
        }
      } finally {
        for (const geometry of details) geometry.dispose();
      }
    }
  } finally {
    material.dispose();
    model.root.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
  }
});
