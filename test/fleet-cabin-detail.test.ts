import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { a320FlightDeck } from "../web/scene/a320FlightDeck.ts";
import { cabinPanes, cabinWindows } from "../web/scene/features.ts";
import { fleetCabin, fleetCabinSpec } from "../web/scene/fleetCabin.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { tu214Cabin, tu214CabinSpec } from "../web/scene/tu214Cabin.ts";

for (const [id, def] of Object.entries(AIRCRAFT)) {
  test(`${id}: interior window reveals line up with the model's glazing`, () => {
    useShapes(def);
    const tu = id.startsWith("tu214");
    const cabin = tu ? tu214Cabin(def) : fleetCabin(def);
    const spec = tu ? tu214CabinSpec(def) : fleetCabinSpec(def);
    const geometries = [...cabin.furnishings, ...cabin.operatorItems];
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    try {
      const roles = new Set(cabin.furnishings.map(g => g.userData.cabinRole));
      for (const role of ["seats", "liner", "panes", "ceiling", "overheadBins", "serviceStrip", "lighting", "cabinPrint"]) {
        assert.ok(roles.has(role), `${id}: missing ${role}`);
      }
      const envelope = cabin.furnishings
        .filter(g => ["liner", "panes", "ceiling", "cabinTrim"].includes(g.userData.cabinRole))
        .map(g => new THREE.Mesh(g, material));
      const ray = new THREE.Raycaster();
      for (const side of [-1, 1] as const) {
        const ports = cabinPanes(def, side);
        assert.ok(ports.length > 10);
        if(tu||id.startsWith("b757")){
          const elevation=side===1?-1:1;
          assert.deepEqual(ports,cabinWindows(def,elevation));
        }
        for (const port of ports) {
          const x = (port.x0 + port.x1) / 2, y = (port.y0 + port.y1) / 2;
          assert.ok(x > spec.floorStartX && x < spec.floorEndX);
          ray.set(new THREE.Vector3(x, y, 0), new THREE.Vector3(0, 0, side));
          const hit = ray.intersectObjects(envelope)[0]?.object;
          assert.ok(hit instanceof THREE.Mesh, `${id}: opening without glazing at ${x}`);
          assert.equal(hit.geometry.userData.cabinRole, "panes", `${id}: blocked glazing at ${x}`);
        }
      }
    } finally {
      material.dispose();
      for (const g of geometries) g.dispose();
    }
  });
}

for (const id of ["a319ceo", "a319neo", "a321ceo", "a321neo"]) {
  test(`${id}: captain has a forward sightline through the windscreen`, () => {
    const def = AIRCRAFT[id];
    useShapes(def);
    const { captainView: { eye }, geometry } = a320FlightDeck(def.fuselage, id.endsWith("neo"), false);
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    try {
      const meshes = geometry.map(part => new THREE.Mesh(part, material));
      const hit = new THREE.Raycaster(eye, new THREE.Vector3(-1, 0, 0)).intersectObjects(meshes)[0]?.object;
      assert.ok(hit instanceof THREE.Mesh);
      assert.equal(hit.geometry.userData.tone, "cockpitGlass");
      assert.ok(geometry.some(part => part.userData.cockpitRole === "panel"));
      assert.ok(!geometry.some(part => part.userData.cockpitRole === "liner" &&
        part.userData.tone === "cockpitDisplay"));
    } finally {
      material.dispose();
      for (const part of geometry) part.dispose();
    }
  });
}
