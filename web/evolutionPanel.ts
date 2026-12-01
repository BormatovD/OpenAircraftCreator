import { layoutFor, withCabinLayout } from "../src/integration/flightcost.ts";
import { AIRCRAFT } from "./aircraftCatalog.ts";
import { CONTROLS, defaults, type Mode, type Values } from "./controls.ts";
import { EVOLUTION_LINES, futureOptionsFor, type EvolutionStage } from "./evolutionCatalog.ts";
import {
  A320_EVOLUTION_MISSION, DEFAULT_EVOLUTION_MISSION, EVOLUTION_POLICY,
  type EvolutionCase, type EvolutionCaseResult, type EvolutionMission,
} from "./evolutionCalculation.ts";

interface ScenarioMetadata {
  stageId: string;
  label: string;
  parts: string[];
  mode: Mode;
}

interface EvolutionPanelOptions {
  openStage(stage: EvolutionStage, mission: EvolutionMission): void;
  openScenario(stage: EvolutionStage, mission: EvolutionMission, values: Values, metadata: ScenarioMetadata): void;
  previewStage?(stage: EvolutionStage, mission: EvolutionMission, parts?: readonly string[]): void;
  onMissionChange?(mission: EvolutionMission, lineId: string): void;
  compare(cases: EvolutionCase[], mission: EvolutionMission, options: {
    signal: AbortSignal;
    onProgress(completed: number, total: number): void;
  }): Promise<EvolutionCaseResult[]>;
  modelRevision?: string;
}

interface NamedCase extends EvolutionCase {
  stageId: string;
  configurationId: string;
  label: string;
}

interface Comparison {
  cases: NamedCase[];
  packageGroups?: string[];
  resultNote?: string;
}

const format = (value: number, digits = 0) => new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: digits,
}).format(value);
const signedKg = (value: number, digits = 0) => {
  const scale = 10 ** digits;
  const magnitude = Math.round(Math.abs(value) * scale) / scale;
  const sign = magnitude === 0 ? "" : value > 0 ? "+" : "−";
  return `${sign}${format(magnitude, digits)} кг`;
};
const modes: Record<Mode, string> = {
  fixed: "Модернизация платформы",
  redesign: "Перепроектирование под миссию",
};
const stageKind = {
  archive: "Историческая справка",
  catalog: "Каталожная конфигурация",
  future: "Инженерный сценарий",
};

function node<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function action(text: string, callback: () => void, primary = false): HTMLButtonElement {
  const button = node("button", text, primary ? "evolution-action" : undefined);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}

function heading(id: string, text: string): HTMLElement {
  const title = node("h3", text);
  title.id = id;
  return title;
}

function disclosure(text: string, content: HTMLElement): HTMLDetailsElement {
  const details = node("details");
  details.append(node("summary", text), content);
  return details;
}

function definitionForStage(stage: EvolutionStage) {
  const id = stage.aircraftId!;
  const base = AIRCRAFT[id];
  const layout = layoutFor(id, stage.configuration?.layoutId);
  return layout ? withCabinLayout(base, layout) : base;
}

function namedCase(stage: EvolutionStage, key: string, mode: Mode = "fixed", values: Values = {}, label = stage.label): NamedCase {
  const definition = definitionForStage(stage);
  return {
    key, label, stageId: stage.id, configurationId: stage.aircraftId!,
    definition, mode, values: { ...defaults(definition), ...values },
  };
}

function stageDetails(stage: EvolutionStage): HTMLElement[] {
  const info: HTMLElement[] = [];
  if (stage.configuration) {
    const { engine, cabin, weightVariant, seats, mtowKg, mlwKg, mzfwKg, fuelL } = stage.configuration;
    const data = node("dl", undefined, "evolution-card-data");
    for (const [label, value] of [
      ["Модель", stage.configuration.model],
      ["Двигатель", engine],
      ["Салон", `${cabin} · ${format(seats)} мест`],
      ["Весовой вариант", weightVariant],
      ["MTOW / MLW", `${format(mtowKg / 1000, 3)} / ${format(mlwKg / 1000, 3)} т`],
      ["MZFW", `${format(mzfwKg / 1000, 3)} т`],
      ["Ёмкость баков", `${format(fuelL)} л`],
    ]) data.append(node("dt", label), node("dd", value));
    info.push(disclosure("Паспорт конфигурации", data));
  }
  if (stage.sources.length) {
    const list = node("ul", undefined, "evolution-list");
    for (const source of stage.sources) {
      const row = node("li");
      if (source.url) {
        const link = node("a", source.label);
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        row.append(link);
      } else row.append(node("strong", source.label));
      row.append(document.createTextNode(` · ${source.detail}`));
      list.append(row);
    }
    info.push(disclosure("Источники", list));
  }
  return info;
}

function saveSnapshot(data: object, stageId: string): void {
  const file = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = node("a");
  link.href = url;
  link.download = `evolution-${stageId}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function resultsTable(cases: NamedCase[], results: EvolutionCaseResult[]): HTMLElement {
  const wrap = node("div", undefined, "evolution-table-wrap");
  const table = node("table", undefined, "evolution-table");
  const head = table.createTHead().insertRow();
  for (const label of ["Конфигурация", "Топливо рейса, кг", "кг/пасс. на 100 км", "Миссия"]) {
    const cell = node("th", label);
    cell.scope = "col";
    head.append(cell);
  }
  const body = table.createTBody();
  for (const { key, label } of cases) {
    const result = results.find(item => item.key === key);
    const metrics = result && "metrics" in result ? result.metrics : undefined;
    const row = body.insertRow();
    const name = node("th", label);
    name.scope = "row";
    row.append(name);
    row.insertCell().textContent = metrics?.feasible ? format(metrics.tripFuelKg) : "—";
    row.insertCell().textContent = metrics?.fuelPerPassengerPer100KmKg != null ? format(metrics.fuelPerPassengerPer100KmKg, 2) : "—";
    const status = row.insertCell();
    status.textContent = !metrics ? "Ошибка" : metrics.feasible ? "Достижима" : "Недостижима";
    if (metrics) status.dataset.feasible = String(metrics.feasible);
  }
  wrap.append(table);
  return wrap;
}

function resultsDetails(cases: NamedCase[], results: EvolutionCaseResult[]): HTMLElement {
  const details = node("div", undefined, "evolution-results-notes");
  for (const { key, label } of cases) {
    const result = results.find(item => item.key === key);
    if (!result || "error" in result) {
      details.append(node("p", `${label} · ${result?.error ?? "Расчёт не вернул результат."}`, "evolution-note"));
      continue;
    }
    const m = result.metrics;
    const list = node("ul", undefined, "evolution-list evolution-note");
    for (const detail of [
      `Пассажиры ${format(m.carriedPassengers)} из ${format(m.requestedPassengers)}, мест ${format(m.cabinSeats)}. Груз ${format(m.carriedCargoKg, 1)} кг. Коммерческая нагрузка ${format(m.carriedPayloadKg, 1)} из ${format(m.requestedPayloadKg, 1)} кг.`,
      `Дальность ${format(m.achievedDistanceNm, 1)} из ${format(m.requestedDistanceNm, 1)} NM.`,
      `Масса пустого ${format(m.oewKg)} кг, взлётная ${format(m.takeoffMassKg)} кг, посадочная ${format(m.landingMassKg)} кг.`,
      `Руление ${format(m.taxiFuelKg)} кг, непредвиденный расход ${format(m.contingencyFuelKg)} кг, запасной ${format(m.alternateFuelKg)} кг, финальный резерв ${format(m.finalReserveFuelKg)} кг. Полная заправка ${format(m.blockFuelKg)} кг.`,
    ]) list.append(node("li", detail));
    if (m.convergence) list.append(node("li", `Сходимость ${m.convergence.converged ? "достигнута" : "не достигнута"}, итераций ${format(m.convergence.iterations)}.`));
    for (const check of m.constraints) {
      if (check.status === "warning" || check.status === "violation") {
        list.append(node("li", `${check.label} · ${check.message} (${check.value}, предел ${check.limit}).`));
      }
    }
    const block = disclosure(label, list);
    block.open = !m.feasible;
    details.append(block);
  }
  return details;
}

function differences(comparison: Comparison, results: EvolutionCaseResult[]): HTMLElement {
  const summary = node("div", undefined, "evolution-results-notes");
  const fuel = (key: string) => {
    const result = results.find(item => item.key === key);
    return result && "metrics" in result && result.metrics.feasible ? result.metrics.tripFuelKg : undefined;
  };
  if (!comparison.packageGroups) {
    const cases = comparison.cases;
    for (let index = 1; index < cases.length; index++) {
      const previous = cases[index - 1];
      const next = cases[index];
      const fromFuel = fuel(previous.key);
      const toFuel = fuel(next.key);
      if (fromFuel === undefined || toFuel === undefined) continue;
      const label = cases.length > 2 ? `${previous.label} → ${next.label}` : "Изменение расхода на рейс";
      summary.append(node("p", `${label} · ${signedKg(toFuel - fromFuel)}.`));
    }
    return summary;
  }

  const serial = fuel("serial");
  const control = fuel("control");
  const full = fuel("package");
  if (control !== undefined && serial !== undefined && comparison.cases.some(item => item.key === "serial")) {
    summary.append(node("p", `Перепроектирование без изменений · ${signedKg(control - serial)}.`));
  }
  if (control === undefined || full === undefined) {
    summary.append(node("p", "Для оценки эффекта пакета нужна достижимая миссия у контрольного варианта и полного пакета.", "evolution-note"));
    return summary;
  }
  const difference = full - control;
  summary.append(node("p", `Полный пакет к контролю · ${signedKg(difference)}.`));
  const groups = comparison.packageGroups;
  if (!groups.length) return summary;
  const list = node("ul", undefined, "evolution-list");
  let sum = 0;
  let allFeasible = true;
  groups.forEach((label, index) => {
    const separate = fuel(`group-${index}`);
    if (separate === undefined) {
      list.append(node("li", `${label} · оценка недоступна.`));
      allFeasible = false;
    } else {
      sum += separate - control;
      list.append(node("li", `${label} · ${signedKg(separate - control)}.`));
    }
  });
  if (groups.length > 1 && allFeasible) list.append(node("li", `Совместный эффект сверх суммы отдельных · ${signedKg(difference - sum, 1)}.`));
  summary.append(list);
  return summary;
}

export function mountEvolutionPanel(options: EvolutionPanelOptions) {
  const panel = document.querySelector<HTMLElement>("#evolution-panel")!;
  const families = panel.querySelector<HTMLElement>("#evolution-family")!;
  const stages = panel.querySelector<HTMLElement>("#evolution-stages")!;
  const details = panel.querySelector<HTMLElement>("#evolution-stage")!;
  const comparisonBox = panel.querySelector<HTMLElement>("#evolution-comparison")!;
  const resultBox = panel.querySelector<HTMLElement>("#evolution-results")!;
  const status = panel.querySelector<HTMLElement>("#evolution-status")!;
  const missionForm = panel.querySelector<HTMLFormElement>("#evolution-mission-form")!;
  const missionSummary = panel.querySelector<HTMLElement>("#evolution-mission-summary")!;
  const missionFields = Object.keys(DEFAULT_EVOLUTION_MISSION) as (keyof EvolutionMission)[];
  const policy = EVOLUTION_POLICY;
  panel.querySelector("#evolution-policy")!.textContent =
    `FL${policy.cruiseFL}, руление ${format(policy.taxiFuelKg)} кг. Резерв ${format(policy.contingencyFraction * 100)}%, запасной ${format(policy.alternateDistanceNm)} NM на FL${policy.alternateFL}, ожидание ${format(policy.finalReserveMin)} мин.`;

  let line = EVOLUTION_LINES.find(item => item.id === "a320") ?? EVOLUTION_LINES[0];
  let stage = line.stages.find(item => item.aircraftId === "a320ceo") ?? line.stages[0];
  let baselineId = line.defaultBaselineId;
  let mode: Mode = "fixed";
  let mission = { ...A320_EVOLUTION_MISSION };
  const missionsByLine = new Map<string, EvolutionMission>();
  let pending: AbortController | undefined;
  const scenarioByBaseline = new Map<string, Values>();
  const editorScenarios = new Map<string, { values: Values; mode: Mode }>();

  function stageForBaseline(): EvolutionStage {
    return line.stages.find(item => item.aircraftId === baselineId)!;
  }

  function cancelComparison(): void {
    pending?.abort();
    pending = undefined;
    status.replaceChildren();
    resultBox.hidden = true;
    resultBox.replaceChildren();
  }

  function updateMission(value: EvolutionMission): boolean {
    const changed = missionFields.some(key => mission[key] !== value[key]);
    if (changed) cancelComparison();
    mission = { ...value };
    for (const key of missionFields) {
      const input = missionForm.elements.namedItem(key) as HTMLInputElement;
      input.value = String(mission[key]);
    }
    missionSummary.textContent =
      `${format(mission.distanceNm, 1)} NM · ${format(mission.passengers)} пасс. · M ${format(mission.cruiseMach, 3)}`;
    return changed;
  }

  function useLine(next: typeof line): void {
    if (line.id === next.id) return;
    missionsByLine.set(line.id, mission);
    line = next;
    updateMission(missionsByLine.get(next.id) ?? (next.id === "a320" ? A320_EVOLUTION_MISSION : DEFAULT_EVOLUTION_MISSION));
  }

  function runComparison(comparison: Comparison): void {
    cancelComparison();
    const request = new AbortController();
    pending = request;
    const comparisonMission = { ...mission };
    const comparedLine = line.id;
    const comparedStage = stage.id;
    const sourceIds = new Set([comparedStage, ...comparison.cases.map(item => item.configurationId)]);
    const sources = line.stages.filter(item => sourceIds.has(item.id)).map(({ id, sources, provenance }) => ({
      stageId: id, sources, provenance,
    }));
    const label = node("span", `Расчёт сравнения · 0 из ${comparison.cases.length}`);
    const progress = node("progress");
    progress.setAttribute("aria-label", "Ход расчёта сравнения");
    progress.max = comparison.cases.length;
    progress.value = 0;
    status.append(label, progress);

    void options.compare(comparison.cases, comparisonMission, {
      signal: request.signal,
      onProgress(completed, total) {
        if (pending !== request) return;
        label.textContent = `Расчёт сравнения · ${completed} из ${total}`;
        progress.max = total;
        progress.value = completed;
      },
    }).then(results => {
      if (pending !== request) return;
      pending = undefined;
      status.textContent = "Сравнение готово.";
      const snapshot = {
        schemaVersion: 1, modelRevision: options.modelRevision,
        lineId: comparedLine, stageId: comparedStage,
        mission: comparisonMission, policy: EVOLUTION_POLICY,
        createdAt: new Date().toISOString(), sources, note: comparison.resultNote, cases: comparison.cases, results,
      };
      resultBox.replaceChildren(
        heading("evolution-results-heading", "Результаты общей миссии"),
        ...(comparison.resultNote ? [node("p", comparison.resultNote, "evolution-note")] : []),
        resultsTable(comparison.cases, results),
        differences(comparison, results),
        resultsDetails(comparison.cases, results),
        action("Скачать снимок JSON", () => saveSnapshot(snapshot, comparedStage)),
      );
      resultBox.hidden = false;
      resultBox.scrollIntoView({ block: "nearest" });
    }).catch((error: unknown) => {
      if (pending !== request) return;
      pending = undefined;
      status.textContent = error instanceof Error ? error.message : "Расчёт не завершён.";
    });
  }

  function futureValues(): Values {
    return scenarioByBaseline.get(baselineId) ?? Object.fromEntries(
      futureOptionsFor(baselineId).map(option => [option.id, option.leverValue]),
    );
  }

  function futureParts(): string[] {
    const values = futureValues();
    const base = defaults(definitionForStage(stageForBaseline()));
    return [...new Set(CONTROLS
      .filter(control => values[control.id] !== undefined && values[control.id] !== base[control.id])
      .flatMap(control => control.parts))];
  }

  function previewFuture(): void {
    options.previewStage?.(stageForBaseline(), mission, futureParts());
  }

  function packageComparison(): Comparison {
    const base = stageForBaseline();
    const values = futureValues();
    const options = futureOptionsFor(baselineId);
    const baseValues = defaults(definitionForStage(base));
    const groups = options.filter(option => values[option.id] !== undefined && values[option.id] !== baseValues[option.id])
      .map(option => ({ label: option.label, values: { [option.id]: values[option.id] } }));
    const customValues = Object.fromEntries(Object.entries(values)
      .filter(([id, value]) => value !== baseValues[id] && !options.some(option => option.id === id)));
    if (Object.keys(customValues).length) groups.push({ label: "Дополнительные правки редактора", values: customValues });
    const control = namedCase(base, "control", mode, {}, "Контроль без изменений");
    const cases = [
      ...(mode === "redesign" ? [namedCase(base, "serial", "fixed", {}, `${base.label} · серийная геометрия`)] : []),
      control,
      ...groups.map((group, index) => namedCase(base, `group-${index}`, mode, group.values, group.label)),
      { ...namedCase(base, "package", mode, values, "Полный пакет"), stageId: stage.id },
    ];
    return { cases, packageGroups: groups.map(group => group.label) };
  }

  function withSelect(label: string, items: { id: string; label: string }[], selected: string, callback: (id: string) => void) {
    const field = node("label", undefined, "evolution-select");
    const select = node("select");
    for (const item of items) {
      const option = node("option", item.label);
      option.value = item.id;
      select.append(option);
    }
    select.value = selected;
    select.addEventListener("change", () => callback(select.value));
    field.append(node("span", label), select);
    return field;
  }

  function futureControls(): HTMLElement {
    const content = node("div");
    content.append(
      withSelect("Платформа", line.stages.flatMap(item => item.aircraftId && line.baselineIds.includes(item.aircraftId)
        ? [{ id: item.aircraftId, label: item.label }] : []), baselineId, id => {
        if (id === baselineId) return;
        baselineId = id;
        cancelComparison();
        renderComparison();
        comparisonBox.querySelector("select")?.focus({ preventScroll: true });
        previewFuture();
      }),
      withSelect("Режим расчёта", [
        { id: "fixed", label: modes.fixed }, { id: "redesign", label: modes.redesign },
      ], mode, id => {
        mode = id as Mode;
        cancelComparison();
      }),
    );
    const controls = futureOptionsFor(baselineId);
    const current = futureValues();
    for (const option of controls) {
      const row = node("div", undefined, "evolution-option");
      const enabled = node("input");
      enabled.type = "checkbox";
      enabled.id = `evolution-enable-${option.id}`;
      const numeric = typeof option.leverValue === "number";
      enabled.checked = numeric ? Number(current[option.id]) > 0 : current[option.id] === true;
      const title = node("label", option.unit ? `${option.label}, ${option.unit}` : option.label);
      title.htmlFor = enabled.id;
      const assumption = node("small", option.assumptions, "evolution-note");
      assumption.id = `evolution-assumption-${option.id}`;
      enabled.setAttribute("aria-describedby", assumption.id);
      row.append(enabled, title);
      const value = node("input");
      if (numeric) {
        value.type = "number";
        value.min = String(option.min ?? 0);
        value.max = String(Math.max(option.max ?? 0, Number(current[option.id]) || 0));
        value.step = String(option.step ?? "any");
        value.value = String(enabled.checked ? current[option.id] : option.leverValue);
        value.disabled = !enabled.checked;
        value.required = true;
        value.setAttribute("aria-label", `${title.textContent} · величина изменения`);
        value.setAttribute("aria-describedby", assumption.id);
        row.append(value);
      }
      row.append(assumption);
      const store = () => {
        scenarioByBaseline.set(baselineId, {
          ...futureValues(), [option.id]: numeric ? enabled.checked ? value.valueAsNumber : 0 : enabled.checked,
        });
        cancelComparison();
      };
      enabled.addEventListener("change", () => {
        if (numeric) {
          value.disabled = !enabled.checked;
          if (!value.validity.valid || !Number.isFinite(value.valueAsNumber)) value.value = String(option.leverValue);
        }
        store();
      });
      value.addEventListener("input", () => {
        cancelComparison();
        if (value.validity.valid && Number.isFinite(value.valueAsNumber)) store();
      });
      content.append(row);
    }
    const appliedOptions = new Set<string>(controls.map(option => option.id));
    const baseValues = defaults(definitionForStage(stageForBaseline()));
    const other = CONTROLS.filter(control => !appliedOptions.has(control.id) &&
      current[control.id] !== undefined && current[control.id] !== baseValues[control.id]);
    if (other.length) content.append(node("p", `Правки из редактора · ${other.map(control => control.label).join(", ")}.`, "evolution-note"));

    function validate(): boolean {
      return Array.from(content.querySelectorAll("input[type=number]:not(:disabled)")).every(box => (box as HTMLInputElement).reportValidity());
    }

    const buttons = node("div", undefined, "evolution-controls");
    buttons.append(
      action("Рассчитать пакет", () => { if (validate()) runComparison(packageComparison()); }, true),
      action("Открыть в редакторе", () => {
        if (!validate()) return;
        const values = futureValues();
        const base = stageForBaseline();
        const parts = futureParts();
        editorScenarios.set(baselineId, { values: { ...baseValues, ...values }, mode });
        options.openScenario(base, mission, values, { stageId: stage.id, label: stage.label, parts, mode });
      }),
    );
    content.append(buttons);
    return content;
  }

  function renderComparison(): void {
    if (stage.kind === "future") {
      comparisonBox.hidden = false;
      comparisonBox.replaceChildren(heading("evolution-comparison-heading", "Пакет изменений"), futureControls());
      return;
    }
    const available = line.comparisons.filter(item => item.fromStageId === stage.id || item.toStageId === stage.id);
    comparisonBox.hidden = available.length === 0;
    if (!available.length) {
      comparisonBox.replaceChildren();
      return;
    }
    comparisonBox.replaceChildren(heading("evolution-comparison-heading", "Сравнение конфигураций"));
    const path = line.comparisonPath;
    if (path?.stageIds.includes(stage.id) && path.stageIds.slice(1).every((id, i) => line.comparisons.some(pair =>
      pair.fromStageId === path.stageIds[i] && pair.toStageId === id && pair.status === "model-comparison"))) {
      comparisonBox.append(action("Сравнить три поколения", () => runComparison({
        cases: path.stageIds.map(id => namedCase(line.stages.find(item => item.id === id)!, id)),
        resultNote: path.resultNote,
      }), true));
    }
    for (const pair of available) {
      const from = line.stages.find(item => item.id === pair.fromStageId)!;
      const to = line.stages.find(item => item.id === pair.toStageId)!;
      comparisonBox.append(
        node("h4", pair.status === "parallel" ? `${from.label} и ${to.label}` : `${from.label} → ${to.label}`),
        node("p", pair.detail, "evolution-note"),
      );
      if (pair.status !== "withheld") {
        const label = pair.status === "parallel" ? "Сравнить исполнения" : "Сравнить на общей миссии";
        comparisonBox.append(action(label, () => runComparison({
          cases: [namedCase(from, from.id), namedCase(to, to.id)],
          resultNote: path?.resultNote,
        }), true));
      }
    }
  }

  function renderStage(): void {
    details.replaceChildren(
      heading("evolution-stage-heading", stage.label),
      node("p", stage.relationship === "parallel" ? "Параллельное исполнение" : stageKind[stage.kind], "evolution-note"),
      node("p", stage.description),
      node("p", stage.provenance.detail, "evolution-note"),
      ...stageDetails(stage),
    );
    if (stage.provenance.nextStep) details.append(node("p", stage.provenance.nextStep, "evolution-note"));
    if (stage.aircraftId) {
      const buttons = node("div", undefined, "evolution-controls");
      buttons.append(action("Открыть в редакторе", () => options.openStage(stage, mission)));
      details.append(buttons);
    }
    renderComparison();
  }

  function renderNavigation(): void {
    families.replaceChildren(...EVOLUTION_LINES.map(item => {
      const button = action(item.label, () => {
        if (line.id === item.id) return;
        useLine(item);
        baselineId = line.defaultBaselineId;
        const initialStage = line.stages.find(candidate => candidate.aircraftId === baselineId) ?? line.stages[0];
        selectStage(initialStage);
        families.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
      });
      button.setAttribute("aria-pressed", String(item.id === line.id));
      return button;
    }));
    stages.replaceChildren(...line.stages.map(item => {
      const button = action(item.label, () => {
        if (item.id === stage.id) return;
        selectStage(item);
        stages.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
      });
      button.dataset.kind = item.kind;
      button.dataset.stageId = item.id;
      button.setAttribute("aria-pressed", String(item.id === stage.id));
      return button;
    }));
  }

  function selectStage(selected: EvolutionStage): void {
    stage = selected;
    if (stage.aircraftId && line.baselineIds.includes(stage.aircraftId)) baselineId = stage.aircraftId;
    cancelComparison();
    renderNavigation();
    renderStage();
    if (stage.kind === "future") previewFuture();
    else if (stage.aircraftId) options.previewStage?.(stage, mission);
  }

  missionForm.addEventListener("submit", event => {
    event.preventDefault();
    const updated = { ...mission };
    for (const key of missionFields) {
      updated[key] = (missionForm.elements.namedItem(key) as HTMLInputElement).valueAsNumber;
    }
    if (updateMission(updated)) options.onMissionChange?.(mission, line.id);
  });

  updateMission(mission);
  renderNavigation();
  renderStage();

  return {
    setOpen(open: boolean) {
      if (!open && pending) cancelComparison();
      panel.hidden = !open;
      document.body.classList.toggle("evolution-mode", open);
    },
    isOpen: () => !panel.hidden,
    setActiveConfiguration(id: string) {
      const match = EVOLUTION_LINES.find(item => item.stages.some(candidate => candidate.aircraftId === id));
      if (!match) return;
      if (line.id === match.id && (stage.aircraftId === id || (stage.kind === "future" && baselineId === id))) return;
      if (stage.kind === "archive" && line.id === match.id && !panel.hidden) return;
      useLine(match);
      baselineId = line.baselineIds.includes(id) ? id : line.defaultBaselineId;
      stage = line.stages.find(item => item.aircraftId === id)!;
      cancelComparison();
      renderNavigation();
      renderStage();
    },
    setMission: updateMission,
    setScenario(values: Values, configurationId = baselineId, acceptedMode = mode) {
      if (configurationId !== baselineId || stage.kind !== "future") return;
      const previous = futureValues();
      const base = defaults(definitionForStage(stageForBaseline()));
      const accepted = { ...base, ...values };
      const oldEditor = editorScenarios.get(configurationId);
      editorScenarios.set(configurationId, { values: accepted, mode: acceptedMode });
      const localChanges = oldEditor ? Object.fromEntries(Object.entries(previous)
        .filter(([key, value]) => value !== oldEditor.values[key])) : {};
      const next = { ...accepted, ...localChanges };
      const nextMode = oldEditor && mode !== oldEditor.mode ? mode : acceptedMode;
      const unchanged = Object.entries(next).every(([key, value]) => value === (previous[key] ?? base[key]));
      if (unchanged && mode === nextMode) return;
      const refresh = !resultBox.hidden || Boolean(pending);
      scenarioByBaseline.set(configurationId, next);
      mode = nextMode;
      cancelComparison();
      renderComparison();
      if (refresh && !panel.hidden) runComparison(packageComparison());
    },
  };
}
