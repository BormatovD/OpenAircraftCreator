import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { presetFor, withCabinLayout } from "../src/integration/flightcost.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { cabinPanes } from "../web/scene/features.ts";
import { fleetCabin } from "../web/scene/fleetCabin.ts";

for (const layout of presetFor("a320neo")!.layouts) {
  test(`A320neo ${layout.id}: glazing follows the visible ports and the cabin has closed end walls`, () => {
    const def = withCabinLayout(AIRCRAFT.a320neo,layout);
    useShapes(def);
    const cabin = fleetCabin(def);
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const envelope = cabin.furnishings
      .filter(g => ["liner","panes","ceiling","cabinTrim","lighting"].includes(g.userData.cabinRole))
      .map(g => new THREE.Mesh(g,material));
    const ray = new THREE.Raycaster();
    const first = () => {
      const hit = ray.intersectObjects(envelope)[0]?.object;
      assert.ok(hit instanceof THREE.Mesh, "The cabin lining must close off the sky");
      return hit.geometry.userData.cabinRole;
    };
    try {
      for (const side of [-1,1] as const) {
        const ports = cabinPanes(def,side);
        assert.equal(ports.length,40);
        for (const port of ports) {
          ray.set(new THREE.Vector3((port.x0+port.x1)/2, (port.y0+port.y1)/2, 0), new THREE.Vector3(0,0,side));
          assert.equal(first(),"panes",`window near station ${port.x0}`);
        }
        for (const z of [-1,-.55,0,.55,1]) for (const y of [.15,.57,.95,1.22]) {
          ray.set(new THREE.Vector3(13,y,z),new THREE.Vector3(side,0,0));
          assert.equal(first(),"liner");
        }
      }
      const ink = cabin.furnishings.find(g => g.userData.cabinRole === "cabinPrint");
      assert.ok(ink && ink.index);
      const uv = ink.getAttribute("uv");
      for (let i=0; i<uv.count; i++) {
        assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
      }
    } finally {
      material.dispose();
      for (const g of [...cabin.furnishings,...cabin.operatorItems]) g.dispose();
    }
  });
}
