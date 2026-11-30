import { contextFor } from "../aircraft/contextFor.ts";
import type { AircraftDefinition } from "../definition.ts";
import { DEFAULT_MISSION, assumptionsForDesign, evaluate, evaluateResolved, validatedMissionSeats, withoutFcomPhases, type Evaluation } from "../evaluate.ts";
import { applyDefinition, type Lever } from "../levers.ts";
import { designMissionOf, redesign } from "../redesign.ts";

const physicalBaselines = new WeakMap<Evaluation, Evaluation>();

/** Сравниваем изменение проекта при одном методе расчёта набора, снижения и резервов. */
export function evaluateConfiguration(def: AircraftDefinition, levers: Lever[], mode: "fixed" | "redesign", base: Evaluation) {
  const ctx = contextFor(def);
  const applied = applyDefinition(def, levers);
  const fixed = mode === "fixed" ? evaluateResolved(applied, levers, ctx) : undefined;
  // Для постановки задачи пересинтеза нужны только метод расчёта и число мест.
  const assumptions = fixed?.missionAssumptions ?? assumptionsForDesign(applied, ctx, levers);
  const seats = fixed?.seats ?? validatedMissionSeats(applied);
  if (base.missionAssumptions.fcomClimb && !assumptions.fcomClimb) {
    let physical = physicalBaselines.get(base);
    if (!physical) {
      const baseCtx = contextFor(base.definition);
      physical = evaluate(base.definition, [], { ...baseCtx, assumptions: withoutFcomPhases(base.missionAssumptions) });
      physicalBaselines.set(base, physical);
    }
    base = physical;
  }
  if (fixed) return { ev: fixed, base, levers, ctx };
  const mission = { ...designMissionOf(base), payloadKg: seats * DEFAULT_MISSION.massPerPaxKg };
  const rs = redesign(def, levers, ctx, mission);
  return { ev: rs.evaluation, base, levers, ctx,
    redesign: { converged: rs.converged, iterations: rs.iterations, designRangeNm: mission.rangeNm } };
}
