import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { nacelleSegments } from "../web/scene/shapes.ts";
import { reverserDetails } from "../web/scene/fleetReverserDetails.ts";
import { applyReverserMotion } from "../web/scene/reverser757.ts";

for (const style of ["cfm3b2", "cfm5b", "leap1a", "leap1b", "rb211", "pw2037"] as const) {
  test(`${style}: reverser fitting meshes stay attached throughout the original stroke`, () => {
    const kx = 1.07, kr = .93;
    const source = nacelleSegments(style, kx, kr);
    const parents = new Map(source.map(s => [s.geometry.name, s.geometry]));
    const fittings = reverserDetails(style, source, kx, kr);
    assert.ok(fittings.length > 10);
    const roles = new Set(fittings.map(s => s.geometry.userData.reverserMotion.role));
    assert.deepEqual(roles, new Set(style === "cfm5b" ? ["blocker", "frame"] : ["blocker", "cascade", "sleeve"]));
    assert.equal(source.some(s => s.geometry.userData.reverserDetail), false);

    const origin = new THREE.Vector3(11, -1.5, 6);
    for (const { id, geometry } of fittings) {
      assert.equal(id, "reverser");
      const parent = parents.get(geometry.userData.reverserDetailParent)!;
      const p = geometry.getAttribute("position");
      assert.ok(p.count > 0 && p.array.every(Number.isFinite));
      assert.ok(geometry.getAttribute("uv") && geometry.getAttribute("normal"));
      assert.equal(geometry.userData.reverserMotion, parent.userData.reverserMotion);
      const parentBounds = new THREE.Box3().setFromBufferAttribute(parent.getAttribute("position") as THREE.BufferAttribute);
      const bounds = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute);
      assert.ok(parentBounds.expandByScalar(.062).containsBox(bounds), geometry.name);
      const fitted = new THREE.Mesh(geometry), host = new THREE.Mesh(parent);
      for (const f of [0, .21, .5, .76, 1, 0]) {
        applyReverserMotion(fitted, f, origin);
        applyReverserMotion(host, f, origin);
        assert.deepEqual(fitted.position.toArray(), host.position.toArray());
        assert.deepEqual(fitted.quaternion.toArray(), host.quaternion.toArray());
        if (geometry.userData.reverserMotion.role === "blocker") {
          const radialMinimum = (mesh: THREE.Mesh) => {
            const position = mesh.geometry.getAttribute("position");
            const point = new THREE.Vector3();
            let min = Infinity;
            for (let i = 0; i < position.count; i++) {
              point.fromBufferAttribute(position, i).add(origin).applyQuaternion(mesh.quaternion)
                .add(mesh.position).sub(origin);
              min = Math.min(min, Math.hypot(point.y, point.z));
            }
            return min;
          };
          // Hinge plates and pin heads add local relief. Preserve the free
          // edge of the original door that governs radial core clearance.
          assert.ok(radialMinimum(fitted) >= radialMinimum(host) - .025 * kr, geometry.name);
        }
      }
    }
  });
}
