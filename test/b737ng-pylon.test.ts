import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Mesh, Vector3 } from "three";
import { B737_800 } from "../src/aircraft/b737ng.ts";
import { buildAircraft, installedGroundClearance } from "../web/scene/aircraft.ts";
import { nacelleSegments } from "../web/scene/shapes.ts";

test("737-800: splitter preserves the cowl contour and installs one chine inboard per engine", () => {
  const model = buildAircraft(B737_800);
  const { layout, origin } = model.engineFlow;
  const source = nacelleSegments("cfm56-7b", layout.lengthK, layout.radiusK);
  const cowl = source.find(segment => segment.id === "fanCowl")!.geometry;
  cowl.computeBoundingBox();
  const nacelles = model.parts.get("nacelles")!.group.children.filter(mesh => mesh instanceof Mesh);
  try {
    assert.ok(Math.abs(installedGroundClearance(model, 0) - .48) < .001);
    for (const side of [-1, 1]) {
      const role = (value: string) => nacelles.filter(mesh =>
        mesh.userData.side === side && mesh.geometry.userData.installationRole === value);
      const doors = role("cowlDoor");
      assert.equal(doors.length, 2);
      const bounds = new Box3();
      for (const mesh of doors) {
        mesh.geometry.computeBoundingBox();
        bounds.union(mesh.geometry.boundingBox!);
      }
      const datum = new Vector3(origin.x - layout.spinnerX, origin.y, side * origin.z);
      const expected = cowl.boundingBox!.clone().translate(datum);
      assert.ok(bounds.min.distanceTo(expected.min) < 1e-5);
      assert.ok(bounds.max.distanceTo(expected.max) < 1e-5);
      const strakes = role("doorStrake");
      assert.equal(strakes.length, 1);
      const strake = strakes[0].geometry;
      strake.computeBoundingBox();
      const chine = strake.boundingBox!;
      assert.ok(chine.min.x > bounds.min.x && chine.max.x < bounds.max.x);
      assert.ok((chine.getCenter(new Vector3()).z - datum.z) * side < -.5, "chine belongs on the inboard cowl");
      assert.ok(chine.max.y > expected.min.y + 1, "chine belongs above the accessory fairing");
    }
  } finally {
    for (const segment of source) segment.geometry.dispose();
    model.root.traverse(object => { if (object instanceof Mesh) object.geometry.dispose(); });
  }
});
