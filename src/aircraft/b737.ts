// Boeing 737-300 — проверка модели на самолёте другого производителя. Калибровка — от A320 без изменений.
// Источник размеров, масс и топлива — Boeing D6-58325-6 «737 Airplane Characteristics for Airport Planning»
// (ред. E, ноябрь 2023): 2.1.6, 2.2.3. Значения с пометкой «допущение» — без открытого источника,
// «по чертежу» — сняты с общего вида 2.2.3 по его масштабу.

import { type AircraftDefinition } from "../definition.ts";
import { DEFAULT_ASSUMPTIONS, type MissionAssumptions } from "../mission.ts";
import { A320CEO } from "./a320.ts";
import lrcTable from "../../data/fcom/b737-300-lrc.json" with { type: "json" };

const LB = 0.45359237;
const LBF = 4.44822;

// Installed Classic nacelle in the 737-300 drawing and the flattened cowl profile.
export const CLASSIC_COWL = { clearanceM: .50, lowerRadiusM: .781 } as const;

export const B737_300: AircraftDefinition = {
  id: "b737-300",
  label: "Boeing 737-300, CFM56-3B2",
  shortName: "737-300",
  shapeSet: "b737",
  wing: {
    areaM2: 91.04, // 980 ft², Boeing (опорная площадь)
    spanM: 28.88, // D6-58325-6, 2.2.3
    tip: "none", // В базовой установке 737-300 законцовок нет.
    sharkletSpanM: 28.88,
    taper: 0.24, // допущение, как у A320
    sweepQuarterDeg: 25, // Boeing
    thicknessRootPct: 15, // допущение
    controlSurfaceAreaM2: 22, // допущение: ≈24% площади, как у A320
    movablesShareOfWing: 0.18, // допущение, как у A320 (у 737 трёхщелевые закрылки — скорее больше)
    // Трёхщелевые закрылки и предкрылки (Крюгеры у корня). Модель знает только одно- и двухщелевые — берём двухщелевые.
    highLift: { flapType: "double", flapChordFraction: 0.3, slats: true },
    // Крыло 1960-х с профилями до эпохи суперкритических (у -300 доработана только передняя кромка) — обычный профиль, κ 0,87 (Raymer).
    airfoil: { kind: "conventional", kornKappa: 0.87 },
  },
  // ГО: 31,3 м², ВО: 23,1 м² — Jenkinson; плечи — по чертежу 2.2.3; t/c и доли рулей — допущение.
  htail: { areaM2: 31.3, aspectRatio: 5.15, sweepDeg: 30, armM: 15.0, spanM: 12.7, thicknessPct: 10, controlFraction: 0.25 },
  vtail: { areaM2: 23.1, aspectRatio: 1.6, sweepDeg: 35, armM: 14.8, spanM: 6.1, thicknessPct: 10, controlFraction: 0.3 },
  // Длина фюзеляжа 32,18 м, ширина 3,76 м, высота 4,01 м (2.2.3). Объём гермокабины — пересчёт A320 по длине и сечению (допущение).
  fuselage: { lengthM: 32.18, widthM: 3.76, heightM: 4.01, pressurizedVolumeM3: 261, doorFactor: 1.06 },
  gear: {
    mainLengthM: 2.0, // допущение: короткие стойки 737
    noseLengthM: 1.5, // допущение
    mainWheels: 4,
    noseWheels: 2,
    mainStruts: 2,
    stallSpeedMs: 55, // допущение: V_ref ≈ 135 уз при MLW
  },
  engine: {
    name: "CFM56-3B2",
    nacelleProfile: "cfm3b2",
    count: 2,
    // CFM International, «CFM56 Engine Family», стр. 2, колонка CFM56-3B2:
    // https://walter.bislins.ch/aviatik/media/cfm-technical-data.pdf (копия фирменной таблицы).
    dryMassKg: 4301 * LB, // basic dry weight, 4 301 lb
    fanDiameterM: 1.52, // 60 in
    bypassRatio: 4.9, // взлёт, SLS; перенос этого BPR в крейсерский цикл — допущение
    overallPressureRatio: 28.8, // максимальный набор, FL350 / M 0,80 / ISA, без установки на самолёт
    // CFM56-3 (1984): узкохордный вентилятор с полками, КВД 9 ст. от F101, ТВД 1 ст. — холоднее и больше охлаждения,
    // чем у CFM56-5B. Температура, охлаждение и КПД ниже — допущения в диапазонах литературы для двигателя
    // начала 1980-х (Mattingly, табл. 4.4), не значения из таблицы CFM или FCOM.
    cycle: { t4K: 1450, coolingFrac: 0.18, fanEff: 0.86, compEff: 0.87, hptEff: 0.87, lptEff: 0.88, gearbox: false },
    nacelleLengthM: 3.6, // допущение
    nacelleWidthM: 2.05, // допущение («сплюснутый» воздухозаборник)
    // CFM56-3 под низким крылом: гондола придвинута вплотную к нижней поверхности и вынесена вперёд, вход «сплюснут» (2.2.3).
    installation: "close-coupled",
    nacelleRaiseM: 0,
    takeoffThrustKn: (22000 * LBF) / 1000, // CFM56-3B2, 22 000 lbf (2.1.6)
    thrustScale: 1,
    thrustReverser: true,
    architecture: {
      fanBlades: 38, boosterStages: 3, hpcStages: 9, hptStages: 1, lptStages: 4, exhaust: "separateNozzles",
      compressorBlading: { lp: [68, 68, 68], hp: [38, 53, 60, 68, 75, 82, 82, 80, 76] },
      turbineBlading: { hp: [{ rotor: 72 }], lp: [174, 162, 157, 160].map(rotor => ({ rotor })) },
    },
  },
  // Boeing D6-58325-6 §2.4.7, 128-seat mixed-class example.
  cabinLayout: { id: "b733-128", label: "128 мест, два класса", zones: [
    { class: "business", rows: 2, seatsPerRow: 4, pitchM: .9144 },
    { class: "economy", rows: 20, seatsPerRow: 6, pitchM: .8128 },
  ] },
  systems: {
    ...A320CEO.systems,
    seats: 128, // смешанная компоновка, для которой дан OEW (2.1.6)
    cabinCrew: 3,
    cargoMassKg: 26.0 * 160, // 26,0 м³ в нижних отсеках × 160 кг/м³, допущение
    fuelVolumeL: 21964, // §2.1.6, колонка 137 000 lb, 5 803 US gal
    fuelTanks: 4, // три основных бака и 500 US gal в заднем грузовом отсеке
    generatorsKva: 50, // допущение
    electricalRoutingM: (A320CEO.systems.electricalRoutingM * 32.18) / 37.57,
    avionicsUninstalledKg: 600, // допущение
  },
  weights: {
    mtowKg: 62142, // 137 000 lb (2.1.6, первая колонка CFM56-3B2)
    mlwKg: 51710, // 114 000 lb
    mzfwKg: 48308, // 106 500 lb
    maxPayloadKg: 15404, // 33 960 lb, конструктивный предел из той же колонки
    ultimateLoadFactor: 3.75,
    landingLoadFactor: 4.5,
    operatorItemsKg: Math.round((A320CEO.weights.operatorItemsKg * 128) / 180), // ∝ местам, допущение
  },
};

/** OEW 737-300 при этих массах — 72 540 lb (2.1.6, смешанная компоновка). */
export const B737_300_OEW_KG = Math.round(72540 * LB);

/** Опорная плотность по паре масса/объём используемого топлива в той же колонке ACAP. */
export const B737_300_FUEL_KG_PER_L = 17636 / B737_300.systems.fuelVolumeL;

/**
 * Миссия графиков Boeing: «domestic reserves», крейсер на режиме максимальной дальности на FL310/350.
 * Правила резервов в документе не расписаны — принято: без 5% на непредвиденное, запасной 200 nm, 45 мин крейсера.
 * Мах — таблица Boeing PI.11.2 для 737-300/CFM56-3_22K; M0,745 только явно помеченный fallback вне её области.
 */
export const B737_ASSUMPTIONS: MissionAssumptions = {
  ...DEFAULT_ASSUMPTIONS,
  cruiseMach: 0.745,
  cruiseSpeedMode: "lrc",
  lrcTable,
  // Примечание к графику 3.2.6: «LRC at 31,000/35,000 feet» — только два эшелона, не оптимальный.
  stepFLs: [310, 350],
  contingencyFraction: 0,
  alternateDistanceNm: 200,
  finalReserveMin: 45,
  // «Domestic reserves» в графиках Boeing — правила ATA для внутренних рейсов США: 45 мин продолжения крейсера.
  finalReserveMode: "cruise",
};

/** Плотность топлива в графиках Boeing: 6,7 lb/US gal. */
export const BOEING_FUEL_KG_PER_L = (6.7 * LB) / 3.785411784;
