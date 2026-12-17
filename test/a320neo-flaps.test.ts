import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { A320NEO } from "../src/aircraft/a320.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyHighLiftHinge } from "../web/scene/highLiftHinge.ts";

const model = buildAircraft(A320NEO);
const meshes = (id: string) => model.parts.get(id)!.group.children.filter((m): m is Mesh => m instanceof Mesh);
const controls = meshes("wing.highLift");
const bySide = (side: number) => controls.filter(m => m.userData.side === side);
const slats = controls.filter(m => m.geometry.userData.slatNumber);
const flaps = controls.filter(m => m.geometry.userData.flapNumber);

function pose(t: number) {
  for (const mesh of [...controls, ...meshes("antiIce")]) {
    const h = mesh.userData.hinge;
    if (!h || h.kind === "spoiler") continue;
    mesh.position.set(0, 0, 0);
    applyHighLiftHinge(mesh, h, t);
    mesh.updateMatrixWorld(true);
  }
}

test("A320neo LEAP wing uses the six slat/flap configurations on both sides", () => {
  for (const side of [-1, 1]) {
    const wing = bySide(side);
    assert.deepEqual(wing.filter(m => m.geometry.userData.flapNumber).map(m => m.geometry.userData.flapNumber), [1,2]);
    assert.equal(wing.filter(m => m.geometry.userData.slatNumber).length, 5);
    assert.equal(wing.filter(m => m.geometry.userData.trackNumber).length, 12);
    assert.deepEqual(wing.filter(m => m.geometry.userData.trackFairing).map(m => m.geometry.userData.trackFairing), [2,2,3,3,4,4]);
    const rollers = wing.filter(m => m.geometry.name.endsWith("-rollers"));
    assert.deepEqual(rollers.map(m => [m.geometry.userData.loadRollers, m.geometry.userData.sideRollers]),
      [[4,2],[6,4],[6,4],[6,4]]);
    const ducts = meshes("antiIce").filter(m => m.userData.side === side);
    const heated = wing.filter(m => m.geometry.userData.slatNumber >= 3);
    assert.equal(ducts.length, 3);
    ducts.forEach((duct, i) => assert.equal(duct.userData.hinge, heated[i].userData.hinge));
  }
  for (const [t, leading, trailing] of [[0,0,0],[.25,18,0],[.45,18,10],[.60,22,15],[.75,22,20],[1,27,40]]) {
    pose(t);
    for (const m of [...slats, ...flaps]) {
      const expected = m.geometry.userData.slatNumber ? leading : trailing;
      const actual = 2 * Math.acos(m.quaternion.w) * 180 / Math.PI;
      assert.ok(Math.abs(actual - expected) < 1e-6, m.geometry.name);
      if (expected === 0) assert.ok(m.position.length() < 1e-8);
    }
  }
});

test("A320neo carriage centre stays on its flap pivot in both directions", () => {
  const pins = controls.filter(m => m.geometry.name.endsWith("-carriage")).map(m => {
    const { carriagePin } = m.geometry.userData;
    const axle = controls.find(other => other !== m && other.geometry.userData.carriagePin === carriagePin)!;
    assert.ok(axle.geometry.name.endsWith("-pin"));
    const panel = flaps.find(panel => panel.userData.hinge === axle.userData.hinge)!;
    return { m, panel, carriagePin };
  });
  assert.equal(pins.length, 8);
  for (let step = 0; step <= 200; step++) {
    pose(1 - Math.abs(100 - step) / 100);
    for (const {m, panel, carriagePin} of pins) {
      const a = carriagePin.clone().applyMatrix4(m.matrixWorld);
      const b = carriagePin.clone().applyMatrix4(panel.matrixWorld);
      assert.ok(a.distanceTo(b) < 1e-7, m.geometry.name + " at " + step);
    }
  }
});

test("A320neo retracted gear liner clears the inner flap and fairings cover the track hardware", () => {
  pose(0);
  const ray = new Raycaster(undefined, new Vector3(0, 1, 0));
  const mat = new MeshBasicMaterial({ side: DoubleSide });
  const point = new Vector3();
  const wells = meshes("gear.main").filter(m => m.geometry.name === "main-wheel-well");
  for (const side of [-1, 1]) {
    const wing = bySide(side);
    const well = wells.map(m => new Box3().setFromObject(m)).find(b => b.getCenter(new Vector3()).z * side > 0)!;
    const inner = wing.find(m => m.geometry.userData.flapNumber === 1)!;
    const flap = inner.geometry.getAttribute("position");
    let front = Infinity;
    for (let i = 0; i < flap.count; i++) {
      if (Math.abs(flap.getZ(i)) <= Math.max(Math.abs(well.min.z), Math.abs(well.max.z)))
        front = Math.min(front, flap.getX(i));
    }
    const liner = wells.find(m => new Box3().setFromObject(m).getCenter(new Vector3()).z * side > 0)!;
    const wall = liner.geometry.getAttribute("position");
    let aft = -Infinity;
    for (let i = 0; i < wall.count; i++) {
      if (Math.abs(wall.getZ(i)) >= 2.90) aft = Math.max(aft, wall.getX(i));
    }
    assert.ok(Number.isFinite(front - aft) && front - aft > .025);
    for (const n of [2, 3, 4]) {
      const pieces = wing.filter(m => m.geometry.name.includes("flap-track-" + n + "-"));
      const shells = pieces.filter(m => m.geometry.userData.trackFairing).map(m => new Mesh(m.geometry, mat));
      const hardware = pieces.filter(m => !m.geometry.userData.trackFairing);
      assert.equal(shells.length, 2);
      assert.equal(hardware.length, 5);
      for (const mesh of hardware) {
        const points = mesh.geometry.getAttribute("position");
        for (let i = 0; i < points.count; i++) {
          point.fromBufferAttribute(points, i);
          ray.ray.origin.set(point.x, -3, point.z);
          const hit = ray.intersectObjects(shells)[0];
          assert.ok(hit && hit.point.y < point.y, mesh.geometry.name + " at vertex " + i);
        }
      }
    }
  }
  mat.dispose();
});

test("A320neo slat lips clear the fixed nose, including the transition to CONF 1", () => {
  const mat = new MeshBasicMaterial({ side: DoubleSide });
  const nose = meshes("wing.box").filter(m => m.geometry.name.endsWith("-fixed-nose"))
    .map(m => new Mesh(m.geometry, mat));
  const ray = new Raycaster(undefined, new Vector3(0, -1, 0));
  const v = new Vector3();
  const rails = controls.filter(m => m.geometry.userData.trackNumber);
  for (const t of [0,.01,.05,.10,.15,.20,.25,.5,.75,.9,1]) {
    pose(t);
    for (const m of [...slats, ...rails]) {
      const pos = m.geometry.getAttribute("position");
      for (let i=0; i<pos.count; i++) {
        v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
        ray.ray.origin.set(v.x,3,v.z);
        const hits = ray.intersectObjects(nose);
        if (hits.length !== 2) continue;
        const upper = hits[0].point.y;
        const lower = hits[1].point.y;
        const intrusion = m.geometry.userData.trackNumber ?
          v.y - upper : Math.min(upper - v.y, v.y - lower);
        assert.ok(intrusion < 1e-4, m.geometry.name + " at " + t + " vertex " + i + " by " + intrusion);
      }
    }
  }
  pose(0);
  mat.dispose();
});
