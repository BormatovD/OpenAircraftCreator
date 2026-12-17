import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { leap1aFan } from "../web/scene/leapFan.ts";

test("LEAP-1A fan has eighteen regularly spaced titanium edges and swept blade tips around the established plane", () => {
  for (const scale of [.82, 1, 1.16]) {
    const radius = .99 * scale;
    const length = 3.55 * scale;
    const parts = leap1aFan(radius, length, 18);
    const geometry = (finish: string) => parts.find(part => part.geometry.userData.leapFinish === finish)!.geometry;
    const edge = geometry("titanium").getAttribute("position");
    let upstream = Infinity;
    for (let i = 0; i < edge.count; i++) upstream = Math.min(upstream, edge.getX(i));
    const roots: number[] = [];
    for (let i = 0; i < edge.count; i++) {
      if (Math.abs(edge.getX(i) - upstream) < 1e-6) roots.push(Math.atan2(edge.getZ(i), edge.getY(i)));
    }
    assert.equal(roots.length, 18);
    const pitch = Math.PI / 9;
    roots.sort((a, b) => a - b);
    for (let i = 1; i < roots.length; i++) assert.ok(Math.abs(roots[i] - roots[i - 1] - pitch) < 1e-6);

    const centre = .14 * length;
    for (const finish of ["composite", "titanium"]) {
      const positions = geometry(finish).getAttribute("position");
      let outerRadius = 0;
      for (let i = 0; i < positions.count; i++) {
        const r = Math.hypot(positions.getY(i), positions.getZ(i));
        outerRadius = Math.max(outerRadius, r);
        if (r > .97 * radius) assert.ok(Math.abs(positions.getX(i) - centre) < .082 * radius);
      }
      assert.ok(Math.abs(outerRadius - .992 * radius) < 1e-6);
    }

    assert.equal(parts.every(part => part.spin === "lp"), true);
    assert.deepEqual(parts.map(part => part.offset.x), [-1.6, -1.6, -1.2, -1.2, -1.2]);
    for (const part of parts) part.geometry.dispose();
  }
});

test("LEAP-1A spinner has a clockwise tapered paint stroke that follows its rounded nose", () => {
  const radius = .99;
  const parts = leap1aFan(radius, 3.55, 18);
  const spinner = parts.find(part => part.geometry.userData.leapFinish === "spinner")!;
  const spiral = parts.find(part => part.geometry.userData.leapFinish === "spiral")!;
  assert.equal(spiral.offset.x, spinner.offset.x);
  const material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.Mesh(spinner.geometry, material);
  const raycaster = new THREE.Raycaster();
  const direction = new THREE.Vector3(1, 0, 0);
  const origin = new THREE.Vector3();
  const p = spiral.geometry.getAttribute("position");
  let previousY = 0, previousZ = 0;
  let maxRadius = 0;
  for (let i = 0; i < p.count; i += 2) {
    const y = (p.getY(i) + p.getY(i + 1)) / 2;
    const z = (p.getZ(i) + p.getZ(i + 1)) / 2;
    assert.ok(previousY * z - previousZ * y >= 0);
    previousY = y;
    previousZ = z;
    for (const j of [i, i + 1]) {
      origin.set(-.05, p.getY(j), p.getZ(j));
      raycaster.set(origin, direction);
      const hit = raycaster.intersectObject(mesh)[0];
      assert.ok(hit, "Paint lies above the spinner surface");
      const paintGap = hit.point.x - p.getX(j);
      assert.ok(paintGap > 0 && paintGap < .003);
      maxRadius = Math.max(maxRadius, Math.hypot(p.getY(j), p.getZ(j)));
    }
  }
  assert.ok(maxRadius > .33 * .25 * radius && maxRadius < .42 * .25 * radius);
  assert.ok(previousY < 0 && Math.abs(previousZ) < 1e-6);
  material.dispose();
  for (const part of parts) part.geometry.dispose();
});
