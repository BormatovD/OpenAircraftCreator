import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { A320NEO } from "../src/aircraft/a320.ts";
import { a320DeckLiner, a320DeckOverhead } from "../web/scene/a320DeckLiner.ts";
import { fuselageHalfWidthAt } from "../web/scene/shapes.ts";
import { useShapes } from "../web/scene/shapeSet.ts";

// Probe the hardware surface from the center seat. The near edge is always
// toward the windscreen, and the captain's hardware is on the world +Z side.
test("A320neo overhead has an upward slope and left/right variant-specific controls inside the shell", () => {
  useShapes(A320NEO);
  const geometry = a320DeckOverhead();
  const overheadParts = new Set(geometry);
  const { frames, liner, floor } = a320DeckLiner(A320NEO.fuselage);
  const surface = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const allParts = [...geometry, ...frames, ...liner, ...floor];
  const meshes = allParts.map(part => new THREE.Mesh(part, surface));
  try {
    for (const part of geometry) {
      const positions = part.getAttribute("position");
      assert.ok(positions.count > 0);
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const z = positions.getZ(i);
        assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
        assert.ok(x > 2.03 && x < 3.13 && y > .815 && y < 1.24);
        assert.ok(Math.abs(z) < fuselageHalfWidthAt(A320NEO.fuselage, x, y));
      }
    }
    const eye = new THREE.Vector3(3.025, .27, 0);
    const observations = [
      [2.1055, .8441, .139, "cockpitMark"], // Captain-side left landing light paddle.
      [2.1429, .8582, .272, "cockpitMark"], // Captain-side wiper knob.
      [2.1429, .8582, -.272, "cockpitMark"], // First officer-side wiper knob.
      [2.2281, .8825, -.258, "cockpitGrip"], // No. 1 manual engine start switch.
      [2.2245, .8960, -.368, "cockpitSlate"], // Right side of LEAP manual start panel is blank.
      [2.6963, 1.0128, .040, "cockpitGrip"], // Left center-tank transfer switch.
      [2.6963, 1.0128, -.040, "cockpitGrip"], // Right center-tank transfer switch.
      [2.9279, 1.0711, .130, "cockpitGrip"], // Engine 1 fire pushbutton.
      [2.9279, 1.0711, 0, "cockpitGrip"], // APU fire pushbutton.
      [2.9279, 1.0711, -.130, "cockpitGrip"], // Engine 2 fire pushbutton.
    ] as const;
    for (const [x, y, z, tone] of observations) {
      const direction = new THREE.Vector3(x, y, z).sub(eye).normalize();
      const hit = new THREE.Raycaster(eye, direction).intersectObjects(meshes)[0];
      const mesh = hit?.object;
      assert.ok(mesh instanceof THREE.Mesh, `overhead ray intersects at ${x}, ${y}, ${z}`);
      assert.ok(overheadParts.has(mesh.geometry), `overhead visible at ${x}, ${y}, ${z}`);
      assert.equal(mesh.geometry.userData.tone, tone, `overhead at ${x}, ${y}, ${z}`);
    }
  } finally {
    for (const part of allParts) part.dispose();
    surface.dispose();
  }
});
