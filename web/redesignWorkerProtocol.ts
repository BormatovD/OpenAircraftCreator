import { contextFor } from "../src/aircraft/contextFor.ts";
import type { AircraftDefinition } from "../src/definition.ts";
import { evaluate, type Evaluation } from "../src/evaluate.ts";
import { evaluateConfiguration } from "../src/integration/configuration.ts";
import { leversFor, type Mode, type Values } from "./controls.ts";
import {
  evaluateEvolutionConfiguration, evolutionLeversFor, type EvolutionCase,
  type EvolutionCaseResult, type EvolutionMetrics, type EvolutionMission,
} from "./evolutionCalculation.ts";

export interface RedesignRequest {
  id: number;
  baseDefinition: AircraftDefinition;
  definition: AircraftDefinition;
  values: Values;
  mode?: Mode;
  evolution?: EvolutionMission;
}

export interface EvolutionComparisonRequest {
  kind: "evolution-comparison";
  id: number;
  cases: EvolutionCase[];
  mission: EvolutionMission;
}

export type EvolutionComparisonResponse = { kind: "evolution-comparison"; id: number } &
  ({ results: EvolutionCaseResult[] } | { error: string });

export interface EvolutionComparisonProgress {
  kind: "evolution-progress";
  id: number;
  completed: number;
  total: number;
}

type ConfigurationResult = ReturnType<typeof evaluateConfiguration>;
type RequestResult = ConfigurationResult & {
  evolution?: EvolutionMetrics;
  evolutionControlFeasible?: boolean;
};
type RedesignResultData = Omit<RequestResult, "ev" | "base" | "levers"> & {
  ev: Omit<Evaluation, "levers">;
  base: Omit<Evaluation, "levers">;
};

export type RedesignResponse = { id: number } & ({ result: RedesignResultData } | { error: string });

const baselines = new Map<string, Evaluation>();
let evolutionBaseline: { key: string; evaluation: Evaluation; feasible: boolean } | undefined;

export function evaluateRedesignRequest({ baseDefinition, definition, values, evolution, mode = "redesign" }: RedesignRequest): RedesignResultData {
  const calculated = evolution && evaluateEvolutionConfiguration(definition, values, mode, evolution);
  let baseline: Evaluation;
  if (evolution && calculated) {
    const key = JSON.stringify([definition, mode, evolution]);
    if (evolutionBaseline?.key !== key) {
      const control = calculated.levers.length === 0
        ? calculated
        : evaluateEvolutionConfiguration(definition, {}, mode, evolution);
      evolutionBaseline = { key, evaluation: control.ev, feasible: control.metrics.feasible };
    }
    baseline = evolutionBaseline.evaluation;
  } else {
    const key = JSON.stringify(baseDefinition);
    baseline = baselines.get(key) ?? evaluate(baseDefinition, [], contextFor(baseDefinition));
    baselines.set(key, baseline);
  }
  const { ev, base, ctx, redesign } = calculated
    ? { ...calculated, base: baseline }
    : evaluateConfiguration(definition, leversFor(definition, values), mode, baseline);
  // Definition effects carry functions. The remaining data, including the mass maps, is cloneable.
  const { levers: _activeLevers, ...evaluation } = ev;
  const { levers: _baseLevers, ...reference } = base;
  return {
    ev: evaluation, base: reference, ctx, redesign,
    ...(calculated ? { evolution: calculated.metrics, evolutionControlFeasible: evolutionBaseline?.feasible } : {}),
  };
}

export function restoreRedesignResult(data: RedesignResultData, { definition, values, evolution }: RedesignRequest): RequestResult {
  const levers = evolution ? evolutionLeversFor(definition, values) : leversFor(definition, values);
  return { ...data, ev: { ...data.ev, levers }, base: { ...data.base, levers: [] }, levers };
}
