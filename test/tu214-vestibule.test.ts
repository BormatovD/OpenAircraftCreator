import assert from "node:assert/strict";
import { test } from "node:test";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { TU214_FACTORY, TU214_PS90A, TU214_PUBLISHED_LIMIT } from "../src/aircraft/tu214.ts";
import { cabinOpenings } from "../web/scene/features.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { fuselageHalfWidthAt } from "../web/scene/shapes.ts";
import { tu214Cabin, TU214_ENTRY_X } from "../web/scene/tu214Cabin.ts";
import { tu214FlightDeck } from "../web/scene/tu214FlightDeck.ts";

for (const def of [TU214_PS90A, TU214_FACTORY, TU214_PUBLISHED_LIMIT]) {
  test(def.label + " — вход через тамбур с обоих бортов", () => {
    useShapes(def);
    const deck = tu214FlightDeck(def.fuselage);
    const cabin = tu214Cabin(def);
    const mat = new MeshBasicMaterial({ side: DoubleSide });
    try {
      const wall = cabin.furnishings.filter(g => g.userData.cabinRole === "liner").map(g => new Mesh(g, mat));
      for (const side of [-1, 1] as const) {
        const door = cabinOpenings(def, side).sort((a, b) => a.x0 - b.x0)[0];
        assert.ok(TU214_ENTRY_X + .1 < door.x0);
        assert.ok(cabin.layout.modules.every(m => m.x0 >= door.x1 + .1));
        for (const z of [0, side * .7, side * 1.3]) {
          const eye = new Vector3((door.x0 + door.x1) / 2, .4, z);
          const hit = new Raycaster(eye, new Vector3(-1, 0, 0)).intersectObjects(wall)[0];
          assert.ok(hit && hit.point.x >= TU214_ENTRY_X && hit.point.x < door.x0);
        }
      }
      for (const g of deck.geometry) {
        g.computeBoundingBox();
        assert.ok(g.boundingBox!.max.x <= TU214_ENTRY_X + (g.userData.cockpitRole === "liner" ? .043 : 0));
        if (g.userData.cockpitRole !== "engineer") continue;
        const p = g.getAttribute("position");
        for (let i = 0; i < p.count; i++) {
          assert.ok(Math.abs(p.getZ(i)) + .02 < fuselageHalfWidthAt(def.fuselage, p.getX(i), p.getY(i)));
        }
      }
    } finally {
      mat.dispose();
      for (const g of [...deck.geometry, ...cabin.furnishings, ...cabin.operatorItems]) g.dispose();
    }
  });
}
