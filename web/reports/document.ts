import type { Status } from "../../src/constraints.ts";
import { engineeringCheck, EWIS_REQUIREMENTS } from "./requirements.ts";
import type { ReportCase, ReportMetric, ReportSnapshotV1 } from "./snapshot.ts";

export type ReportBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "table"; columns: readonly string[]; rows: readonly (readonly string[])[] };

export interface ReportSection {
  title: string;
  blocks: readonly ReportBlock[];
}

export interface ReportDocument {
  id: string;
  createdAt: string;
  title: string;
  subtitle: string;
  sections: readonly ReportSection[];
}

const TITLES = {
  fixed: "Та же геометрия",
  redesign: "Под ту же миссию",
};
const STATUS: Record<Status, string> = {
  ok: "В пределах модели",
  info: "Справочно",
  warning: "Предупреждение",
  violation: "Нарушение",
};
const PHASE_DESCRIPTION: Record<string, string> = {
  fcom: "FCOM",
  energy: "расчётная модель",
  "energy-short-route": "расчётная модель для короткого рейса",
  "energy-uncovered": "расчётная модель вне покрытия FCOM",
  "energy-unstable": "расчётная модель при неустойчивой интерполяции",
  physical: "расчётная модель ожидания",
  "physical-uncovered": "расчётная модель ожидания вне покрытия FCOM",
  cruise: "крейсерский режим",
};

const paragraph = (text: string): ReportBlock => ({ kind: "paragraph", text });
const table = (columns: string[], rows: string[][]): ReportBlock => ({ kind: "table", columns, rows });
const number = (value: number | null, digits = 1): string => value === null
  ? "Нет данных"
  : value.toLocaleString("ru-RU", { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace("−", "-");
const delta = (base: number | null, variant: number | null, digits: number): string => {
  if (base === null || variant === null) return "Недоступно";
  const diff = variant - base;
  if (Math.abs(diff) < 0.5 * 10 ** -digits) return number(0, digits);
  return (diff > 0 ? "+" : "") + number(diff, digits);
};

function missionStatus(c: ReportCase): string {
  if (!c.mission.feasible) {
    const { distanceShortfallNm, reserveShortfallKg } = c.mission;
    const gaps = [];
    if (distanceShortfallNm !== null && distanceShortfallNm > 0.001) gaps.push(`Дефицит дальности ${number(distanceShortfallNm)} nm.`);
    if (reserveShortfallKg !== null && reserveShortfallKg > 0.01) gaps.push(`Дефицит резерва ${number(reserveShortfallKg)} кг.`);
    return gaps.length ? `Невыполнима. ${gaps.join(" ")}` : "Невыполнима";
  }
  return c.mission.carriedPayloadKg === c.mission.requestedPayloadKg ? "Выполнена с заданной нагрузкой" : "Выполнена с ограниченной нагрузкой";
}

function methodDescription(c: ReportCase): string {
  const m = c.method;
  const speed = m.cruiseSpeedMode === "lrc" ? "LRC по массе и эшелону" : `M ${number(m.cruiseMach, 3)}`;
  const altitude = m.altitudeMode === "fixed" ? `FL${m.cruiseFL}` : `ступени FL ${m.stepFLs.join(" / ")}`;
  const fallback = m.speedFallback ? ` Вне таблицы LRC использовано M ${number(m.cruiseMach, 3)}.` : "";
  const limited = m.flightLevelLimited ? " Нижний эшелон использован как оценка при ограничении уровня полёта." : "";
  return `Набор ${PHASE_DESCRIPTION[m.climb]}, снижение ${PHASE_DESCRIPTION[m.descent]}, финальный резерв ${PHASE_DESCRIPTION[m.holding]}. Крейсер ${speed}, ${altitude}. Запасной ${number(m.alternateDistanceNm, 0)} nm на FL${m.alternateFL}, запас ${number(m.contingencyFraction * 100, 1)}%, финальный резерв ${number(m.finalReserveMin, 0)} мин.${fallback}${limited}`;
}

function missionSection(snapshot: ReportSnapshotV1): ReportSection {
  const b = snapshot.base.mission, v = snapshot.variant.mission;
  const cabin = (c: ReportCase) => c.layoutLabel ?? "Штатная модель";
  return { title: "Условия сравнения", blocks: [
    table(["Параметр", "База", "Вариант"], [
      ["Двигатель", snapshot.base.engine, snapshot.variant.engine],
      ["Исходный пресет салона", cabin(snapshot.base), cabin(snapshot.variant)],
      ["Мест в расчётной компоновке", number(snapshot.base.seats, 0), number(snapshot.variant.seats, 0)],
      ["Дальность миссии, nm", number(b.distanceNm), number(v.distanceNm)],
      ["Пассажиры, задано / принято", `${b.requestedPax} / ${b.carriedPax}`, `${v.requestedPax} / ${v.carriedPax}`],
      ["Пассажир с багажом, кг", number(b.massPerPaxKg), number(v.massPerPaxKg)],
      ["Дополнительный груз, задано / принято, кг", `${number(b.requestedCargoKg)} / ${number(b.carriedCargoKg)}`, `${number(v.requestedCargoKg)} / ${number(v.carriedCargoKg)}`],
      ["Нагрузка, задано / принято, кг", `${number(b.requestedPayloadKg)} / ${number(b.carriedPayloadKg)}`, `${number(v.requestedPayloadKg)} / ${number(v.carriedPayloadKg)}`],
      ["Выполнимость", missionStatus(snapshot.base), missionStatus(snapshot.variant)],
    ]),
    paragraph(`Метод базы. ${methodDescription(snapshot.base)}`),
    paragraph(`Метод варианта. ${methodDescription(snapshot.variant)}`),
  ] };
}

const METRICS: readonly [ReportMetric, string, number, boolean?][] = [
  ["oewKg", "Масса пустого снаряжённого самолёта (OEW), кг", 1],
  ["mtowKg", "Максимальная взлётная масса (MTOW), кг", 1],
  ["mzfwKg", "Предельная масса без топлива (MZFW), кг", 1],
  ["mlwKg", "Максимальная посадочная масса (MLW), кг", 1],
  ["spanM", "Размах, м", 2],
  ["wingAreaM2", "Площадь крыла, м²", 1],
  ["rangeWithMissionPayloadNm", "Расчётная дальность с принятой нагрузкой, nm", 0, true],
  ["tripFuelKg", "Рейсовое топливо, кг", 1, true],
  ["taxiFuelKg", "Топливо на руление, кг", 1],
  ["tripAndTaxiKg", "Рейс и руление суммарно, кг", 1, true],
  ["reservesKg", "Резервы топлива, кг", 1, true],
  ["fuelPerSeatPer100KmKg", "Топливо на пассажира, кг/100 км", 3, true],
];

function resultsSection(snapshot: ReportSnapshotV1): ReportSection {
  const metrics = snapshot.changes.some((change) => change.id === "harness")
    ? [...METRICS, ["harnessKg", "Кабельная сеть в модели, кг", 1] as const]
    : METRICS;
  const rows = metrics.map(([key, label, digits, needsComparableMission]) => {
    const a = snapshot.base.metrics[key], b = snapshot.variant.metrics[key];
    const canCompare = (!needsComparableMission || snapshot.missionComparison.comparable) && snapshot.redesign?.converged !== false;
    return [label, number(a, digits), number(b, digits), canCompare ? delta(a, b, digits) : "Недоступно"];
  });
  const reason = snapshot.missionComparison.reason;
  return { title: "База и вариант", blocks: [
    table(["Показатель", "База", "Вариант", "Разница"], rows),
    paragraph("Разница равна значению варианта минус значение базы. Она рассчитана до округления. Рейсовое топливо, руление и резервы приведены отдельными строками."),
    ...(reason ? [paragraph(`Сравнение по миссии ограничено. ${reason}`)] : []),
  ] };
}

function changesSection(snapshot: ReportSnapshotV1): ReportSection {
  const blocks: ReportBlock[] = snapshot.changes.length
    ? [table(["Рычаг", "Группа", "База", "Вариант"], snapshot.changes.map((c) => [c.label, c.group, c.baselineText, c.valueText]))]
    : [paragraph("Все применимые рычаги оставлены в штатных положениях.")];
  if (snapshot.cabinChanged)
    blocks.push(paragraph(`Выбрана компоновка ${snapshot.variant.layoutLabel ?? "по данным модели"}. Число мест в варианте ${snapshot.variant.seats}.`));
  return { title: "Принятые изменения", blocks };
}

function constraintsSection(snapshot: ReportSnapshotV1): ReportSection {
  const baseById = new Map(snapshot.base.constraints.map((c) => [c.id, c]));
  const rows = snapshot.variant.constraints.map((c) => {
    const baseline = baseById.get(c.id);
    return [c.label, baseline ? STATUS[baseline.status] : "Нет данных", STATUS[c.status], c.value, c.limit];
  });
  const notes = snapshot.variant.constraints
    .filter((c) => c.status !== "ok")
    .map((c) => paragraph(`${c.label}. ${c.message}${c.source ? ` Основание проверки — ${c.source}` : ""}`));
  return { title: "Расчётные ограничения", blocks: [
    table(["Проверка", "База", "Вариант", "Значение", "Предел"], rows), ...notes,
  ] };
}

function requirementsSection(snapshot: ReportSnapshotV1, technical: boolean): ReportSection {
  const blocks: ReportBlock[] = [];
  if (snapshot.cabinChanged)
    blocks.push(paragraph("OAC-cabin. Уточнить план салона и массовую ведомость. Проверить ограничения по эвакуации, центровке и коммерческой нагрузке."));
  for (const change of snapshot.changes) {
    if (change.id === "harness") {
      for (const [id, label, task] of EWIS_REQUIREMENTS) blocks.push(paragraph(`${id} ${label}. ${task}`));
      continue;
    }
    blocks.push(paragraph(`${change.requirementId} ${change.label}. Значение варианта ${change.valueText}. ${engineeringCheck(change.id)}`));
  }
  if (!blocks.length)
    blocks.push(paragraph("Задача на проверку базы. Сверить исходные данные самолёта и выполнимость заданной миссии. Требования к изменению появятся после выбора варианта."));
  if (technical) blocks.push(paragraph("По каждому требованию сдать источник с ревизией, расчёт или протокол проверки, численный критерий из применимой документации и статус. При пробеле указать недостающие данные и способ их получить."));
  return { title: technical ? "Инженерные требования и приёмка" : "Инженерная проработка", blocks };
}

export function reportDocument(snapshot: ReportSnapshotV1, type: "pdf" | "docx"): ReportDocument {
  const technical = type === "docx";
  const title = technical ? "Техническое задание на проработку варианта" : "Отчёт по расчётному варианту";
  const scenario = snapshot.scenario ? ` Сценарий «${snapshot.scenario.title}».` : "";
  const time = snapshot.createdAt.slice(0, 19).replace("T", " ");
  const revision = `Снимок ${snapshot.id} от ${time} UTC. Версия схемы ${snapshot.version}. Расчётная модель ${snapshot.modelVersion}.`;
  const redesign = snapshot.redesign;
  const summary: ReportSection = { title: "Основание и режим", blocks: [
    paragraph(revision),
    paragraph(`Режим «${TITLES[snapshot.mode]}».${scenario} Показатели получены на этапе эскизной оценки.`),
    ...(redesign ? [paragraph(`Дальность проектной миссии ${number(redesign.designRangeNm, 0)} nm. Итераций ${redesign.iterations}. ${redesign.converged ? "Итерации сошлись." : "Итерации не сошлись, значения промежуточные."}`)] : []),
  ] };
  const shared = [missionSection(snapshot), changesSection(snapshot), resultsSection(snapshot), constraintsSection(snapshot)];
  const requirements = requirementsSection(snapshot, technical);
  return {
    id: snapshot.id,
    createdAt: snapshot.createdAt,
    title,
    subtitle: snapshot.aircraftLabel,
    sections: technical
      ? [summary, shared[0], shared[1], requirements, shared[2], shared[3]]
      : [summary, shared[2], shared[0], shared[1], shared[3], requirements],
  };
}
