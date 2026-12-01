import { contextFor } from "../src/aircraft/contextFor.ts";
import type { ConstraintResult } from "../src/constraints.ts";
import type { AircraftDefinition } from "../src/definition.ts";
import { evaluateResolved, type EvalContext, type Evaluation } from "../src/evaluate.ts";
import { applyDefinition } from "../src/levers.ts";
import { DEFAULT_ASSUMPTIONS } from "../src/mission.ts";
import { redesign } from "../src/redesign.ts";
import { defaults, leversFor, type Mode, type Values } from "./controls.ts";

export interface EvolutionMission {
  distanceNm: number;
  passengers: number;
  massPerPaxKg: number;
  cargoKg: number;
  cruiseMach: number;
}

export const DEFAULT_EVOLUTION_MISSION: Readonly<EvolutionMission> = Object.freeze({
  distanceNm: 1000, passengers: 120, massPerPaxKg: 100, cargoKg: 0, cruiseMach: 0.78,
});

export const A320_EVOLUTION_MISSION: Readonly<EvolutionMission> = Object.freeze({
  ...DEFAULT_EVOLUTION_MISSION, distanceNm: 810, passengers: 180, massPerPaxKg: 95,
});

export const EVOLUTION_POLICY = Object.freeze({
  cruiseFL: 300,
  alternateFL: 250,
  taxiFuelKg: 200,
  contingencyFraction: 0.05,
  alternateDistanceNm: 200,
  finalReserveMin: 30,
});

export interface EvolutionCase {
  key: string;
  definition: AircraftDefinition;
  values: Values;
  mode: Mode;
}

export interface EvolutionMetrics {
  requestedDistanceNm: number;
  achievedDistanceNm: number;
  requestedPassengers: number;
  carriedPassengers: number;
  cabinSeats: number;
  requestedPayloadKg: number;
  carriedPayloadKg: number;
  carriedCargoKg: number;
  oewKg: number;
  zeroFuelMassKg: number;
  takeoffMassKg: number;
  landingMassKg: number;
  mtowKg: number;
  mlwKg: number;
  mzfwKg: number;
  tripFuelKg: number;
  taxiFuelKg: number;
  contingencyFuelKg: number;
  alternateFuelKg: number;
  finalReserveFuelKg: number;
  blockFuelKg: number;
  fuelPerPassengerPer100KmKg?: number;
  feasible: boolean;
  constraints: ConstraintResult[];
  convergence?: { converged: boolean; iterations: number };
}

export type EvolutionCaseResult = { key: string } & (
  { metrics: EvolutionMetrics } | { error: string }
);

function validateEvolutionMission(mission: EvolutionMission): void {
  if (!Number.isFinite(mission.distanceNm) || mission.distanceNm <= 0 ||
      !Number.isSafeInteger(mission.passengers) || mission.passengers < 0 ||
      !Number.isFinite(mission.massPerPaxKg) || mission.massPerPaxKg <= 0 ||
      !Number.isFinite(mission.cargoKg) || mission.cargoKg < 0 ||
      !Number.isFinite(mission.passengers * mission.massPerPaxKg + mission.cargoKg) ||
      !Number.isFinite(mission.cruiseMach) || mission.cruiseMach < 0.70 || mission.cruiseMach > 0.84) {
    throw new RangeError("Проверьте дальность, число пассажиров, массы и число Маха (0,70–0,84).");
  }
}

/** Мах и профиль входят в постановку миссии и одинаковы для всех конфигураций. */
export function evolutionLeversFor(definition: AircraftDefinition, values: Values) {
  return leversFor(definition, { ...defaults(definition), ...values })
    .filter(lever => !lever.effects.some(effect => effect.kind === "mission"));
}

function evolutionContext(definition: AircraftDefinition, mission: EvolutionMission): EvalContext {
  return {
    ...contextFor(definition),
    assumptions: {
      ...DEFAULT_ASSUMPTIONS,
      ...EVOLUTION_POLICY,
      cruiseSpeedMode: "fixedMach",
      cruiseAltitudeMode: "fixed",
      finalReserveMode: "hold",
      cruiseMach: mission.cruiseMach,
    },
  };
}

const TOLERANCE_KG = 0.02;

function massLimit(id: string, label: string, actual: number, limit: number, message: string): ConstraintResult {
  const status = actual <= limit + TOLERANCE_KG ? "ok" : "violation";
  return {
    id, label, status, kind: "mission",
    value: `${actual.toFixed(1)} кг`, limit: `≤ ${limit.toFixed(1)} кг`,
    message: status === "ok" ? "В пределах ограничения" : message,
  };
}

function evaluateMetrics(raw: Evaluation, mission: EvolutionMission, convergence?: EvolutionMetrics["convergence"]): EvolutionMetrics {
  const { weights, systems } = raw.definition;
  const { missionResult } = raw;
  const { reserves, trip } = missionResult;
  const requestedPayloadKg = mission.passengers * mission.massPerPaxKg + mission.cargoKg;
  const zeroFuelMassKg = raw.oewKg + raw.payloadKg;
  const takeoffMassKg = zeroFuelMassKg + raw.missionFuelKg;
  const constraints = raw.constraints.map((constraint): ConstraintResult => {
    if (constraint.id === "mzfw" && requestedPayloadKg > raw.maxPayloadKg + 1e-6) {
      return { ...constraint, status: "violation", value: "нагрузка превышает предел",
        message: "Запрошенная коммерческая нагрузка превышает предел MZFW или предел коммерческой нагрузки типа." };
    }
    // Условные пороги потолка и длины полосы при MTOW остаются в диагностике;
    // выполнимость рейса определяется заданным эшелоном и его фактическими массами.
    if (constraint.status === "violation" && (constraint.id === "thrust-ceiling" || constraint.id === "takeoff-field")) {
      return { ...constraint, status: "warning" };
    }
    return constraint;
  });
  constraints.push(
    {
      id: "cabin-seats", label: "Места в выбранной компоновке", kind: "mission",
      status: mission.passengers <= systems.seats ? "ok" : "violation",
      value: `${mission.passengers} пасс.`, limit: `≤ ${systems.seats} мест`,
      message: mission.passengers <= systems.seats ? "Запрошенное число пассажиров помещается." : "Часть пассажиров не помещается в салоне.",
    },
    massLimit("mission-mtow", "Взлётная масса", takeoffMassKg, weights.mtowKg, "Превышена максимальная взлётная масса."),
    massLimit("mission-mlw", "Посадочная масса с резервами", trip.landingMassKg, weights.mlwKg, "Превышена максимальная посадочная масса."),
    {
      id: "mission-flight-level", label: "Заданный эшелон рейса и запасного аэродрома", kind: "mission",
      status: trip.flightLevelLimited || reserves.flightLevelLimited ? "violation" : "ok",
      value: `FL${EVOLUTION_POLICY.cruiseFL} / FL${EVOLUTION_POLICY.alternateFL}`,
      limit: "Достаточная тяга и крейсерский CL в пределах модели",
      message: trip.flightLevelLimited || reserves.flightLevelLimited
        ? "Тяга или крейсерский CL выходят за пределы модели для заданного эшелона."
        : "Модель допускает заданные эшелоны.",
    },
  );
  if (convergence) constraints.push({
    id: "redesign-convergence", label: "Сходимость перепроектирования", kind: "mission",
    status: convergence.converged ? "ok" : "violation",
    value: `${convergence.iterations} итераций`, limit: "Расчётная задача сошлась",
    message: convergence.converged ? "Размеры и взлётная масса сошлись для заданной миссии."
      : convergence.iterations === 0 ? "Перепроектирование пропущено из-за числа мест. Показаны показатели исходной размерности."
        : "В заданных пределах модель не нашла сходящегося решения для миссии.",
  });
  const blocked = constraints.some(({ status }) => status === "violation");
  const feasible = !blocked && missionResult.feasible && raw.seatsCarried === mission.passengers &&
    requestedPayloadKg <= raw.payloadKg + 1e-6;
  return {
    requestedDistanceNm: mission.distanceNm,
    achievedDistanceNm: missionResult.rangeNm,
    requestedPassengers: mission.passengers,
    carriedPassengers: raw.seatsCarried,
    cabinSeats: systems.seats,
    requestedPayloadKg,
    carriedPayloadKg: raw.payloadKg,
    carriedCargoKg: raw.cargoCarriedKg,
    oewKg: raw.oewKg,
    zeroFuelMassKg,
    takeoffMassKg,
    landingMassKg: trip.landingMassKg,
    mtowKg: weights.mtowKg,
    mlwKg: weights.mlwKg,
    mzfwKg: weights.mzfwKg,
    tripFuelKg: raw.tripFuelKg,
    taxiFuelKg: EVOLUTION_POLICY.taxiFuelKg,
    contingencyFuelKg: reserves.contingencyKg,
    alternateFuelKg: reserves.alternateKg,
    finalReserveFuelKg: reserves.finalKg,
    blockFuelKg: raw.missionFuelKg + EVOLUTION_POLICY.taxiFuelKg,
    fuelPerPassengerPer100KmKg: feasible && raw.seatsCarried > 0 ? raw.fuelPerSeatPer100KmKg : undefined,
    feasible,
    constraints,
    convergence,
  };
}

/** Общий расчёт для пакетного сравнения и открытой в конструкторе конфигурации. */
export function evaluateEvolutionConfiguration(definition: AircraftDefinition, values: Values, mode: Mode, mission: EvolutionMission) {
  validateEvolutionMission(mission);
  const ctx = evolutionContext(definition, mission);
  const levers = evolutionLeversFor(definition, values);
  const applied = applyDefinition(definition, levers);
  const seats = Math.min(mission.passengers, applied.systems.seats);
  const reporting = { seats, distanceNm: mission.distanceNm, massPerPaxKg: mission.massPerPaxKg, cargoKg: mission.cargoKg };
  const canSize = mode === "redesign" && seats === mission.passengers;
  const sized = canSize ? redesign(definition, levers, ctx, {
    rangeNm: mission.distanceNm,
    payloadKg: mission.passengers * mission.massPerPaxKg + mission.cargoKg,
    limitLandingMass: true,
  }, reporting) : undefined;
  const raw = sized?.evaluation ?? evaluateResolved(applied, levers, ctx, reporting);
  const convergence = mode === "redesign"
    ? { converged: sized?.converged ?? false, iterations: sized?.iterations ?? 0 }
    : undefined;
  const metrics = evaluateMetrics(raw, mission, convergence);
  const ev: Evaluation = {
    ...raw,
    mission: { ...raw.mission, seats: mission.passengers },
    seats: mission.passengers,
    payloadRequestedKg: metrics.requestedPayloadKg,
    payloadLimitedByMzfw: metrics.requestedPayloadKg > raw.maxPayloadKg + 1e-6,
    constraints: metrics.constraints,
    fuelPerSeatPer100KmKg: metrics.fuelPerPassengerPer100KmKg ?? Number.NaN,
  };
  return { ev, ctx, levers, metrics, redesign: convergence && { ...convergence, designRangeNm: mission.distanceNm } };
}

export function evaluateEvolutionComparison(
  cases: EvolutionCase[],
  mission: EvolutionMission,
  onProgress?: (completed: number, total: number) => void,
): EvolutionCaseResult[] {
  validateEvolutionMission(mission);
  const completed = new Map<string, EvolutionMetrics>();
  return cases.map(({ key, definition, values, mode }, index): EvolutionCaseResult => {
    try {
      const calculationKey = JSON.stringify([definition, values, mode]);
      let metrics = completed.get(calculationKey);
      if (!metrics) {
        metrics = evaluateEvolutionConfiguration(definition, values, mode, mission).metrics;
        completed.set(calculationKey, metrics);
      }
      return { key, metrics };
    } catch (error) {
      return { key, error: error instanceof Error ? error.message : String(error) };
    } finally {
      onProgress?.(index + 1, cases.length);
    }
  });
}
