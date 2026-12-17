import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh, Vector3 } from "three";
import { ps90Reverser } from "../web/scene/ps90Reverser.ts";
import { applyReverserMotion } from "../web/scene/reverser757.ts";

test("PS-90A reverser keeps its panels and gives fixed and traveling hardware the correct pose", () => {
  for (const [kx, kr] of [[.85, .9], [1, 1], [1.18, 1.1]]) {
    const parts = ps90Reverser(kx, kr);
    try {
      const byRole = (role: string) => parts.filter(part => part.geometry.userData.reverserMotion.role === role);
      const hardware = (name: string) => parts.find(part => part.geometry.userData.ps90ReverserPart === name)!.geometry;
      assert.equal(byRole("sleeve").length, 5);
      assert.equal(byRole("cascade").length, 6);
      assert.ok(byRole("cascade").every(part => part.geometry.userData.ps90ReverserPart === "cascade-grid"));
      assert.equal(byRole("blocker").length, 36);
      for (const [name, count] of [["guide-rails", 12], ["carriages", 16],
        ["hydraulic-barrels", 3], ["hydraulic-rods", 3]] as const) {
        assert.equal(hardware(name).userData.componentCount, count, name);
      }
      const links = parts.filter(part => part.geometry.name.startsWith("ps90a-reverser-blocker-link-"));
      assert.equal(links.length, 18);
      const fixed = ["guide-rails", "hydraulic-barrels"].map(name => new Mesh(hardware(name)));
      const moving = ["carriages", "carriage-rollers", "hydraulic-rods"].map(name => new Mesh(hardware(name)));
      const barrel = fixed[1].geometry, piston = moving[2].geometry;
      barrel.computeBoundingBox();
      piston.computeBoundingBox();
      const origin = new Vector3();
      for (const fraction of [0, .5, 1]) {
        for (const mesh of fixed) {
          applyReverserMotion(mesh, fraction, origin);
          assert.equal(mesh.position.length(), 0);
        }
        for (const mesh of moving) {
          applyReverserMotion(mesh, fraction, origin);
          assert.ok(Math.abs(mesh.position.x - fraction * .42 * kx) < 1e-8);
          assert.equal(mesh.quaternion.w, 1);
        }
        assert.ok(piston.boundingBox!.min.x + moving[2].position.x < barrel.boundingBox!.max.x);
        for (const part of links) {
          const index = Number(part.geometry.name.split("-").at(-1));
          const blocker = new Mesh(byRole("blocker").find(leaf => leaf.geometry.userData.linkIndex === index)!.geometry);
          const link = new Mesh(part.geometry);
          applyReverserMotion(blocker, fraction, origin);
          applyReverserMotion(link, fraction, origin);
          assert.ok(link.position.distanceTo(blocker.position) < 1e-7);
          assert.ok(link.quaternion.equals(blocker.quaternion));
        }
      }
    } finally {
      for (const part of parts) part.geometry.dispose();
    }
  }
});
