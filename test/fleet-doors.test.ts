import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import type { AircraftDefinition } from "../src/definition.ts";
import { presetFor } from "../src/integration/flightcost.ts";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { a320Doors } from "../web/scene/a320Doors.ts";
import { applyDoorMotion, type DoorPanel } from "../web/scene/a320DoorMotion.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { fuselageGeometry } from "../web/scene/shapes.ts";

function dense(id: string, layout: string): AircraftDefinition {
  return { ...AIRCRAFT[id], cabinLayout: presetFor(id)!.layouts.find(l => l.id === layout)! };
}

const specimens = {
  ...AIRCRAFT,
  "a321-244": dense("a321neo", "a321-244"),
  "b38m-210": dense("b737-8", "b38m-210"),
};
const counts: Record<string, number> = {
  a319ceo: 10, a319neo: 10, a320ceo: 11, a320neo: 11, a321ceo: 11, a321neo: 11,
  "b737-300": 8, "b737-800": 10, "b737-8": 10, "b757-200-rb": 12, "b757-200-pw": 12,
  "tu214-ps90a": 11, "tu214-ps90a-published-limit": 11, "tu214-ps90a-factory": 11,
  "a321-244": 13, "b38m-210": 12,
};

for (const [id, def] of Object.entries(specimens)) test(`${id}: cutouts, glazing and articulated leaves`, () => {
  useShapes(def);
  const hull = fuselageGeometry(def.fuselage);
  const { doors, parts } = a320Doors(def, hull);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const shell = new THREE.Mesh(hull, material);
  assert.equal(doors.length, counts[id]);
  assert.equal(new Set(doors.map(d => d.id)).size, doors.length);
  const getPanel = (g: THREE.BufferGeometry) => g.userData.airframeDoor as DoorPanel;
  for (const door of doors) {
    const { cx, cy, side, height, pivot, travel } = door;
    const panel = parts.filter(g => getPanel(g).door === door);
    assert.ok(panel.every(g => g.index!.count > 0 && g.getAttribute("position").array.every(Number.isFinite)), door.id);
    assert.equal(panel.filter(g => getPanel(g).finish === "glass").length, door.cargo ? 0 : 1, door.id);
    const skin = new THREE.Mesh(panel.find(g => getPanel(g).finish === "skin")!, material);
    const ray = new THREE.Raycaster(new THREE.Vector3(cx, cy-height*.18, side*4), new THREE.Vector3(0,0,-side), 0, 3.9);
    assert.equal(ray.intersectObject(shell).length, 0, door.id);
    assert.ok(ray.intersectObject(skin).length, door.id);
    for (const step of [.125, .5, 1, .5]) {
      applyDoorMotion(skin, step);
      skin.updateMatrixWorld(true);
      assert.ok(skin.matrix.elements.every(Number.isFinite), door.id);
      assert.ok(!skin.matrix.equals(new THREE.Matrix4()), door.id);
      if (step === 1 && travel !== "remove-in") {
        assert.equal(ray.intersectObject(skin).length, 0, door.id);
      }
      if (["hinge-up", "hinge-in"].includes(travel) || travel === "bulk-in") {
        assert.ok(pivot.clone().applyMatrix4(skin.matrix).distanceTo(pivot) < 1e-8, door.id);
      }
    }
    applyDoorMotion(skin, 0);
    skin.updateMatrix();
    assert.ok(skin.matrix.equals(new THREE.Matrix4()), door.id);
  }
  if (id === "b757-200-rb") {
    assert.equal(doors.find(d => d.id === "1L")?.cx, 5.05);
    assert.equal(doors.find(d => d.id === "1R")?.cx, 4.78);
  }
  if (id === "b737-300") assert.equal(doors.find(d => d.id === "FWD-R")?.travel, "remove-in");
  if (id === "b737-800" || id === "a321-244") assert.equal(doors.find(d => d.id === "FWD-R")?.travel, "hinge-up");
  if (id === "b38m-210") assert.equal(doors.find(d => d.id === "MID-R")?.travel, "hinge-down");
  if (id === "a321ceo") assert.equal(doors.find(d => d.id === "2R")?.travel, "lift-swing");
  if (id === "tu214-ps90a") {
    assert.equal(doors.find(d => d.id === "2L")?.travel, "plug-swing");
    assert.equal(doors.find(d => d.id === "2R")?.travel, "remove-out");
  }
  for (const g of [hull, ...parts]) g.dispose();
  material.dispose();
});
