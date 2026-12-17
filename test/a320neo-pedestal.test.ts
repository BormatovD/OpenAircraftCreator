import assert from "node:assert/strict";
import { test } from "node:test";
import { a320CenterPedestal } from "../web/scene/a320CenterPedestal.ts";

test("A320neo: unpowered displays and classical pedestal panel order", () => {
  const parts = a320CenterPedestal(true);
  const legacy = a320CenterPedestal();
  try {
    function locations(name: string) {
      return parts.filter(part => part.name === name).map(part => {
        part.computeBoundingBox();
        assert.ok(part.boundingBox && !part.boundingBox.isEmpty());
        return part.boundingBox.min.clone().lerp(part.boundingBox.max, .5);
      });
    }

    assert.equal(locations("Line select").length, 24);
    assert.equal(locations("Slew").length, 8);
    assert.equal(locations("BRT").length, 2);
    assert.equal(locations("DIM").length, 2);
    assert.equal(locations("OVFY").length, 2);
    assert.equal(locations("MCDU display").length, 2);
    assert.equal(locations("RMP display").length, 4);
    for (const part of parts.filter(part => part.name.endsWith(" display"))) {
      assert.equal(part.userData.tone, "cockpitGrip");
      assert.equal(part.hasAttribute("color"), false);
    }
    assert.ok(!legacy.some(part => part.name === "Line select"));

    const at = (name: string) => {
      const entries = locations(name);
      assert.ok(entries.length > 0, name);
      return entries[0];
    };
    for (const sequence of [
      ["Switching", "ECAM control", "Thrust quadrant", "Engine masters", "Rudder trim", "Parking brake", "Gravity gear extension"],
      ["MCDU", "RMP", "ACP", "Weather radar", "SPEED BRAKE", "Cockpit door"],
      ["MCDU", "RMP", "ACP", "ATC/TCAS", "FLAPS", "Printer"],
    ]) {
      for (let i = 1; i < sequence.length; i++) {
        assert.ok(at(sequence[i - 1]).x < at(sequence[i]).x, sequence[i]);
      }
    }
    for (const name of ["Weather radar", "SPEED BRAKE lever", "Cockpit door"]) {
      assert.ok(at(name).z > 0, name);
    }
    for (const name of ["ATC/TCAS", "FLAPS lever", "Printer"]) {
      assert.ok(at(name).z < 0, name);
    }
  } finally {
    for (const part of [...parts, ...legacy]) part.dispose();
  }
});
