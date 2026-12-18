import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { cfm7bCombustor, cfm7bExhaust, cfm7bTravelM } from "../web/scene/cfm7bDetail.ts";
import { applyReverserMotion } from "../web/scene/reverser757.ts";
import { nacelleSegments } from "../web/scene/shapes.ts";

test("CFM56-7B retains flattened shell, exposes both cascade banks and synchronizes hardware", () => {
  const material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    for (const [kx, kr] of [[.85, .90], [1, 1], [1.16, 1.12]]) {
      const parts = nacelleSegments("cfm56-7b", kx, kr);
      try {
        const usedSkin = parts.filter(p => p.geometry.name.startsWith("cfm56-7b-translating-sleeve")
          || p.geometry.name === "cfm56-7b-fixed-upper-beam-skin");
        assert.equal(usedSkin.reduce((n, p) => n + p.geometry.getIndex()!.count, 0), 5 * 48 * 2 * 3);
        const meshes = parts.map(p => new Mesh(p.geometry, material));
        const roles = (role: string) => meshes.filter(m => m.geometry.userData.reverserMotion?.role === role);
        const named = (name: string) => meshes.filter(m => m.geometry.name.startsWith("cfm56-7b-" + name));
        const after = meshes.reduce((box, mesh) => box.expandByObject(mesh, true), new Box3());
        assert.ok(Math.abs(after.max.x - 5.16 * kx) < 1e-6);
        assert.ok(Math.abs((after.max.z - after.min.z) - 2.53 * kr) < 1e-6);
        assert.ok(Math.abs(after.min.y + 1.265 * .925 * kr) < 1e-6);
        assert.equal(roles("sleeve").length, 2);
        assert.equal(roles("cascade").length, 12);
        assert.equal(roles("blocker").length, 10);
        assert.equal(named("barrel").length, 6);
        assert.equal(named("rod").length, 6);
        assert.equal(named("synchronizing-shaft").length, 4);
        for (const f of [0, .5, 1]) {
          for (const mesh of meshes) {
            applyReverserMotion(mesh, f, new Vector3());
            mesh.updateMatrixWorld(true);
          }
          for (const rod of named("rod")) assert.ok(Math.abs(rod.position.x - f * kx * cfm7bTravelM) < 1e-8);
          for (const barrel of named("barrel")) assert.equal(barrel.position.length(), 0);
          for (const side of [-1, 1]) {
            const ray = new Raycaster(new Vector3(2.175 * kx, 0, side * 2 * kr), new Vector3(0, 0, -side));
            assert.ok(ray.intersectObjects(roles("cascade")).length > 0);
            assert.equal(ray.intersectObjects(roles("sleeve")).length > 0, f === 0);
          }
        }
      } finally {
        for (const part of parts) part.geometry.dispose();
      }
    }
  } finally {
    material.dispose();
  }
});

test("CFM56-7B SAC has twenty injectors and the core duct fits the installed nozzle datum", () => {
  const length = 2.635, coreRadius = .45;
  const burner = cfm7bCombustor(length, coreRadius);
  const exhaust = cfm7bExhaust(length, coreRadius, { spinnerX: .76, lengthK: 1, radiusK: 1 });
  try {
    const injectors = burner.filter(part => part.geometry.userData.injectorNumber);
    assert.deepEqual(injectors.map(part => part.geometry.userData.injectorNumber), Array.from({ length: 20 }, (_, i) => i + 1));
    const duct = exhaust.find(part => part.geometry.name === "CFM56-7B-separate-core-duct")!.geometry;
    duct.computeBoundingBox();
    assert.ok(duct.boundingBox!.min.x <= .86 * length + 1e-6);
    assert.ok(Math.abs(duct.boundingBox!.max.x - (4.20 - .76)) < 1e-6);
  } finally {
    for (const part of [...burner, ...exhaust]) part.geometry.dispose();
  }
});
