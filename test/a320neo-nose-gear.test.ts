import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { fuselageGeometry } from "../web/scene/shapes.ts";
import { applyGearBracePose } from "../web/scene/landingGear.ts";
import { applyGearBayPose, gearLegTravel } from "../web/scene/gearBay.ts";
import { rest, type Link } from "../web/scene/a320NoseMotion.ts";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const local = (m: THREE.Mesh, p: THREE.Vector3) => p.clone().applyMatrix4(m.matrixWorld);
const point = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function installed() {
  const model = buildAircraft(AIRCRAFT.a320neo);
  const parts = model.parts.get("gear.nose")!.group.children as THREE.Mesh[];
  const byName = (name: string) => parts.find(m => m.geometry.name === name)!;
  const strut = byName("nose-strut");
  const pivot = strut.userData.basePos as THREE.Vector3;
  const wheels = parts.filter(m => m.geometry.name === "tyre");
  assert.equal(wheels.length, 2);
  for (const w of wheels) w.geometry.computeBoundingBox();
  const pose = (up: number, unloaded = 0) => {
    const travel = gearLegTravel("a320", up);
    for (const m of parts) {
      const data = m.geometry.userData;
      m.position.copy(data.basePos);
      m.quaternion.identity();
      if (data.retract) m.rotation.z = travel * data.retract.angle;
      if (data.gearBrace) applyGearBracePose(m, travel);
      if (data.gearProfile) applyGearBayPose(m, up, unloaded);
      m.updateMatrixWorld(true);
    }
  };
  const dispose = () => model.root.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose(); });
  return { model, parts, byName, strut, pivot, wheels, pose, dispose };
}

test("A320neo nose gear unloads along the raked axis and retracts forwards into its bay", () => {
  const { model, byName, strut, pivot, wheels, pose, dispose } = installed();
  const center = (w: THREE.Mesh) => local(w, w.geometry.boundingBox!.getCenter(point()));
  const axle = () => center(wheels[0]).lerp(center(wheels[1]), .5);
  pose(0);
  const parked = axle();
  near(parked.x, 5.07);
  near(parked.y, model.groundY + .381);
  near(center(wheels[0]).distanceTo(center(wheels[1])), .5);
  near(THREE.MathUtils.radToDeg(Math.atan2(pivot.x - parked.x, pivot.y - parked.y)), 9);
  pose(0, 1);
  const free = axle();
  near(free.distanceTo(pivot), 1.95703);
  near(parked.distanceTo(free), .55 * .43);
  pose(.17);
  near(free.distanceTo(axle()), 0);
  pose(.5);
  near(THREE.MathUtils.radToDeg(strut.rotation.z), -46);
  pose(1);
  near(THREE.MathUtils.radToDeg(strut.rotation.z), -92);
  near(axle().distanceTo(pivot), 1.95703);
  assert.ok(axle().x < pivot.x - 1.90 && axle().y > pivot.y);
  const bay = new THREE.Box3().setFromObject(byName("nose-wheel-well"), true);
  bay.expandByScalar(-.05);
  for (const wheel of wheels) assert.ok(bay.containsBox(new THREE.Box3().setFromObject(wheel, true)));
  dispose();
});

test("A320neo installed pins coincide, rack and shock remain aligned, and jack halves telescope reversibly", () => {
  const { parts, byName, strut, pose, dispose } = installed();
  const upper = byName("upper-stay"), lower = byName("lower-stay"), axle = byName("axle-fork");
  const scissors = [byName("torque-links-upper"), byName("torque-links-lower")];
  const lock = [byName("nose-lockstay-top"), byName("nose-lockstay-lock")];
  const springs = parts.filter(m => m.geometry.name.startsWith("nose-downlock-spring"));
  assert.equal(springs.length, 2);
  let prev: THREE.Vector3[] = [];
  const samples: THREE.Matrix4[][] = [];
  for (let frame = 0; frame <= 100; frame++) {
    pose(frame / 100);
    samples.push(parts.map(m => m.matrixWorld.clone()));
    const knee = local(upper, rest.knee), lockPin = local(lock[0], rest.lock);
    const elbow = local(scissors[0], rest.scissor);
    near(knee.distanceTo(local(lower, rest.knee)), 0);
    near(knee.distanceTo(local(lock[1], rest.knee)), 0);
    near(local(strut, rest.pin).distanceTo(local(lower, rest.pin)), 0);
    near(local(strut, rest.top).distanceTo(local(lock[0], rest.top)), 0);
    near(lockPin.distanceTo(local(lock[1], rest.lock)), 0);
    near(elbow.distanceTo(local(scissors[1], rest.scissor)), 0);
    near(local(strut, rest.upper).distanceTo(local(scissors[0], rest.upper)), 0);
    near(local(axle, rest.lower).distanceTo(local(scissors[1], rest.lower)), 0);
    assert.ok(axle.matrixWorld.equals(byName("oleo-piston").matrixWorld));
    assert.ok(strut.matrixWorld.equals(byName("nose-steering-rack").matrixWorld));
    const a = local(byName("nose-jack-anchor"), rest.jackTop), b = local(strut, rest.jackFoot);
    const length = a.distanceTo(b);
    assert.ok(length < .631 + .59 && length > .631 + .045);
    for (const m of [byName("nose-jack-housing"), byName("nose-jack-rod")]) {
      const link = m.geometry.userData.noseLink as Link;
      const start = local(m, rest[link.a]), end = local(m, rest[link.b]);
      near(start.distanceTo(link.a === "jackTop" ? a : b), 0);
      near(end.sub(start).normalize().dot(b.clone().sub(a).normalize()), link.a === "jackTop" ? 1 : -1);
      near(m.scale.distanceTo(point(1,1,1)), 0);
    }
    for (const spring of springs) {
      near(local(spring, point()).distanceTo(local(strut, rest.springTop)), 0);
      const end = point(0, rest.springTop.distanceTo(rest.springBase));
      near(local(spring, end).distanceTo(local(lower, rest.springBase)), 0);
    }
    const now = [knee, lockPin, elbow];
    if (frame) now.forEach((p, i) => assert.ok(p.distanceTo(prev[i]) < .08, `jump at ${frame}`));
    prev = now;
  }
  for (let frame = 100; frame >= 0; frame--) {
    pose(frame / 100);
    parts.forEach((m, j) => assert.ok(m.matrixWorld.equals(samples[frame][j]), m.geometry.name));
  }
  dispose();
});

test("A320neo five closed shells follow the original curved nose within 3 mm along the edges", () => {
  const { parts, pose, dispose } = installed();
  pose(1);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const hull = new THREE.Mesh(fuselageGeometry(AIRCRAFT.a320neo.fuselage), material);
  const ray = new THREE.Raycaster();
  const panels = parts.filter(m => m.geometry.userData.doorGrid);
  assert.equal(panels.length, 5);
  for (const panel of panels) {
    const { nx, nz } = panel.geometry.userData.doorGrid;
    const pos = panel.geometry.getAttribute("position");
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      if (i && i < nx && j && j < nz) continue;
      const pt = local(panel, point().fromBufferAttribute(pos, i * (nz + 1) + j));
      ray.set(point(pt.x, -5, pt.z), point(0,1));
      const hit = ray.intersectObject(hull)[0];
      assert.ok(hit, panel.geometry.name);
      near(hit.point.y, pt.y, .003);
    }
  }
  hull.geometry.dispose();
  material.dispose();
  dispose();
});
