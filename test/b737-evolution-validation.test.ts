import assert from "node:assert/strict";
import { test } from "node:test";
import { B737_800 } from "../src/aircraft/b737ng.ts";
import { contextFor } from "../src/aircraft/contextFor.ts";
import { flightLevelToM, isa, NM } from "../src/atmosphere.ts";
import type { LrcTable } from "../src/cruise.ts";
import { aeroFor, engineStateFor } from "../src/evaluate.ts";
import { DEFAULT_ASSUMPTIONS, reserves, selectFlightLevel, simulateTrip, tsfcAtMach, type MissionAssumptions } from "../src/mission.ts";
import { requiredThrustN } from "../src/thrust.ts";
import { validateCruiseTable } from "../src/validation.ts";

// Boeing/Ryanair FCOM D6-27370-8AS-RYR(AS), rev 30, selected pages dated 2018-10-18.
// 737-800W / CFM56-7B26, normal all-engine configuration, JAA category C/N brakes.
const FCOM = "https://flightcrewsim.com/public_downloads/ryanair-737-700-800-fcom-rev-30.pdf";
const FLIGHT_LEVELS = [290, 310, 330, 350, 370];
const LRC_POINTS = [
  // Mass in tonnes followed by [Mach, kg/h per engine]. PI.21.2, PDF p796.
  [50, [0.626, 906], [0.646, 899], [0.676, 906], [0.710, 914], [0.741, 921]],
  [55, [0.647, 985], [0.677, 995], [0.711, 1003], [0.741, 1005], [0.765, 1006]],
  [60, [0.676, 1082], [0.709, 1093], [0.739, 1096], [0.763, 1088], [0.779, 1086]],
  [65, [0.705, 1180], [0.735, 1186], [0.760, 1180], [0.777, 1166], [0.789, 1162]],
  [70, [0.730, 1275], [0.755, 1272], [0.774, 1259], [0.787, 1244], [0.792, 1244]],
] satisfies [number, ...[number, number][]][];

const lrcTable: LrcTable = {
  _source: `${FCOM}#page=796`,
  altitudesFt: FLIGHT_LEVELS.map(fl => fl * 100),
  // Only Mach and per-engine fuel flow are transcribed. N1 and KIAS are unused in these checks.
  rows: Object.fromEntries(LRC_POINTS.map(([mass, ...points]) => [
    mass, points.map(([mach, fuel]) => [NaN, mach, NaN, fuel]),
  ])),
};

const tripLrcTable: LrcTable = { ...lrcTable, rows: {
  ...lrcTable.rows,
  // Cruise-profile support above the 50–70 t fuel-flow validation grid.
  75: [0.750, 0.770, 0.784, 0.792, 0.788].map(mach => [NaN, mach]),
} };

const ctx = contextFor(B737_800);
const aero = aeroFor(B737_800, ctx.aero, []);
const lrcAssumptions = {
  ...DEFAULT_ASSUMPTIONS, cruiseAltitudeMode: "fixed", cruiseSpeedMode: "lrc", lrcTable,
} satisfies MissionAssumptions;

const rms = (values: number[]) => Math.sqrt(values.reduce((sum, value) => sum + value ** 2, 0) / values.length);
const errorPct = (model: number, reference: number) => 100 * (model / reference - 1);

test("737-800W LRC cruise fuel flow agrees with the exact FCOM at the published Mach", t => {
  const result = validateCruiseTable(ctx, B737_800, lrcAssumptions, lrcTable);
  assert.equal(result.rows.length, 25);
  for (const point of result.rows) {
    assert.ok(Math.abs(point.errorPct) <= 5, `${point.massKg} kg FL${point.fl} M${point.mach}: ${point.errorPct}%`);
  }
  assert.ok(result.rmsPct <= 3, `LRC cruise RMS ${result.rmsPct}%`);
  const maxError = Math.max(Math.abs(result.minPct), Math.abs(result.maxPct));
  t.diagnostic(`25 points, bias ${result.biasPct.toFixed(2)}%, RMS ${result.rmsPct.toFixed(2)}%, max |error| ${maxError.toFixed(2)}%`);
});

// PD.21.3, PDF p501. Still-air trip fuel (no taxi/reserves) for the 50 t landing-mass
// reference, in kg, at FL290/310/350. Apply the printed landing-mass adjustments below.
const TRIP_REFERENCE = [
  [600, 3500, 3400, 3300],
  [800, 4500, 4400, 4300],
  [1000, 5500, 5400, 5200],
  [1200, 6600, 6500, 6200],
  [1400, 7700, 7500, 7200],
  [1600, 8700, 8500, 8100],
];
const ADJUSTMENTS = [
  // Landing mass in kg followed by increments at 2000, 4000, 6000, 8000, 10000 kg of reference fuel.
  [50_000, 0, 0, 0, 0, 0],
  [55_000, 100, 200, 300, 500, 600],
  [60_000, 300, 500, 700, 1000, 1300],
  [65_000, 400, 700, 1100, 1600, 2100],
];

function tripAtLandingMass(distanceNm: number, landingMassKg: number, fl: number) {
  // Only the cruise speed schedule is supplied by the table. The chart trip uses a
  // 280 KIAS/M0.78 climb and M0.78/280/250 descent. The model uses its physical phase estimates.
  const assumptions = { ...lrcAssumptions, cruiseFL: fl, lrcTable: tripLrcTable };
  const engine = engineStateFor(B737_800, ctx, [], assumptions);
  const atFuel = (fuelKg: number) => simulateTrip(aero, engine, assumptions, landingMassKg + fuelKg, fuelKg);
  let low = 0;
  let high = B737_800.weights.mtowKg - landingMassKg;
  const distanceM = distanceNm * NM;
  assert.ok(atFuel(high).distanceM >= distanceM, "Model upper fuel bound cannot reach the chart distance");
  for (let i = 0; i < 34; i++) {
    const fuel = (low + high) / 2;
    if (atFuel(fuel).distanceM < distanceM) low = fuel;
    else high = fuel;
  }
  return { fuelKg: high, trip: atFuel(high) };
}

test("737-800W whole-trip fuel remains within FCOM tolerances for covered missions", t => {
  const tripLevels = [290, 310, 350];
  const errors: number[] = [];
  const outsideProfile: string[] = [];
  for (const [distanceNm, ...fuelByLevel] of TRIP_REFERENCE) {
    for (const [i, fl] of tripLevels.entries()) {
      const base = fuelByLevel[i];
      const position = base / 2000 - 1;
      const left = Math.floor(position);
      for (const [landingMassKg, ...adjustments] of ADJUSTMENTS) {
        const reference = base + adjustments[left] + (position - left) * (adjustments[left + 1] - adjustments[left]);
        const model = tripAtLandingMass(distanceNm, landingMassKg, fl);
        const condition = `${distanceNm} NM FL${fl}, landing ${landingMassKg} kg`;
        if (model.trip.flightLevelLimited || model.trip.lrcFallback) {
          outsideProfile.push(condition);
          continue;
        }
        const error = errorPct(model.fuelKg, reference);
        assert.ok(Math.abs(error) <= 8, `${condition}: ${error}%`);
        errors.push(error);
      }
    }
  }
  assert.ok(errors.length >= 70, `Only ${errors.length} of 72 FCOM points covered by the model`);
  assert.ok(rms(errors) <= 4, `Whole-trip RMS ${rms(errors)}%`);
  const bias = errors.reduce((sum, value) => sum + value, 0) / errors.length;
  const maxError = Math.max(...errors.map(Math.abs));
  t.diagnostic(`${errors.length} points, bias ${bias.toFixed(2)}%, RMS ${rms(errors).toFixed(2)}%, max |error| ${maxError.toFixed(2)}%`);
  if (outsideProfile.length) t.diagnostic(`Outside modeled flight profile: ${outsideProfile.join("; ")}`);
});

test("737-800W fixed FL350 cruise agrees with the independent Boeing/Copa range reference", t => {
  // Boeing/Copa Letter Agreement 6-1162-MJB-0017, §§1–2 and 5. Initial FL350 on
  // a standard day at M0.78. Optional 4000-ft steps. Cruise only, consuming 35,000 lb.
  // https://www.sec.gov/Archives/edgar/data/1345105/000095012305014302/y12303a1exv10w25.txt
  const as = { ...DEFAULT_ASSUMPTIONS, cruiseMach: 0.78, stepFLs: [350, 390] };
  const engine = engineStateFor(B737_800, ctx, [], as);
  const fl = 350;
  const tasMs = as.cruiseMach * isa(flightLevelToM(fl)).speedOfSoundMs;
  const startKg = 169_000 * 0.45359237;
  const fuelStepKg = 35_000 * 0.45359237 / 500;
  let distanceM = 0;
  for (let step = 0; step < 500; step++) {
    const massKg = startKg - (step + 0.5) * fuelStepKg;
    const thrustN = requiredThrustN(aero, massKg, fl, as.cruiseMach, 0);
    distanceM += tasMs * fuelStepKg / (thrustN * tsfcAtMach(engine, as.cruiseMach));
  }
  const distanceNm = distanceM / NM;
  assert.ok(distanceNm >= 2870, `Below the contractual floor: ${distanceNm} NM`);
  assert.ok(Math.abs(errorPct(distanceNm, 2925)) <= 3, `Nominal range error: ${errorPct(distanceNm, 2925)}%`);
  // The generic climb-headroom/CL check differs from a level-flight range check.
  const { limited } = selectFlightLevel(aero, as, startKg, engine);
  t.diagnostic(`${distanceNm.toFixed(1)} NM vs 2925 NM nominal, initial FL350 model flight-level flag: ${limited}`);
});

test("737-800W FL15 holding comparison is a reserve diagnostic", t => {
  // PI.21.9, PDF p803. Two engines, 1110 kg/hr per engine, racetrack allowance included.
  const referenceKg = 1110 * 2 * 0.5;
  const as = { ...DEFAULT_ASSUMPTIONS, alternateDistanceNm: 0, finalReserveMin: 30, finalReserveMode: "hold" as const };
  const engine = engineStateFor(B737_800, ctx, [], as);
  const hold = reserves(aero, engine, as, 0, 60_000);
  assert.ok(hold.alternateKg < 1e-5 && Number.isFinite(hold.finalKg) && hold.finalKg > 0);
  const error = errorPct(hold.finalKg, referenceKg);
  t.diagnostic(`${hold.finalKg.toFixed(1)} kg model vs ${referenceKg} kg FCOM (${error.toFixed(2)}%). Diagnostic only.`);
});
