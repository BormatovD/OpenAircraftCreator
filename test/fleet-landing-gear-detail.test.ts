import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { mainLandingGear, noseLandingGear } from "../web/scene/landingGear.ts";
import { applyGearBayPose, gearLegTravel } from "../web/scene/gearBay.ts";
import { useShapes } from "../web/scene/shapeSet.ts";

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-5, `${a} vs ${b}`);
const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function meshAt(g: THREE.BufferGeometry, up: number) {
  const mesh = new THREE.Mesh(g);
  const { basePos, retract, gearProfile } = g.userData;
  mesh.position.copy(basePos);
  mesh.rotation[retract.axis as "x" | "z"] = retract.angle * gearLegTravel(gearProfile, up);
  applyGearBayPose(mesh, up, 1);
  mesh.updateMatrix();
  return mesh;
}

for (const id of ["b737-300", "b737-800", "b737-8", "b757-200-rb", "b757-200-pw", "tu214-ps90a"] as const) {
  test(`${id}: hydraulic hardware, wheel brakes and bogie follow their own assemblies`, () => {
    const shape = useShapes(AIRCRAFT[id]), gear = shape.gear;
    const tandem = shape.id !== "b737";
    const pivot = p(gear.noseX + gear.wheelbaseM, -.21, gear.mainZ);
    const main = mainLandingGear(gear, 1, pivot, shape.groundY, -.24, tandem, shape.id);
    const nose = noseLandingGear(gear, shape.groundY, shape.id);
    for (const [parts, strutName] of [[main, "main-strut"], [nose, "nose-strut"]] as const) {
      const byName = (name: string) => parts.filter(g => g.name === name);
      const strut = byName(strutName)[0];
      const lines = [...byName("strut-hydraulic-lines"), ...byName("strut-hose-fittings")];
      assert.equal(lines.length, 2);
      for (const line of lines) {
        const points = line.getAttribute("position");
        assert.ok(points.count > 250 && points.array.every(Number.isFinite));
        for (const up of [0, .19, .45, .72, 1]) {
          assert.deepEqual(meshAt(line, up).matrix.elements, meshAt(strut, up).matrix.elements);
        }
      }
      const tyres = byName("tyre"), brakes = byName("wheel-brake");
      assert.equal(brakes.length, strutName === "main-strut" ? tyres.length : 0);
      for (let i = 0; i < brakes.length; i++) {
        const tyre = tyres[i], brake = brakes[i];
        tyre.computeBoundingBox();
        brake.computeBoundingBox();
        assert.ok(tyre.boundingBox!.containsBox(brake.boundingBox!), "brake envelope stays within the wheel width");
        for (const up of [0, .19, .45, .72, 1]) {
          assert.deepEqual(meshAt(brake, up).matrix.elements, meshAt(tyre, up).matrix.elements);
        }
      }
      const bogie = byName("bogie-beam")[0], bogieLines = byName("bogie-brake-lines");
      assert.equal(bogieLines.length, strutName === "main-strut" && tandem ? 1 : 0);
      for (const line of bogieLines) {
        const axle = byName("axle")[0];
        for (const up of [0, .39, 1]) {
          assert.deepEqual(meshAt(line, up).matrix.elements, meshAt(bogie, up).matrix.elements);
          assert.deepEqual(meshAt(line, up).matrix.elements, meshAt(axle, up).matrix.elements);
        }
      }
      const axleSpacing = gear.axleSpacingM;
      if (bogie && axleSpacing) {
        const axles = byName("axle").map(g => {
          g.computeBoundingBox();
          return g.boundingBox!.getCenter(new THREE.Vector3()).x;
        });
        near(axles[1] - axles[0], axleSpacing);
      }
    }
  });
}
