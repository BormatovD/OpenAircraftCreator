import { contextFor } from "../src/aircraft/contextFor.ts";
import type { AircraftDefinition } from "../src/definition.ts";
import { evaluate, type Evaluation } from "../src/evaluate.ts";
import { evaluateConfiguration } from "../src/integration/configuration.ts";
import { leversFor, type Values } from "./controls.ts";

export interface RedesignRequest {
  id: number;
  baseDefinition: AircraftDefinition;
  definition: AircraftDefinition;
  values: Values;
}

type ConfigurationResult = ReturnType<typeof evaluateConfiguration>;
type RedesignResultData = Omit<ConfigurationResult, "ev" | "base" | "levers"> & {
  ev: Omit<Evaluation, "levers">;
  base: Omit<Evaluation, "levers">;
};

export type RedesignResponse = { id: number } & ({ result: RedesignResultData } | { error: string });

const baselines = new Map<string, Evaluation>();

export function evaluateRedesignRequest({ baseDefinition, definition, values }: RedesignRequest): RedesignResultData {
  const key = JSON.stringify(baseDefinition);
  let baseline = baselines.get(key);
  if (!baseline) {
    baseline = evaluate(baseDefinition, [], contextFor(baseDefinition));
    baselines.set(key, baseline);
  }
  const { ev, base, ctx, redesign } = evaluateConfiguration(definition, leversFor(definition, values), "redesign", baseline);
  // Definition effects carry functions. The remaining data, including the mass maps, is cloneable.
  const { levers: _activeLevers, ...evaluation } = ev;
  const { levers: _baseLevers, ...reference } = base;
  return { ev: evaluation, base: reference, ctx, redesign };
}

export function restoreRedesignResult(data: RedesignResultData, { definition, values }: RedesignRequest): ConfigurationResult {
  const levers = leversFor(definition, values);
  return { ...data, ev: { ...data.ev, levers }, base: { ...data.base, levers: [] }, levers };
}
