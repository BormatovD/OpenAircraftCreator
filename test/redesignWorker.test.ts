import assert from "node:assert/strict";
import { test } from "node:test";
import { A320CEO } from "../src/aircraft/a320.ts";
import { contextFor } from "../src/aircraft/contextFor.ts";
import { evaluate } from "../src/evaluate.ts";
import { evaluateConfiguration } from "../src/integration/configuration.ts";
import { layoutFor, withCabinLayout } from "../src/integration/flightcost.ts";
import { applyDefinition } from "../src/levers.ts";
import { defaults, leversFor } from "../web/controls.ts";
import { FLIGHTCOST_TU214_V1 } from "../web/flightCostTu214V1.ts";
import { evaluateRedesignRequest, restoreRedesignResult, type RedesignRequest } from "../web/redesignWorkerProtocol.ts";

const cases = [
  { baseDefinition: A320CEO, aircraftId: "a320ceo", layoutId: "a320-180" },
  { baseDefinition: FLIGHTCOST_TU214_V1, aircraftId: "tu214-ps90a", layoutId: "t214-194" },
];

for (const { baseDefinition, aircraftId, layoutId } of cases) {
  test(`redesign worker preserves the full calculation for ${baseDefinition.id} / ${layoutId}`, () => {
    const layout = layoutFor(aircraftId, layoutId);
    assert.ok(layout);
    const definition = withCabinLayout(baseDefinition, layout);
    const values = { ...defaults(baseDefinition), compositeBox: true, span: 0.6 };
    const request: RedesignRequest = { id: 1, baseDefinition, definition, values };
    const expected = evaluateConfiguration(definition, leversFor(definition, values), "redesign",
      evaluate(baseDefinition, [], contextFor(baseDefinition)));
    const transferred = structuredClone(evaluateRedesignRequest(structuredClone(request)));
    const actual = restoreRedesignResult(transferred, request);

    assert.equal(actual.ev.levers, actual.levers);
    assert.deepEqual(actual.levers.map(({ id, label, rationale }) => ({ id, label, rationale })),
      expected.levers.map(({ id, label, rationale }) => ({ id, label, rationale })));
    assert.deepEqual(applyDefinition(definition, actual.levers), applyDefinition(definition, expected.levers));
    assert.deepEqual({ ...actual, levers: expected.levers, ev: { ...actual.ev, levers: expected.ev.levers } }, expected);
  });
}
