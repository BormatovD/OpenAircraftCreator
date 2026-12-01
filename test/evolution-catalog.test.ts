import assert from "node:assert/strict";
import { test } from "node:test";
import { contextFor } from "../src/aircraft/contextFor.ts";
import { cabinRowsFor, layoutFor, seatsInLayout } from "../src/integration/flightcost.ts";
import { AIRCRAFT_CHOICES } from "../web/aircraftCatalog.ts";
import { CONTROLS } from "../web/controls.ts";
import { EVOLUTION_LINES, futureOptionsFor } from "../web/evolutionCatalog.ts";

test("the six lines cover every catalog configuration once and name an applicable modernization base", () => {
  assert.deepEqual(EVOLUTION_LINES.map(line => line.id), ["a319", "a320", "a321", "b737", "b757", "tu214"]);
  const allStages = EVOLUTION_LINES.flatMap(line => line.stages);
  assert.equal(new Set(allStages.map(stage => stage.id)).size, allStages.length);
  assert.deepEqual(allStages.flatMap(stage => stage.aircraftId ? [stage.aircraftId] : []).sort(), Object.keys(AIRCRAFT_CHOICES).sort());
  for (const line of EVOLUTION_LINES) {
    assert.equal(line.stages.filter(stage => stage.kind === "future").length, 1);
    assert.ok(line.stages.some(stage => stage.kind === "archive" && stage.sources.some(source => source.url)));
    assert.ok(line.baselineIds.includes(line.defaultBaselineId));
    for (const id of line.baselineIds) {
      assert.ok(line.stages.some(stage => stage.aircraftId === id));
      assert.equal(futureOptionsFor(id).find(option => option.id === "harness")?.leverValue, 10);
    }
    for (const stage of line.stages) {
      assert.ok(stage.sources.length > 0);
      if (stage.kind !== "catalog") continue;
      const config = stage.configuration!;
      const { definition: def, type } = AIRCRAFT_CHOICES[stage.aircraftId!];
      assert.equal(type, line.id);
      assert.equal(config.seats, def.systems.seats);
      assert.equal(config.fuelL, def.systems.fuelVolumeL);
      assert.deepEqual([config.mtowKg, config.mlwKg, config.mzfwKg], [def.weights.mtowKg, def.weights.mlwKg, def.weights.mzfwKg]);
      const layout = config.layoutId ? layoutFor(def.id, config.layoutId) ?? def.cabinLayout : undefined;
      if (config.layoutId) assert.equal(layout?.id, config.layoutId);
      assert.equal(layout ? seatsInLayout(layout) : cabinRowsFor(def).reduce((sum, row) => sum + row.seats, 0), config.seats);
    }
  }
});

test("comparison gates preserve catalog access without publishing unresolved historical deltas", () => {
  for (const line of EVOLUTION_LINES) {
    const stages = new Map(line.stages.map(stage => [stage.id, stage]));
    for (const comparison of line.comparisons) {
      const from = stages.get(comparison.fromStageId)!;
      const to = stages.get(comparison.toStageId)!;
      assert.ok(from && to);
      if (comparison.status === "model-comparison") {
        assert.equal(from.kind, "catalog");
        assert.equal(to.kind, "catalog");
        if (line.id !== "b737") assert.equal(from.configuration?.layoutId, to.configuration?.layoutId);
      }
      if (comparison.status === "parallel") {
        assert.equal(from.relationship, "parallel");
        assert.equal(to.relationship, "parallel");
      }
    }
  }
  const a320 = EVOLUTION_LINES.find(line => line.id === "a320")!;
  const sharklet = a320.stages.find(stage => stage.id === "a320ceo-sharklet")!;
  assert.equal(sharklet.aircraftId, undefined);
  assert.equal(a320.comparisons.find(comparison => comparison.toStageId === sharklet.id)?.status, "withheld");
});

test("the 737 evolution path exposes two evidenced comparisons with documented configurations", () => {
  const b737 = EVOLUTION_LINES.find(line => line.id === "b737")!;
  const path = b737.comparisonPath!;
  assert.deepEqual(path.stageIds, ["b737-300", "b737-800", "b737-8"]);
  assert.match(path.resultNote, /Резервы/);
  const stages = path.stageIds.map(id => b737.stages.find(stage => stage.id === id)!);
  assert.deepEqual(stages.map(stage => stage.configuration?.layoutId), ["b733-128", "b738-162", "b38m-178"]);
  assert.deepEqual(stages.map(stage => stage.provenance.status), ["matched", "matched", "exploratory"]);
  const classic = AIRCRAFT_CHOICES["b737-300"].definition;
  assert.equal(classic.engine.name, "CFM56-3B2");
  assert.deepEqual(
    [classic.weights.mtowKg, classic.weights.mlwKg, classic.weights.mzfwKg, classic.weights.maxPayloadKg],
    [62142, 51710, 48308, 15404],
  );
  assert.equal(classic.systems.fuelTanks, 4);
  assert.equal(classic.systems.fuelVolumeL, 21964);
  assert.equal(classic.systems.fuelVolumeL * contextFor(classic).fuelDensityKgL, 17636);
  const ng = AIRCRAFT_CHOICES["b737-800"].definition;
  assert.equal(ng.systems.fuelVolumeL * contextFor(ng).fuelDensityKgL, 20897);
  for (let i = 1; i < stages.length; i++) {
    assert.ok(b737.comparisons.some(pair => pair.fromStageId === stages[i - 1].id &&
      pair.toStageId === stages[i].id && pair.status === "model-comparison"));
  }
});

test("modernization assumptions map to implemented controls with valid values", () => {
  const bases = EVOLUTION_LINES.flatMap(line => line.baselineIds);
  assert.deepEqual(bases.filter(id => futureOptionsFor(id).some(option => option.id === "compositeBox")), ["a320neo"]);
  for (const id of bases) {
    for (const option of futureOptionsFor(id)) {
      const control = CONTROLS.find(control => control.id === option.id)!;
      assert.ok(control);
      assert.ok(control.appliesTo?.(AIRCRAFT_CHOICES[id].definition) ?? true);
      assert.ok(option.assumptions.length > 0);
      if (control.kind === "range") {
        assert.ok(typeof option.leverValue === "number");
        assert.ok(option.min! >= control.min && option.max! <= control.max);
        assert.equal(option.step, control.step);
        assert.ok(option.leverValue >= option.min! && option.leverValue <= option.max!);
      } else {
        assert.equal(typeof option.leverValue, "boolean");
      }
    }
  }
});
