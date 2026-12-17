import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { a320NoseWheel } from "../web/scene/a320NoseWheel.ts";

const radius = .381;
const width = 8.8 * .0254;
const tolerance = 2e-6;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);

test("A320neo nose tyres preserve nominal clearance, ground contact and three tread grooves", () => {
  const axle = new THREE.Vector3(-3.2, radius, .25);
  const parts = a320NoseWheel(radius, width, axle, 1);
  assert.deepEqual(parts.map(p => p.name), ["tyre", "wheel-hub", "wheel-hardware", "wheel-seals"]);
  for (const part of parts) {
    part.computeBoundingBox();
    const bounds = part.boundingBox!;
    assert.ok(bounds.min.y >= -tolerance);
    assert.ok(bounds.min.z >= axle.z - width / 2 - tolerance);
    assert.ok(bounds.max.z <= axle.z + width / 2 + tolerance);
    assert.ok(part.getIndex());
  }
  const [tyre, hub] = parts;
  near(tyre.boundingBox!.min.y, 0);
  near(tyre.boundingBox!.max.y, radius * 2);
  near(tyre.boundingBox!.min.x, axle.x - radius);
  near(tyre.boundingBox!.max.x, axle.x + radius);
  near(tyre.boundingBox!.min.z, axle.z - width / 2);
  near(tyre.boundingBox!.max.z, axle.z + width / 2);

  const material = new THREE.MeshBasicMaterial();
  const tyreMesh = new THREE.Mesh(tyre, material);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const treadHeight = (z: number) => {
    ray.ray.origin.set(axle.x, 1, axle.z + z * width);
    return ray.intersectObject(tyreMesh)[0].point.y;
  };
  for (const groove of [-.19, 0, .19]) {
    const floor = treadHeight(groove);
    assert.ok(treadHeight(groove - .035) - floor > .002);
    assert.ok(treadHeight(groove + .035) - floor > .002);
  }

  const hubMesh = new THREE.Mesh(hub, material);
  const hubFace = (r: number) => {
    ray.ray.direction.set(0, 0, -1);
    ray.ray.origin.set(axle.x, axle.y + r * radius, 1);
    return ray.intersectObject(hubMesh)[0].point.z;
  };
  assert.ok(hubFace(.08) > hubFace(.585), "the axle cap projects from the dish");
  assert.ok(hubFace(.585) - hubFace(.32) > .03, "the flange surrounds a solid, recessed disc");
});

test("A320neo wheels mirror details and keep their normals facing out", () => {
  const plus = a320NoseWheel(radius, width, new THREE.Vector3(0, 0, .25), 1);
  const minus = a320NoseWheel(radius, width, new THREE.Vector3(0, 0, -.25), -1);
  for (const [i, outer] of plus.entries()) {
    const opposite = minus[i];
    assert.equal(outer.name, opposite.name);
    assert.equal(outer.userData.noseFinish, opposite.userData.noseFinish);
    for (const attribute of ["position", "normal"]) {
      const a = outer.getAttribute(attribute), b = opposite.getAttribute(attribute);
      assert.equal(a.count, b.count);
      for (let j = 0; j < a.count; j++) {
        near(a.getX(j), b.getX(j));
        near(a.getY(j), b.getY(j));
        near(a.getZ(j), -b.getZ(j));
      }
    }
    const a = outer.getIndex()!, b = opposite.getIndex()!;
    assert.equal(a.count, b.count);
    for (let j = 0; j < a.count; j += 3) {
      assert.equal(a.getX(j), b.getX(j));
      assert.equal(a.getX(j + 1), b.getX(j + 2));
      assert.equal(a.getX(j + 2), b.getX(j + 1));
    }
  }
});
