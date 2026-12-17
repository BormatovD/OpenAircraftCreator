import assert from "node:assert/strict";
import { test } from "node:test";
import { ps90Bleed } from "../web/scene/ps90Bleed.ts";

test("PS-90A HPC has two separate seated rows with three valves each", () => {
  for (const [length, rc] of [[4.513, .49], [3.7, .42], [5.4, .59]]) {
    const pieces = ps90Bleed(length, rc);
    try {
      assert.equal(pieces.length, 32);
      assert.ok(pieces.every(p => p.spin === null && p.geometry.userData.ps90Stage === "hpc"));
      for (const stage of [6, 7]) {
        const station = (.334 + (.517 - .334) * stage / 13) * length;
        const skin = rc * (.87 - .09 * (station / length - .430) / .069);
        const row = pieces.filter(p => p.geometry.userData.bleedStage === stage);
        const band = row.find(p => p.label?.endsWith("support-band"))!.geometry;
        band.computeBoundingBox();
        assert.ok(Math.abs((band.boundingBox!.min.x + band.boundingBox!.max.x) / 2 - station) < 1e-6);
        const valves = row.filter(p => p.label?.endsWith("-body"));
        assert.deepEqual(valves.map(p => p.geometry.userData.valveIndex), [1, 2, 3]);
        assert.ok(valves.some(p => Math.sin(p.geometry.userData.azimuth) > .9));
        for (const { geometry } of valves) {
          const points = geometry.getAttribute("position");
          const radii = Array.from({ length: points.count }, (_, i) => Math.hypot(points.getY(i), points.getZ(i)));
          assert.ok(Math.min(...radii) <= skin + .009 * rc, "seat overlaps the support band");
          assert.ok(Math.max(...radii) > skin + .11 * rc, "bonnet projects above the band");
        }
      }
      assert.deepEqual(new Set(pieces.map(p => p.geometry.userData.apuFinish)), new Set(["iron", "steel", "dark", "brass"]));
    } finally {
      for (const { geometry } of pieces) geometry.dispose();
    }
  }
});
