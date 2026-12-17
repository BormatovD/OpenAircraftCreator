import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { a320MainWheel } from "../web/scene/a320MainWheel.ts";

const radius = 23 * .0254;
const width = 17 * .0254;
const spacing = .9271;
const tolerance = 2e-6;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);
const boundsOf = (geometry: THREE.BufferGeometry) => {
  geometry.computeBoundingBox();
  return geometry.boundingBox!;
};

test("A320neo dual wheels preserve the published tyre envelope and the gap around the axle", () => {
  const centre = new THREE.Vector3(1.7, radius, spacing / 2);
  const right = a320MainWheel(radius, width, centre, 1);
  const left = a320MainWheel(radius, width, new THREE.Vector3(centre.x, centre.y, -centre.z), -1);
  assert.deepEqual(right.map(part => part.name), [
    "tyre", "wheel-hub", "wheel-hardware", "wheel-brake", "wheel-brake-hardware",
  ]);
  assert.deepEqual(right.map(part => part.userData.noseFinish), ["rubber", "paint", "steel", "black", "alloy"]);

  const tyre = boundsOf(right[0]);
  near(tyre.min.y, 0);
  near(tyre.max.y, 2 * radius);
  near(tyre.min.x, centre.x - radius);
  near(tyre.max.x, centre.x + radius);
  near(tyre.min.z, centre.z - width / 2);
  near(tyre.max.z, centre.z + width / 2);
  near(tyre.min.z - boundsOf(left[0]).max.z, spacing - width);

  const hub = boundsOf(right[1]);
  assert.ok(hub.max.z < tyre.max.z);
  const brake = boundsOf(right[4]);
  assert.ok(brake.min.z < tyre.min.z - .09, "the brake housing projects into the axle gap");
  assert.ok(brake.min.z > centre.z - .34);
  assert.ok(brake.min.z - boundsOf(left[4]).max.z > .247, "the two brake housings leave a gap for the strut");
});

test("A320neo tyres have four tread grooves and the wheel face has recessed ventilation", () => {
  const [tyre, hub, , brake] = a320MainWheel(radius, width, new THREE.Vector3(), 1);
  const material = new THREE.MeshBasicMaterial();
  const tyreMesh = new THREE.Mesh(tyre, material);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const treadHeight = (z: number) => {
    ray.ray.origin.set(0, 1, z * width);
    return ray.intersectObject(tyreMesh)[0].point.y;
  };
  for (const groove of [-.23, -.079, .079, .23]) {
    const floor = treadHeight(groove);
    assert.ok(treadHeight(groove - .027) - floor > .003);
    assert.ok(treadHeight(groove + .027) - floor > .003);
  }

  const hubMesh = new THREE.Mesh(hub, material);
  const brakeMesh = new THREE.Mesh(brake, material);
  const hit = (r: number, a: number, meshes: THREE.Mesh[]) => {
    ray.ray.direction.set(0, 0, -1);
    ray.ray.origin.set(r * radius * Math.cos(a), r * radius * Math.sin(a), 1);
    return ray.intersectObjects(meshes)[0]?.point.z;
  };
  const lip = hit(.449, 0, [hubMesh]);
  const web = hit(.259, 0, [hubMesh]);
  assert.ok(hit(.05, 0, [hubMesh]) > lip);
  assert.ok(lip - web > .08);
  const angle = Math.PI / 8;
  assert.equal(hit(.259, angle, [hubMesh]), undefined, "the opening goes through the casting");
  assert.ok(web - hit(.259, angle, [hubMesh, brakeMesh]) > .05, "the screen is recessed behind the opening");
});

test("A320neo left and right wheel meshes are reflected with consistent normals", () => {
  const right = a320MainWheel(radius, width, new THREE.Vector3(0, 0, spacing / 2), 1);
  const left = a320MainWheel(radius, width, new THREE.Vector3(0, 0, -spacing / 2), -1);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const triangleNormal = new THREE.Vector3();
  const smoothNormal = new THREE.Vector3(), vertexNormal = new THREE.Vector3();
  for (const [partIndex, geometry] of right.entries()) {
    const reflected = left[partIndex];
    const index = geometry.getIndex()!;
    const reflectedIndex = reflected.getIndex()!;
    assert.equal(index.count, reflectedIndex.count);
    assert.equal(geometry.name, reflected.name);
    for (const attribute of ["position", "normal"]) {
      const positive = geometry.getAttribute(attribute), negative = reflected.getAttribute(attribute);
      assert.equal(positive.count, negative.count);
      for (let i = 0; i < positive.count; i++) {
        near(positive.getX(i), negative.getX(i));
        near(positive.getY(i), negative.getY(i));
        near(positive.getZ(i), -negative.getZ(i));
      }
    }

    const position = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
    for (let i = 0; i < index.count; i += 3) {
      const ia = index.getX(i), ib = index.getX(i + 1), ic = index.getX(i + 2);
      assert.equal(ia, reflectedIndex.getX(i));
      assert.equal(ib, reflectedIndex.getX(i + 2));
      assert.equal(ic, reflectedIndex.getX(i + 1));
      a.fromBufferAttribute(position, ia);
      b.fromBufferAttribute(position, ib).sub(a);
      c.fromBufferAttribute(position, ic).sub(a);
      triangleNormal.crossVectors(b, c);
      if (triangleNormal.lengthSq() < 1e-14) continue;
      smoothNormal.fromBufferAttribute(normal, ia)
        .add(vertexNormal.fromBufferAttribute(normal, ib))
        .add(vertexNormal.fromBufferAttribute(normal, ic));
      assert.ok(triangleNormal.dot(smoothNormal) > 0, `Face and vertex normals disagree in ${geometry.name}`);
    }
  }
});
