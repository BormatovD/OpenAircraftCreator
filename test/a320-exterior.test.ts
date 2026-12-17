import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { cockpitGlazing } from "../web/scene/cockpit.ts";
import { facetWidth } from "../web/scene/cockpitSurfaces.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { cockpitHullFacets, fuselageGeometry, modelX } from "../web/scene/shapes.ts";

const family = ["a319ceo", "a319neo", "a320ceo", "a320neo", "a321ceo", "a321neo"];

test("Airbus: no nose-door spike, expanding tail section or crease at the tail blend", () => {
  for (const id of family) {
    const def = AIRCRAFT[id], f = def.fuselage;
    useShapes(def);
    const hull = fuselageGeometry(f);
    const p = hull.getAttribute("position");
    const seg: number = hull.userData.radialSegments;
    const tailStart = modelX(f.lengthM, 26);
    const keel: number[] = [], halfWidth: number[] = [];
    for (let i = 0; i < p.count; i += seg + 1) {
      const x = p.getX(i);
      if (x >= 4.25 && x <= 5.55) keel.push(p.getY(i + seg * 3 / 4));
      if (x >= tailStart && x <= tailStart + 4) halfWidth.push(p.getZ(i));
    }
    assert.ok(keel.length >= 10 && halfWidth.length >= 15, id);
    assert.ok(Math.max(...keel) - Math.min(...keel) < .005, id + " keel above nose wheel");
    for (let i = 1; i < halfWidth.length; i++) {
      assert.ok(halfWidth[i] <= halfWidth[i - 1] + .0001, id + " tail bulge");
      if (i > 1) assert.ok(Math.abs(halfWidth[i] - 2*halfWidth[i-1] + halfWidth[i-2]) < .007,
        id + " tail tangent discontinuity");
    }
    hull.dispose();
  }
});

test("A320neo: six planar panes with shared pillars and sealed surrounds on the actual nose mesh", () => {
  const def = AIRCRAFT.a320neo, f = def.fuselage;
  useShapes(def);
  const panels = cockpitHullFacets(f);
  assert.equal(panels.length, 3);
  for (let i = 0; i < 2; i++) {
    for (const [x, y] of panels[i].polygon.slice(2, 4))
      assert.ok(Math.abs(facetWidth(panels[i], x, y) - facetWidth(panels[i+1], x, y)) < 1e-8);
  }
  const geo = fuselageGeometry(f);
  const p = geo.getAttribute("position"), index = geo.getIndex()!;
  const nose: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const j = index.getX(i);
    if (p.getX(j) < 3.6 && p.getY(j) > 0) nose.push(j, index.getX(i+1), index.getX(i+2));
  }
  geo.setIndex(nose);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({side: THREE.DoubleSide}));
  const ray = new THREE.Raycaster();
  const glazing = cockpitGlazing(f);
  const glass = glazing.filter(g => g.userData.tone === "glass");
  const frames = glazing.filter(g => g.userData.tone === "glassFrame");
  assert.equal(glass.length, 6);
  assert.equal(frames.length, 6);
  for (const [i, pane] of glass.entries()) {
    const pos = pane.getAttribute("position"), n = pane.getAttribute("normal");
    const origin = new THREE.Vector3().fromBufferAttribute(pos, 0);
    const normal = new THREE.Vector3().fromBufferAttribute(n, 0);
    const sign = i < 3 ? 1 : -1;
    assert.ok(sign * normal.z > 0);
    for (let k = 0; k < pos.count; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, k);
      assert.ok(Math.abs(v.clone().sub(origin).dot(normal)) < 1e-5);
      assert.ok(sign * v.z > 0);
      ray.set(v.clone().addScaledVector(normal, .04), normal.clone().negate());
      const gap = ray.intersectObject(mesh)[0]?.distance - .04;
      assert.ok(gap > .001 && gap < .02, `pane ${i} must sit on the nose, gap ${gap}`);
    }
    const rim = frames[i].getAttribute("position");
    let low = Infinity, high = -Infinity;
    for (let k = 0; k < rim.count; k++) {
      const depth = new THREE.Vector3().fromBufferAttribute(rim, k).sub(origin).dot(normal);
      low = Math.min(low, depth);
      high = Math.max(high, depth);
    }
    assert.ok(low < -.02 && high > .002, "rim must extend from inside the hull past the pane");
  }
  for(const g of glazing) g.dispose();
  geo.dispose();
  mesh.material.dispose();
});
