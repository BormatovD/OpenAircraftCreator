import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { A320NEO } from "../src/aircraft/a320.ts";
import { a320FlightDeck } from "../web/scene/a320FlightDeck.ts";
import { useShapes } from "../web/scene/shapeSet.ts";

test("A320neo: обзор левого пилота и закрытый стык под центральной стойкой", () => {
  useShapes(A320NEO);
  const { captainView: { eye }, geometry } = a320FlightDeck(A320NEO.fuselage, true);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const meshes = geometry.map(part => new THREE.Mesh(part, material));
  const observations = [
    { target: [0, eye.y, eye.z], role: "liner", tone: "cockpitGlass" },
    { target: [1.50, .385, 0], role: "windowFrame", tone: "cockpitTrim" },
    { target: [2.29, .127, .61], role: "panel", tone: "cockpitLCD" },
    { target: [2.51, 1.041, .20], role: "liner", tone: "cockpitSlate" },
    { target: [2.70, .20, 1.19], role: "sidesticks", tone: "cockpitRed" },
    { target: [2.904, .020, .037], role: "pedestal", tone: "cockpitGrip" },
    { target: [2.413, -.172, .165], role: "pedestal", tone: "cockpitGrip" },
    { target: [3.126, -.193, .106], role: "pedestal", tone: "cockpitGrip" },
  ];
  try {
    for (const { target, role, tone } of observations) {
      const direction = new THREE.Vector3().fromArray(target).sub(eye).normalize();
      const hit = new THREE.Raycaster(eye, direction).intersectObjects(meshes)[0]?.object;
      assert.ok(hit instanceof THREE.Mesh, `Ожидался ${role}`);
      assert.equal(hit.geometry.userData.cockpitRole, role);
      assert.equal(hit.geometry.userData.tone, tone);
    }
  } finally {
    for (const part of geometry) part.dispose();
    material.dispose();
  }
});

test("A320-251N: взаимное расположение и видимость экранов без условной индикации", () => {
  useShapes(A320NEO);
  const { geometry } = a320FlightDeck(A320NEO.fuselage, true);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const meshes = geometry.map(part => new THREE.Mesh(part, material));
  const observer = new THREE.Vector3(3.53, .47, 0);
  // Independent sightlines in aircraft coordinates. The two PFDs are
  // outboard, the NDs inboard. Standby and clock flank the upper ECAM.
  const stations = [
    ["E/WD", 2.243, .134, 0], ["SD", 2.289, -.060, 0],
    ["ISIS", 2.246, .105, .165], ["UTC", 2.249, .100, -.159],
    ["CHR", 2.243, .122, -.159], ["ET", 2.254, .0755, -.159],
    ["FCU SPD/HDG", 2.241, .347, .080], ["FCU ALT/V/S", 2.241, .347, -.077],
  ] as const;
  const outer = [
    ["PFD", 2.290, .130, .604], ["ND", 2.259, .130, .390],
    ["DCDU", 2.296, -.105, .190], ["BARO", 2.241, .344, .338],
  ] as const;
  try {
    for (const [name,x,y,z] of [...stations, ...outer, ...outer.map(([id,x,y,z]) => [id,x,y,-z] as const)]) {
      const direction = new THREE.Vector3(x,y,z).sub(observer).normalize();
      const mesh = new THREE.Raycaster(observer,direction).intersectObjects(meshes)[0]?.object;
      assert.ok(mesh instanceof THREE.Mesh, name);
      assert.equal(mesh.geometry.userData.cockpitRole, "panel", name);
      assert.equal(mesh.geometry.userData.tone, "cockpitLCD", name);
      assert.ok(!mesh.geometry.hasAttribute("color"), name);
    }
  } finally {
    for (const part of geometry) part.dispose();
    material.dispose();
  }
});
