import type { ConstraintResult } from "../../src/constraints.ts";
import type { AircraftDefinition } from "../../src/definition.ts";
import type { Evaluation } from "../../src/evaluate.ts";
import type { evaluateConfiguration } from "../../src/integration/configuration.ts";
import { presetFor } from "../../src/integration/flightcost.ts";
import { changedControls, controlsFor, leverForControl, type Control, type Mode, type Values } from "../controls.ts";

export interface ReportSnapshotInput {
  id: string;
  createdAt: string;
  modelVersion: string;
  aircraftId: string;
  aircraftLabel: string;
  configuration: AircraftDefinition;
  mode: Mode;
  values: Values;
  scenario?: { id: string; title: string };
  missionFeasibility?: { base: boolean; variant: boolean };
  calculation: ReturnType<typeof evaluateConfiguration>;
}

const finite = (value: number): number | null => Number.isFinite(value) ? value : null;

function reportCase(evaluation: Evaluation, feasible = evaluation.missionResult.feasible) {
  const { definition, mission, missionAssumptions, missionResult } = evaluation;
  const { trip, reserves } = missionResult;
  const { mtowKg, mzfwKg, mlwKg } = definition.weights;
  return {
    aircraftLabel: definition.label,
    engine: definition.engine.name,
    layoutId: definition.cabinLayout?.id ?? null,
    layoutLabel: definition.cabinLayout?.label ?? null,
    seats: definition.systems.seats,
    mission: {
      distanceNm: mission.distanceNm,
      requestedPax: evaluation.seats,
      carriedPax: evaluation.seatsCarried,
      massPerPaxKg: mission.massPerPaxKg,
      requestedCargoKg: mission.cargoKg ?? 0,
      carriedCargoKg: evaluation.cargoCarriedKg,
      requestedPayloadKg: evaluation.payloadRequestedKg,
      carriedPayloadKg: evaluation.payloadKg,
      feasible,
      distanceShortfallNm: finite(missionResult.distanceShortfallNm ?? 0),
      reserveShortfallKg: finite(missionResult.reserveShortfallKg),
    },
    metrics: {
      oewKg: finite(evaluation.oewKg),
      mtowKg: finite(mtowKg),
      mzfwKg: finite(mzfwKg),
      mlwKg: finite(mlwKg),
      spanM: finite(evaluation.aero.spanM),
      wingAreaM2: finite(definition.wing.areaM2),
      rangeWithMissionPayloadNm: finite(evaluation.rangeWithMissionPayloadNm),
      tripFuelKg: feasible ? finite(missionResult.tripFuelKg) : null,
      taxiFuelKg: finite(missionAssumptions.taxiFuelKg),
      tripAndTaxiKg: feasible ? finite(missionResult.tripFuelKg + missionAssumptions.taxiFuelKg) : null,
      reservesKg: feasible ? finite(reserves.totalKg) : null,
      fuelPerSeatPer100KmKg: feasible ? finite(evaluation.fuelPerSeatPer100KmKg) : null,
      harnessKg: finite(evaluation.masses.byId.get("electrical.harness")?.kg ?? NaN),
    },
    method: {
      climb: trip.climbSource ?? "energy",
      descent: trip.descentSource ?? "energy",
      holding: reserves.finalReserveSource ?? "physical",
      cruiseSpeedMode: missionAssumptions.cruiseSpeedMode ?? "fixedMach",
      cruiseMach: missionAssumptions.cruiseMach,
      altitudeMode: missionAssumptions.cruiseAltitudeMode,
      cruiseFL: missionAssumptions.cruiseFL,
      stepFLs: [...missionAssumptions.stepFLs],
      speedFallback: trip.lrcFallback || reserves.lrcFallback,
      flightLevelLimited: trip.flightLevelLimited || reserves.flightLevelLimited,
      alternateFL: missionAssumptions.alternateFL,
      alternateDistanceNm: missionAssumptions.alternateDistanceNm,
      contingencyFraction: missionAssumptions.contingencyFraction,
      finalReserveMin: missionAssumptions.finalReserveMin,
      finalReserveMode: missionAssumptions.finalReserveMode ?? "hold",
      fcomClimb: Boolean(missionAssumptions.fcomClimb),
      fcomDescent: Boolean(missionAssumptions.fcomDescent),
      fcomHolding: Boolean(missionAssumptions.fcomHolding),
    },
    constraints: evaluation.constraints.map((constraint): ConstraintResult => ({ ...constraint })),
  };
}

export type ReportCase = ReturnType<typeof reportCase>;
export type ReportMetric = keyof ReportCase["metrics"];

const phaseMethod = (source: string) => source === "fcom" ? "fcom" : "energy";

function comparisonReason(base: ReportCase, variant: ReportCase, converged: boolean): string | null {
  if (!converged) return "Итерации перепроектирования не сошлись.";
  const a = base.mission, b = variant.mission;
  if (!a.feasible || !b.feasible) return "Одна из конфигураций не выполняет расчётную миссию.";
  if (a.carriedPayloadKg !== a.requestedPayloadKg || b.carriedPayloadKg !== b.requestedPayloadKg)
    return "Одна из конфигураций перевозит неполную заданную нагрузку.";
  if (a.distanceNm !== b.distanceNm || a.requestedPax !== b.requestedPax ||
      a.massPerPaxKg !== b.massPerPaxKg || a.requestedCargoKg !== b.requestedCargoKg ||
      a.carriedPayloadKg !== b.carriedPayloadKg)
    return "У базы и варианта различаются дальность или состав коммерческой нагрузки.";
  const m = base.method, n = variant.method;
  if (phaseMethod(m.climb) !== phaseMethod(n.climb) || phaseMethod(m.descent) !== phaseMethod(n.descent) ||
      phaseMethod(m.holding) !== phaseMethod(n.holding) || m.fcomClimb !== n.fcomClimb ||
      m.fcomDescent !== n.fcomDescent || m.fcomHolding !== n.fcomHolding ||
      m.altitudeMode !== n.altitudeMode ||
      (m.altitudeMode === "fixed" ? m.cruiseFL !== n.cruiseFL : m.stepFLs.join(",") !== n.stepFLs.join(",")) ||
      m.alternateFL !== n.alternateFL || m.alternateDistanceNm !== n.alternateDistanceNm ||
      m.contingencyFraction !== n.contingencyFraction || m.finalReserveMin !== n.finalReserveMin ||
      m.finalReserveMode !== n.finalReserveMode || base.metrics.taxiFuelKg !== variant.metrics.taxiFuelKg)
    return "У базы и варианта различаются модель фаз, эшелонирование, руление или правила резервов.";
  return null;
}

function controlText(control: Control, value: Values[string]): string {
  return control.kind === "range" ? control.format(value as number) : value ? "Включён" : "Выключен";
}

/** Сохраняет копию данных последнего принятого расчёта без повторного запуска ядра. */
export function createReportSnapshot(input: ReportSnapshotInput) {
  const { calculation, configuration, values } = input;
  const base = reportCase(calculation.base, input.missionFeasibility?.base);
  const variant = reportCase(calculation.ev, input.missionFeasibility?.variant);
  const appliedLevers = new Set(calculation.levers.map((lever) => lever.id));
  const active = new Set(changedControls(configuration, values).filter(
    (control) => appliedLevers.has(leverForControl(control, values).id),
  ));
  const controls = controlsFor(configuration).map((control) => {
    const baseline = control.base(configuration);
    const value = values[control.id] ?? baseline;
    return {
      id: control.id,
      label: control.label,
      group: control.group,
      baseline,
      value,
      baselineText: controlText(control, baseline),
      valueText: controlText(control, value),
      parts: [...control.parts],
      applied: active.has(control),
      requirementId: control.id === "harness" ? "EWIS-01" : `OAC-${control.id}`,
    };
  });
  const defaultLayoutId = base.layoutId ?? presetFor(input.aircraftId)?.defaultLayoutId;
  const cabinChanged = configuration.systems.seats !== base.seats ||
    (configuration.cabinLayout !== undefined && configuration.cabinLayout.id !== defaultLayoutId);
  const redesign = calculation.redesign ? { ...calculation.redesign } : null;
  const reason = comparisonReason(base, variant, redesign?.converged ?? true);
  return {
    version: 1 as const,
    id: input.id,
    createdAt: input.createdAt,
    modelVersion: input.modelVersion,
    aircraftId: input.aircraftId,
    aircraftLabel: input.aircraftLabel,
    mode: input.mode,
    scenario: input.scenario ? { ...input.scenario } : null,
    controls,
    cabinChanged,
    changes: controls.filter((control) => control.applied),
    base,
    variant,
    missionComparison: { comparable: reason === null, reason },
    redesign,
  };
}

export type ReportSnapshotV1 = ReturnType<typeof createReportSnapshot>;
