import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh } from "three";
import { TU214_PS90A } from "../src/aircraft/tu214.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { ps90a } from "../web/scene/fleetPs90.ts";
import { ps90aStructures } from "../web/scene/ps90CoreStructure.ts";
import { pylonFor } from "../web/scene/pylonPackages.ts";
import { coreRadiusFor, engineCutaway } from "../web/scene/shapes.ts";

const spec = TU214_PS90A.engine;
for (const lengthK of [.8, 1, 1.2]) test(`PS-90A engine structures fit at axial scale ${lengthK}`, () => {
  const radiusK = .75 + lengthK / 4;
  const length = 4.964 / 1.1 * lengthK;
  const core = coreRadiusFor(spec.fanDiameterM * radiusK / 2, spec.bypassRatio);
  const spinnerX = ps90a.fanFaceX * lengthK - .14 * length;
  const parts = ps90aStructures(length, core, { spinnerX, lengthK, radiusK });
  const mounting = pylonFor("ps90a")!;
  try {
    for (const [label, expected] of [["separator-bypass-struts", 12], ["separator-core-struts", 6], ["rear-bearing-struts", 6]] as const) {
      const component = parts.find(p => p.label === "PS-90A-" + label);
      assert.equal(component?.geometry.userData.componentCount, expected);
    }
    for (const [label, station, radius] of [
      ["separator", mounting.frontMount[0], mounting.frontCaseContact!],
      ["compressor", mounting.middleMount![0], mounting.middleMount![1]],
      ["rear", mounting.rearMount[0], mounting.rearMount[1]],
    ] as const) {
      const flange = parts.find(p => p.label === `PS-90A-${label}-suspension-flange`)!.geometry;
      flange.computeBoundingBox();
      const bounds = flange.boundingBox!;
      const mountX = station * lengthK - spinnerX;
      assert.ok(bounds.min.x < mountX && bounds.max.x > mountX);
      assert.ok(bounds.max.y >= radius * radiusK - 1e-5);
    }
    for (const { geometry, spin } of parts) {
      assert.equal(spin, null);
      const vertices = geometry.getAttribute("position");
      for (let i = 0; i < vertices.count; i++) {
        const station = (vertices.getX(i) + spinnerX) / lengthK;
        const radius = Math.hypot(vertices.getY(i), vertices.getZ(i)) / radiusK;
        assert.ok(station > 1.20 && station < 4.60, geometry.name);
        const outer = station <= 2.55 ? 1.075 : station <= 4.1
          ? 1.08 - (station - 2.55) * (.24 / 1.55)
          : .84 - (station - 4.1) * (.09 / .52);
        assert.ok(radius < outer - .015, geometry.name);
      }
    }
    const gearbox = parts.filter(p => p.label === "PS-90A-lower-accessory-gearbox");
    assert.equal(gearbox.length, 1);
    gearbox[0].geometry.computeBoundingBox();
    assert.ok(gearbox[0].geometry.boundingBox!.max.y < 0);
  } finally {
    for (const { geometry } of parts) geometry.dispose();
  }
});

test("PS-90A preserves 2/13 compressor stages and 2/4 turbine stages in the cutaway", () => {
  const length = 4.964 / 1.1;
  const engine = engineCutaway({
    ...spec.architecture, fanStyle: "ps90a", fanDiameterM: spec.fanDiameterM,
    lengthM: length, bypassRatio: spec.bypassRatio, gearbox: spec.cycle.gearbox,
  });
  try {
    for (const [name, stages, pitchFraction] of [
      ["lp-compressor", 2, .10 / 2], ["hp-compressor", 13, .197 / 13],
      ["hp-turbine-rotor", 2, .075 / 2], ["lp-turbine-rotor", 4, .178 / 4],
    ] as const) {
      const row = engine.find(p => p.geometry.name === name);
      assert.ok(row);
      const vertices = row.geometry.getAttribute("position");
      const stations = Array.from({ length: vertices.count }, (_, i) => vertices.getX(i)).sort((a, b) => a - b);
      let count = 1;
      for (let i = 1; i < stations.length; i++) {
        if (stations[i] - stations[i - 1] > .23 * pitchFraction * length) count++;
      }
      assert.equal(count, stages, name);
    }
  } finally {
    for (const { geometry } of engine) geometry.dispose();
  }
});

test("Tu-214 installs the station-specific PS-90A casings on both sides", () => {
  const model = buildAircraft(TU214_PS90A);
  const engines = model.parts.get("engines")!.group.children.filter(mesh => mesh instanceof Mesh);
  try {
    for (const side of [-1, 1]) {
      const meshes = engines.filter(mesh => mesh.userData.side === side);
      for (const name of ["fan-case", "compressor-case", "hot-section-case", "lower-accessory-gearbox"]) {
        const match = meshes.filter(mesh => mesh.geometry.name === "PS-90A-" + name);
        assert.equal(match.length, 1, name);
        assert.equal(match[0].position.z, side * model.engineFlow.origin.z, name);
      }
      assert.ok(meshes.some(mesh => mesh.geometry.name === "hp-compressor"));
      assert.ok(meshes.some(mesh => mesh.geometry.name === "PS-90A-common-nozzle"));
      assert.ok(!meshes.some(mesh => mesh.userData.tone === "casing" && !mesh.geometry.name));
    }
  } finally {
    model.root.traverse(object => { if (object instanceof Mesh) object.geometry.dispose(); });
  }
});
