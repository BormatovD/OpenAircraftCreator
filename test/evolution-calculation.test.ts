import assert from "node:assert/strict";
import { test } from "node:test";
import { A320CEO, A320NEO } from "../src/aircraft/a320.ts";
import { B737_300 } from "../src/aircraft/b737.ts";
import { B737_800 } from "../src/aircraft/b737ng.ts";
import { B737_8 } from "../src/aircraft/b737max.ts";
import { contextFor } from "../src/aircraft/contextFor.ts";
import { layoutFor, withCabinLayout } from "../src/integration/flightcost.ts";
import { defaults } from "../web/controls.ts";
import { futureOptionsFor } from "../web/evolutionCatalog.ts";
import {
  A320_EVOLUTION_MISSION, DEFAULT_EVOLUTION_MISSION, EVOLUTION_POLICY, evaluateEvolutionComparison, evaluateEvolutionConfiguration,
} from "../web/evolutionCalculation.ts";
import { evaluateRedesignRequest, restoreRedesignResult } from "../web/redesignWorkerProtocol.ts";

test("evolution uses a common explicit physical mission without changing the catalog context", () => {
  const mission = { ...DEFAULT_EVOLUTION_MISSION, passengers: 120, cargoKg: 900, cruiseMach: 0.77 };
  const reference = contextFor(A320CEO).assumptions;
  for (const definition of [A320CEO, B737_8]) {
    const values = { ...defaults(definition), mach: 0.83, lrc: true };
    const { ev, metrics } = evaluateEvolutionConfiguration(definition, values, "fixed", mission);
    assert.equal(ev.missionAssumptions.cruiseAltitudeMode, "fixed");
    assert.equal(ev.missionAssumptions.cruiseFL, EVOLUTION_POLICY.cruiseFL);
    assert.equal(ev.missionAssumptions.cruiseMach, mission.cruiseMach);
    assert.equal(ev.missionAssumptions.cruiseSpeedMode, "fixedMach");
    assert.equal(ev.missionAssumptions.fcomClimb, undefined);
    assert.equal(ev.missionAssumptions.fcomDescent, undefined);
    assert.equal(ev.missionAssumptions.fcomHolding, undefined);
    assert.equal(ev.missionResult.reserves.finalReserveSource, "physical");
    assert.equal(ev.missionResult.trip.initialMach, mission.cruiseMach);
    assert.equal(metrics.requestedPayloadKg, 12900);
    assert.equal(metrics.carriedPayloadKg, 12900);
    assert.equal(metrics.requestedDistanceNm, mission.distanceNm);
    assert.ok(metrics.feasible);
    assert.equal(metrics.taxiFuelKg, 200);
    assert.equal(metrics.contingencyFuelKg, 0.05 * metrics.tripFuelKg);
    assert.ok(Math.abs(metrics.takeoffMassKg - metrics.tripFuelKg - metrics.landingMassKg) < 1e-5);
    const allocatedFuelKg = metrics.tripFuelKg + metrics.contingencyFuelKg + metrics.alternateFuelKg + metrics.finalReserveFuelKg + metrics.taxiFuelKg;
    assert.ok(Math.abs(metrics.blockFuelKg - allocatedFuelKg) < 0.5);
  }
  assert.equal(contextFor(A320CEO).assumptions, reference);
});

test("evolution exposes cabin, MZFW and MLW limits and withholds per-passenger fuel for an infeasible mission", () => {
  const overloaded = evaluateEvolutionConfiguration(A320CEO, {}, "fixed", {
    ...DEFAULT_EVOLUTION_MISSION, passengers: 250, cargoKg: 30000,
  }).metrics;
  assert.equal(overloaded.requestedPassengers, 250);
  assert.ok(overloaded.carriedPassengers <= overloaded.cabinSeats);
  assert.ok(overloaded.carriedPayloadKg < overloaded.requestedPayloadKg);
  for (const id of ["cabin-seats", "mzfw"]) {
    assert.equal(overloaded.constraints.find(constraint => constraint.id === id)?.status, "violation");
  }
  assert.equal(overloaded.feasible, false);
  assert.equal(overloaded.fuelPerPassengerPer100KmKg, undefined);

  const definition = { ...A320CEO, weights: { ...A320CEO.weights, mlwKg: 50000 } };
  const landingLimited = evaluateEvolutionConfiguration(definition, {}, "fixed", DEFAULT_EVOLUTION_MISSION).metrics;
  assert.ok(landingLimited.landingMassKg > landingLimited.mlwKg);
  assert.equal(landingLimited.constraints.find(constraint => constraint.id === "mission-mlw")?.status, "violation");
  assert.equal(landingLimited.feasible, false);
});

test("evolution batch keeps case order, transfers consistent values and validates the mission", () => {
  const mission = { ...DEFAULT_EVOLUTION_MISSION, passengers: 120 };
  const cases = [A320CEO, A320NEO].map(definition => ({
    key: definition.id, definition, mode: "fixed" as const, values: defaults(definition),
  }));
  const progress: [number, number][] = [];
  const results = structuredClone(evaluateEvolutionComparison(cases, mission, (completed, total) => progress.push([completed, total])));
  assert.deepEqual(progress, [[1, 2], [2, 2]]);
  assert.deepEqual(results.map(result => result.key), cases.map(entry => entry.key));
  assert.ok(results.every(result => "metrics" in result && result.metrics.feasible));
  assert.throws(() => evaluateEvolutionComparison(cases, { ...mission, cruiseMach: NaN }), RangeError);

  const [selected] = cases;
  const request = { ...selected, id: 5, baseDefinition: A320NEO, evolution: mission };
  const restored = restoreRedesignResult(structuredClone(evaluateRedesignRequest(request)), request);
  assert.deepEqual(restored.evolution, "metrics" in results[0] && results[0].metrics);
  assert.equal(restored.ev.mission.distanceNm, mission.distanceNm);
  assert.equal(restored.base.missionAssumptions.cruiseMach, mission.cruiseMach);
  assert.deepEqual(restored.ev, restored.base);
});

test("evolution resizing observes MLW without changing its baseline ratio", () => {
  const mission = DEFAULT_EVOLUTION_MISSION;
  const definition = A320CEO;
  const zero = { key: "zero", mode: "redesign" as const, definition, values: defaults(definition) };
  const [reference, neutral] = evaluateEvolutionComparison([zero, { ...zero, key: "neutral" }], mission);
  assert.ok("metrics" in reference, "Baseline redesign calculation failed");
  assert.ok("metrics" in neutral, "Neutral redesign calculation failed");
  assert.deepEqual(reference.metrics, neutral.metrics);
  const { feasible, convergence, landingMassKg, mlwKg, mtowKg, constraints } = reference.metrics;
  assert.equal(feasible, true);
  assert.equal(convergence?.converged, true);
  assert.ok(landingMassKg <= mlwKg && mlwKg - landingMassKg < 0.02);
  assert.equal(constraints.find(constraint => constraint.id === "mission-mlw")?.status, "ok");
  assert.ok(Math.abs(mlwKg / mtowKg - definition.weights.mlwKg / definition.weights.mtowKg) < 1e-12);

  const request = { ...zero, id: 6, baseDefinition: A320NEO, evolution: mission };
  const restored = restoreRedesignResult(structuredClone(evaluateRedesignRequest(request)), request);
  assert.deepEqual(restored.evolution, reference.metrics);
  assert.deepEqual(restored.ev, restored.base);
});

test("the A320 pilot carries the full common mission and separates both levers from their combined effect", () => {
  const ceo = withCabinLayout(A320CEO, layoutFor(A320CEO.id, "a320-180")!);
  const neo = withCabinLayout(A320NEO, layoutFor(A320NEO.id, "a320-180")!);
  const [harness, composite] = futureOptionsFor(neo.id);
  const harnessValues = { [harness.id]: harness.leverValue };
  const compositeValues = { [composite.id]: composite.leverValue };
  const cases = [
    { key: "ceo", definition: ceo, values: {} },
    { key: "neo", definition: neo, values: {} },
    { key: "harness", definition: neo, values: harnessValues },
    { key: "composite", definition: neo, values: compositeValues },
    { key: "combined", definition: neo, values: { ...harnessValues, ...compositeValues } },
  ].map(entry => ({ ...entry, mode: "fixed" as const }));
  const [ceoFuel, neoFuel, harnessFuel, compositeFuel, combinedFuel] = evaluateEvolutionComparison(cases, A320_EVOLUTION_MISSION).map(result => {
    assert.ok("metrics" in result, result.key);
    const m = result.metrics;
    assert.equal(m.feasible, true, result.key);
    assert.equal(m.carriedPassengers, 180);
    assert.equal(m.carriedPayloadKg, 17100);
    assert.equal(m.requestedDistanceNm, 810);
    return m.tripFuelKg;
  });
  assert.ok(neoFuel < ceoFuel);
  assert.ok(harnessFuel < neoFuel && compositeFuel < neoFuel);
  assert.ok(combinedFuel < harnessFuel && combinedFuel < compositeFuel);
});

test("the documented 737 variants fly the same mission and expose a shared cabin limit", () => {
  const models = [
    { definition: B737_300, layoutId: "b733-128" },
    { definition: B737_800, layoutId: "b738-162" },
    { definition: B737_8, layoutId: "b38m-178" },
  ];
  const cases = models.map(({ definition, layoutId }) => {
    const layout = layoutFor(definition.id, layoutId) ?? definition.cabinLayout;
    assert.equal(layout?.id, layoutId);
    return { key: definition.id, definition: withCabinLayout(definition, layout!), values: {}, mode: "fixed" as const };
  });
  const result = evaluateEvolutionComparison(cases, DEFAULT_EVOLUTION_MISSION);
  for (const row of result) {
    assert.ok("metrics" in row, row.key);
    assert.equal(row.metrics.feasible, true, row.key);
    assert.equal(row.metrics.carriedPassengers, DEFAULT_EVOLUTION_MISSION.passengers);
    assert.equal(row.metrics.carriedPayloadKg, 12000);
    assert.equal(row.metrics.requestedDistanceNm, DEFAULT_EVOLUTION_MISSION.distanceNm);
    assert.ok(row.metrics.tripFuelKg > 0);
  }
  const overloaded = evaluateEvolutionComparison(cases, { ...DEFAULT_EVOLUTION_MISSION, passengers: 129 });
  assert.ok(overloaded.every(row => "metrics" in row));
  assert.deepEqual(overloaded.map(row => row.metrics.feasible), [false, true, true]);
  assert.equal(overloaded[0].metrics.constraints.find(check => check.id === "cabin-seats")?.status, "violation");
  assert.equal(overloaded[0].metrics.fuelPerPassengerPer100KmKg, undefined);
});
