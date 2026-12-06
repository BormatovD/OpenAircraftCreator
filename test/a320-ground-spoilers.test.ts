import assert from "node:assert/strict";
import { test } from "node:test";
import { MathUtils, Mesh, Quaternion, Vector3 } from "three";
import { A320CEO, A320NEO } from "../src/aircraft/a320.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyHighLiftHinge, type HighLiftHinge } from "../web/scene/highLiftHinge.ts";
import { useShapes } from "../web/scene/shapeSet.ts";

function spoilerPanels(model: ReturnType<typeof buildAircraft>) {
  return model.parts.get("wing.highLift")!.group.children.filter((mesh): mesh is Mesh =>
    mesh instanceof Mesh && Number.isInteger(mesh.geometry.userData.spoilerNumber));
}

function spoilerRecesses(model: ReturnType<typeof buildAircraft>) {
  return model.parts.get("wing.box")!.group.children.filter(mesh =>
    mesh instanceof Mesh && Number.isInteger(mesh.geometry.userData.spoilerRecess));
}

function trailingEdge(panel: Mesh, hinge: HighLiftHinge, side: number) {
  const aft = new Vector3(side * hinge.axis.z, 0, -side * hinge.axis.x);
  const points = panel.geometry.getAttribute("position");
  const point = new Vector3();
  const edge = new Vector3().fromBufferAttribute(points, 0);
  for (let i = 1; i < points.count; i++) {
    point.fromBufferAttribute(points, i);
    if (point.dot(aft) > edge.dot(aft)) edge.copy(point);
  }
  return edge;
}

test("A320ceo has five working ground spoilers on each upper wing", () => {
  const ceo = buildAircraft(A320CEO);
  const neo = buildAircraft(A320NEO);
  const panels = spoilerPanels(ceo);
  const recesses = spoilerRecesses(ceo);
  assert.equal(panels.length, 10);
  assert.equal(spoilerPanels(neo).length, 0);
  assert.equal(recesses.length, panels.length);
  assert.ok(recesses.every(recess => !recess.userData.hinge), "recesses remain fixed in the wing box");
  assert.equal(spoilerRecesses(neo).length, 0);
  const wing = useShapes(A320CEO).wing;
  const rise = Math.tan(MathUtils.degToRad(wing.dihedralDeg));
  const centers = new Map<number, Vector3>();
  const stowed = new Quaternion();
  const mirror = new Vector3(1, 1, -1);
  for (const side of [1, -1]) {
    const row = panels.filter(panel => panel.userData.side === side)
      .sort((a, b) => a.geometry.userData.spoilerNumber - b.geometry.userData.spoilerNumber);
    assert.deepEqual(row.map(panel => panel.geometry.userData.spoilerNumber), [1, 2, 3, 4, 5]);
    let lastStation = 0;
    for (const panel of row) {
      const number = panel.geometry.userData.spoilerNumber;
      panel.geometry.computeBoundingBox();
      const center = panel.geometry.boundingBox!.getCenter(new Vector3());
      const station = center.z * side;
      assert.ok(station > lastStation, "panels are numbered from root to tip");
      assert.ok(center.y > wing.rootY + rise * station, "panel lies above the wing midplane");
      lastStation = station;
      if (side === 1) centers.set(number, center);
      else assert.ok(center.distanceTo(centers.get(number)!.clone().multiply(mirror)) < 1e-6, `panel ${number} is mirrored`);

      const hinge = panel.userData.hinge as HighLiftHinge;
      assert.equal(hinge.kind, "spoiler");
      const freeEdge = trailingEdge(panel, hinge, side);
      const datum = panel.position.clone();
      const fixedPivot = hinge.pivot.clone().add(datum);
      let lastHeight = -Infinity;
      for (const [travel, degrees] of [[0, 0], [.5, 25], [1, 50]]) {
        panel.position.copy(datum);
        applyHighLiftHinge(panel, hinge, travel);
        panel.updateMatrix();
        const angle = MathUtils.radToDeg(stowed.angleTo(panel.quaternion));
        assert.ok(Math.abs(angle - degrees) < 1e-6, `panel ${number}, ${travel * 100}% travel`);
        assert.ok(hinge.pivot.clone().applyMatrix4(panel.matrix).distanceTo(fixedPivot) < 1e-6, "hinge pivot stays fixed");
        const height = freeEdge.clone().applyMatrix4(panel.matrix).y;
        assert.ok(height > lastHeight, "trailing edge rises as the spoiler deploys");
        lastHeight = height;
      }
    }
  }
  for (const aircraft of [ceo, neo]) aircraft.root.traverse(object => {
    if (object instanceof Mesh) object.geometry.dispose();
  });
});
