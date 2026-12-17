import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { fleetGearWheel } from "../web/scene/fleetGearWheel.ts";

for (const profile of ["b737", "b757", "tu214"] as const) {
  for (const main of [false, true]) {
    test(`${profile} ${main ? "main" : "nose"} wheel: exact envelope, through vents and mirrored faces`, () => {
      const r = .535, w = .39;
      const positive = fleetGearWheel(r, w, new THREE.Vector3(), 1, main, profile);
      const negative = fleetGearWheel(r, w, new THREE.Vector3(), -1, main, profile);
      const named = (name: string) => positive.find(g => g.name === name)!;
      const tyre = named("tyre");
      tyre.computeBoundingBox();
      const bounds = tyre.boundingBox!;
      assert.ok(Math.abs(bounds.min.y + r) < 1e-6);
      assert.ok(Math.abs(bounds.max.y - r) < 1e-6);
      assert.ok(Math.abs(bounds.max.z - w * .5) < 1e-6);
      for (let i = 0; i < positive.length; i++) {
        const a = positive[i], b = negative[i];
        assert.equal(a.name, b.name);
        assert.equal(a.getAttribute("position").count, b.getAttribute("position").count);
        assert.ok(a.userData.noseFinish && a.userData.fleetWheel);
        a.computeBoundingBox();
        b.computeBoundingBox();
        assert.ok(bounds.containsBox(a.boundingBox!), a.name + " outside tyre envelope");
        assert.ok(Math.abs(a.boundingBox!.max.z + b.boundingBox!.min.z) < 1e-6);
      }
      const seat = profile === "tu214" ? (main ? 480 / 1070 : 359 / 840) : main ? .49 : .44;
      const orbit = (seat - .073 + (main ? .176 : .153)) * r / 2;
      const count = profile === "tu214" ? 10 : main ? 8 : 6;
      const angle = Math.PI / count;
      const wheel = new THREE.Mesh(named("wheel-hub"), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const ray = (a: number) => new THREE.Raycaster(
        new THREE.Vector3(Math.cos(a) * orbit, Math.sin(a) * orbit, 1),
        new THREE.Vector3(0, 0, -1), 0, .99);
      assert.equal(ray(angle).intersectObject(wheel).length, 0, "vent must cut through the face casting");
      assert.ok(ray(0).intersectObject(wheel).length > 0, "web remains between vents");
      assert.equal(positive.some(g => g.name === "wheel-brake-hardware"), main);
    });
  }
}
