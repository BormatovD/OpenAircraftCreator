import assert from "node:assert/strict";
import { test } from "node:test";
import { ps90a } from "../web/scene/fleetPs90.ts";

test("PS-90A flame tubes are hollow, separated and seat in the annular collector", () => {
  for (const [length, radius] of [[4.513, .49], [3.60, .40], [5.40, .59]]) {
    const parts = ps90a.combustor(length, radius);
    try {
      const byName = (name: string) => parts.find(part => part.geometry.name === "PS-90A-" + name)!.geometry;
      const tubes = byName("tubular-annular-flame-tubes");
      assert.equal(tubes.userData.componentCount, 12);
      assert.equal(byName("12-fuel-injectors").userData.componentCount, 12);
      assert.equal(byName("two-igniters").userData.componentCount, 2);
      assert.deepEqual(new Set(parts.map(part => part.geometry.userData.apuFinish)),
        new Set(["hot", "steel", "brass", "iron", "dark"]));
      const p = tubes.getAttribute("position");
      const perTube = p.count / 12;
      assert.ok(Number.isInteger(perTube));
      let maximumCanRadius = 0;
      for (let i = 0; i < p.count; i++) {
        const angle = Math.floor(i / perTube) * Math.PI / 6;
        const radial = Math.hypot(p.getY(i) - .51 * radius * Math.cos(angle),
          p.getZ(i) - .51 * radius * Math.sin(angle));
        assert.ok(radial > .027 * radius, "liner has an open bore");
        maximumCanRadius = Math.max(maximumCanRadius, radial);
      }
      assert.ok(2 * (.51 * radius * Math.sin(Math.PI / 12) - maximumCanRadius) > .02 * radius);
      const collector = byName("annular-gas-collector");
      tubes.computeBoundingBox();
      collector.computeBoundingBox();
      assert.ok(collector.boundingBox!.min.x < tubes.boundingBox!.max.x, "tube ends seat in collector");
      assert.ok(collector.boundingBox!.max.x > tubes.boundingBox!.max.x, "collector extends toward HPT");
      for (const { geometry, spin } of parts) {
        assert.equal(spin, null);
        const vertices = geometry.getAttribute("position");
        for (let i = 0; i < vertices.count; i++) {
          const at = vertices.getX(i) / length;
          const shellRadius = Math.hypot(vertices.getY(i), vertices.getZ(i)) / radius;
          assert.ok(at >= .5189 && at < .60, geometry.name);
          assert.ok(shellRadius < .75, geometry.name);
        }
      }
    } finally {
      for (const { geometry } of parts) geometry.dispose();
    }
  }
});
