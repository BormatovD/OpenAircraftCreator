import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { a320NoseBay } from "../web/scene/a320NoseBay.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyGearBayPose, gearLegTravel } from "../web/scene/gearBay.ts";

const zAxis = new THREE.Vector3(0, 0, 1);
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

function fixture() {
  const model = buildAircraft(AIRCRAFT.a320neo);
  const nose = model.parts.get("gear.nose")!.group.children as THREE.Mesh[];
  const panels = nose.map(mesh => mesh.geometry).filter(part => part.userData.doorGrid);
  const well = nose.find(mesh => mesh.geometry.name === "nose-wheel-well")!.geometry;
  const pivot = nose.find(mesh => mesh.geometry.name === "nose-strut")!.geometry.userData.basePos;
  const tyres = nose.filter(mesh => mesh.geometry.name === "tyre");
  const details = a320NoseBay([...panels, well], pivot);
  return { model, panels, well, tyres, details };
}

function pose(mesh: THREE.Mesh, up: number) {
  const { basePos, retract, gearProfile } = mesh.geometry.userData;
  mesh.position.copy(basePos);
  mesh.rotation.set(0, 0, 0);
  if (retract) mesh.rotation[retract.axis as "x" | "z"] = retract.angle * gearLegTravel(gearProfile, up);
  applyGearBayPose(mesh, up, 1);
  mesh.updateMatrixWorld(true);
}

test("A320neo nose bay fittings seat against the curved inner faces and follow their panels", () => {
  const { model, panels, well, details } = fixture();
  const ray = new THREE.Raycaster();
  for (const panel of panels) {
    const mounted = details.filter(g => g.name.startsWith(`${panel.name}-inner-`) &&
      g.userData.side === panel.userData.side);
    assert.ok(mounted.length >= 2, panel.name);
    const shell = new THREE.Mesh(panel, material);
    shell.updateMatrixWorld(true);
    const inward = new THREE.Vector3(0, 1, 0);
    if (panel.userData.retract) inward.applyAxisAngle(zAxis, -panel.userData.retract.angle);
    for (const g of mounted) {
      for (const key of ["basePos", "side", "gearProfile", "gearDoor", "retract"]) {
        assert.equal(g.userData[key], panel.userData[key], `${g.name} ${key}`);
      }
      assert.equal(g.userData.bayOpening, undefined);
      assert.equal(g.userData.doorGrid, undefined);
      const positions = g.getAttribute("position");
      let lowest = Infinity;
      for (let i = 0; i < positions.count; i++) {
        const p = new THREE.Vector3().fromBufferAttribute(positions, i);
        ray.set(p.clone().addScaledVector(inward, .080), inward.clone().negate());
        const hits = ray.intersectObject(shell);
        assert.ok(hits.length, `${g.name} fitting extends past the contour`);
        const depth = hits[0].point.distanceTo(ray.ray.origin) - .080;
        assert.ok(depth > -.010 && depth < .043, `${g.name} detail offset ${depth}`);
        lowest = Math.min(lowest, depth);
      }
      assert.ok(lowest < .016, `${g.name} suspended away from panel`);
      const mesh = new THREE.Mesh(g, material);
      for (const up of [0, .13, .50, .79, .93, 1]) {
        pose(mesh, up);
        pose(shell, up);
        assert.ok(mesh.matrixWorld.equals(shell.matrixWorld), `${g.name} ${up}`);
      }
      // The next local check uses the unposed panel.
      shell.position.set(0, 0, 0);
      shell.rotation.set(0, 0, 0);
      shell.updateMatrixWorld(true);
    }
  }

  well.computeBoundingBox();
  const box = well.boundingBox!.clone().expandByScalar(.012);
  const fixed = details.filter(g => g.name.startsWith("nose-bay-"));
  assert.ok(fixed.length >= 3);
  for (const g of fixed) {
    g.computeBoundingBox();
    assert.ok(box.containsBox(g.boundingBox!), g.name);
    assert.equal(g.userData.gearDoor, undefined);
    assert.equal(g.userData.retract, undefined);
    assert.equal(g.userData.basePos.length(), 0);
  }
  for (const g of details) g.dispose();
  model.root.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
});

test("A320neo added nose-bay fittings clear the tyre envelope throughout the stroke", () => {
  const { model, tyres, details } = fixture();
  const fitted = details.map(geometry => new THREE.Mesh(geometry, material));
  for (const wheel of tyres) wheel.geometry.computeBoundingBox();
  const points = fitted.map(({ geometry }) => {
    geometry.computeBoundingBox();
    const positions = geometry.getAttribute("position");
    return Array.from({ length: positions.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(positions, i));
  });
  const matrix = new THREE.Matrix4(), local = new THREE.Vector3(), center = new THREE.Vector3();
  for (let frame = 0; frame <= 100; frame++) {
    const travel = frame / 100;
    for (const mesh of [...fitted, ...tyres]) pose(mesh, travel);
    for (const wheel of tyres) {
      const bound = wheel.geometry.boundingBox!;
      const radius = (bound.max.x - bound.min.x) / 2;
      const halfWidth = (bound.max.z - bound.min.z) / 2;
      bound.getCenter(center);
      const inverse = wheel.matrixWorld.clone().invert();
      const broadPhase = bound.clone().expandByScalar(.012);
      for (const [i, mesh] of fitted.entries()) {
        matrix.multiplyMatrices(inverse, mesh.matrixWorld);
        if (!mesh.geometry.boundingBox!.clone().applyMatrix4(matrix).intersectsBox(broadPhase)) continue;
        for (const p of points[i]) {
          local.copy(p).applyMatrix4(matrix).sub(center);
          if (Math.abs(local.z) > halfWidth + .012) continue;
          assert.ok(Math.hypot(local.x, local.y) > radius + .012, `${mesh.geometry.name} at ${travel}`);
        }
      }
    }
  }
  for (const g of details) g.dispose();
  model.root.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
});
