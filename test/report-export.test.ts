import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { inflateRawSync } from "node:zlib";
import { contextFor } from "../src/aircraft/contextFor.ts";
import type { AircraftDefinition } from "../src/definition.ts";
import { evaluate, type Evaluation } from "../src/evaluate.ts";
import { evaluateConfiguration } from "../src/integration/configuration.ts";
import { layoutFor, presetFor, seatsInLayout, withCabinLayout, type CabinLayout } from "../src/integration/flightcost.ts";
import { AIRCRAFT, AIRCRAFT_LABEL } from "../web/aircraftCatalog.ts";
import { controlsFor, defaults, isChanged, leversFor, type Control, type Mode, type Values } from "../web/controls.ts";
import { FLIGHTCOST_TU214_V1 } from "../web/flightCostTu214V1.ts";
import { evaluateRedesignRequest, restoreRedesignResult, type RedesignRequest } from "../web/redesignWorkerProtocol.ts";
import { reportDocument } from "../web/reports/document.ts";
import { buildDocx } from "../web/reports/docx.ts";
import { buildPdf } from "../web/reports/pdf.ts";
import { createReportSnapshot } from "../web/reports/snapshot.ts";
import { installationLimits } from "../web/scene/aircraft.ts";
import packageInfo from "../package.json" with { type: "json" };

const output = process.env.REPORT_EXPORT_OUT;
const matrix = process.env.REPORT_EXPORT_MATRIX ?? (output ? "fixed" : "");
const extractPdf = process.env.REPORT_EXPORT_PDF_TEXT === "1"; // Requires Poppler’s pdftotext.
const createdAt = "2026-11-30T12:00:00.000Z";
const fonts = {
  regular: readFileSync(new URL("../web/reports/fonts/ReportSans-Regular.ttf", import.meta.url)).toString("base64"),
  bold: readFileSync(new URL("../web/reports/fonts/ReportSans-Semibold.ttf", import.meta.url)).toString("base64"),
};
const baselines = new Map<string, Evaluation>();
const definitions: Record<string, AircraftDefinition> = { ...AIRCRAFT, [FLIGHTCOST_TU214_V1.id]: FLIGHTCOST_TU214_V1 };
const catalogueId = (id: string) => id === FLIGHTCOST_TU214_V1.id ? "tu214-ps90a" : id;
type Calculation = ReturnType<typeof evaluateConfiguration>;

function cabinDefinition(aircraftId: string, layout = layoutFor(catalogueId(aircraftId))): AircraftDefinition {
  const definition = definitions[aircraftId];
  return layout ? withCabinLayout(definition, layout) : definition;
}

function calculate(aircraftId: string, configuration: AircraftDefinition, mode: Mode, values: Values): Calculation {
  let base = baselines.get(aircraftId);
  if (!base) {
    const d = definitions[aircraftId];
    base = evaluate(d, [], contextFor(d));
    baselines.set(aircraftId, base);
  }
  return evaluateConfiguration(configuration, leversFor(configuration, values), mode, base);
}

function mountLimit(definition: AircraftDefinition): number {
  return Math.floor(installationLimits(definition).raise * 100) / 100;
}

function keepsEngineClearance({ ev }: Calculation): boolean {
  return ev.definition.engine.nacelleRaiseM <= mountLimit(ev.definition);
}

function controlValues(control: Control, def: AircraftDefinition, limit: number): (number | boolean)[] {
  const base = control.base(def);
  if (control.kind === "toggle") return [!base];
  const max = control.id === "raise" ? Math.min(control.max, limit) : control.max;
  const count = Math.floor((max - control.min) / control.step + 1e-8) + 1;
  return Array.from({ length: count }, (_, i) => Number((control.min + i * control.step).toFixed(6)))
    .filter(value => isChanged(control, def, value))
    .sort((a, b) => Math.abs(a - Number(base)) - Math.abs(b - Number(base)) || b - a);
}

function changeOne(
  aircraftId: string, configuration: AircraftDefinition, mode: Mode, control: Control, limit: number,
) {
  const values = defaults(configuration);
  const machUsesLrc = control.id === "mach" && values.lrc === true;
  if (machUsesLrc) values.lrc = false;
  let rejected = 0;
  for (const value of controlValues(control, configuration, limit)) {
    values[control.id] = value;
    const calculation = calculate(aircraftId, configuration, mode, values);
    if (keepsEngineClearance(calculation)) {
      return { values, calculation, expected: machUsesLrc ? [control.id, "lrc"] : [control.id], rejected };
    }
    rejected++;
  }
  assert.fail(`${aircraftId}/${mode}/${control.id} has no accepted non-default UI value (${rejected} mount rejections)`);
}

function assertCopy(side: ReturnType<typeof createReportSnapshot>["base"], ev: Evaluation) {
  assert.equal(side.metrics.oewKg, ev.oewKg);
  assert.equal(side.metrics.mtowKg, ev.definition.weights.mtowKg);
  assert.equal(side.engine, ev.definition.engine.name);
  assert.equal(side.layoutId, ev.definition.cabinLayout?.id ?? null);
  assert.equal(side.seats, ev.definition.systems.seats);
  assert.equal(side.metrics.tripFuelKg, ev.missionResult.feasible ? ev.tripFuelKg : null);
  assert.equal(side.metrics.tripAndTaxiKg, ev.missionResult.feasible ? ev.tripFuelKg + ev.missionAssumptions.taxiFuelKg : null);
  assert.equal(side.mission.distanceNm, ev.mission.distanceNm);
  assert.equal(side.mission.requestedPax, ev.seats);
  assert.equal(side.mission.carriedPax, ev.seatsCarried);
  assert.equal(side.mission.requestedPayloadKg, ev.payloadRequestedKg);
  assert.equal(side.mission.carriedPayloadKg, ev.payloadKg);
  assert.equal(side.mission.feasible, ev.missionResult.feasible);
  assert.deepEqual(side.constraints.map(c => [c.id, c.status]), ev.constraints.map(c => [c.id, c.status]));
}

function readWordDocument(file: Buffer): string {
  let offset = 0;
  while (offset + 30 < file.length && file.readUInt32LE(offset) === 0x04034b50) {
    const compressedSize = file.readUInt32LE(offset + 18);
    const nameSize = file.readUInt16LE(offset + 26);
    const extraSize = file.readUInt16LE(offset + 28);
    const name = file.toString("utf8", offset + 30, offset + 30 + nameSize);
    const dataStart = offset + 30 + nameSize + extraSize;
    if (name === "word/document.xml") {
      const data = file.subarray(dataStart, dataStart + compressedSize);
      const compression = file.readUInt16LE(offset + 8);
      assert.ok(compression === 0 || compression === 8, `Unsupported DOCX zip method ${compression}`);
      return (compression === 8 ? inflateRawSync(data) : data).toString("utf8");
    }
    offset = dataStart + compressedSize;
  }
  assert.fail("DOCX ZIP has no word/document.xml");
}

function normalize(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

function checkRenderedText(text: string, expected: readonly string[], label: string) {
  const flat = normalize(text);
  for (const item of expected) assert.ok(flat.includes(normalize(item)), `${label}: missing "${item}"`);
  assert.doesNotMatch(flat, /\b(?:NaN|Infinity|undefined)\b/, label);
}

async function generate(
  aircraftId: string, configuration: AircraftDefinition, mode: Mode, values: Values, name: string,
  calculation: Calculation, expectedChanges: readonly string[], scenario?: { id: string; title: string },
) {
  const id = `${aircraftId}-${name}-${mode}`;
  const snapshot = createReportSnapshot({
    id, createdAt, modelVersion: packageInfo.version, aircraftId: catalogueId(aircraftId),
    aircraftLabel: AIRCRAFT_LABEL[aircraftId] ?? definitions[aircraftId].label,
    configuration, mode, values, scenario, calculation,
  });
  assert.equal(snapshot.id, id);
  assert.equal(snapshot.mode, mode);
  assert.deepEqual(snapshot.scenario, scenario ?? null);
  assertCopy(snapshot.base, calculation.base);
  assertCopy(snapshot.variant, calculation.ev);
  assert.deepEqual(snapshot.changes.map(change => change.id).sort(), [...expectedChanges].sort());
  assert.equal(new Set(snapshot.changes.map(change => change.requirementId)).size, snapshot.changes.length);
  for (const change of snapshot.changes) {
    assert.equal(change.value, values[change.id], `${id}/${change.id}`);
    assert.ok(change.requirementId, `${id}/${change.id}: missing requirement id`);
  }
  assert.equal(snapshot.redesign?.converged, calculation.redesign?.converged);
  assert.equal(snapshot.redesign?.iterations, calculation.redesign?.iterations);

  const requirementIds = snapshot.changes.flatMap(change => change.id === "harness"
    ? ["EWIS-01.1", "EWIS-01.2", "EWIS-01.3", "EWIS-01.4"]
    : [change.requirementId]);
  if (snapshot.cabinChanged) requirementIds.push("OAC-cabin");
  const pdfDescription = reportDocument(snapshot, "pdf");
  const wordDescription = reportDocument(snapshot, "docx");
  assert.equal(pdfDescription.id, id);
  assert.equal(wordDescription.id, id);
  for (const document of [pdfDescription, wordDescription]) {
    const conditions = document.sections.find(section => section.title === "Условия сравнения");
    const inputs = conditions?.blocks.find(block => block.kind === "table");
    const seats = inputs?.rows.find(row => row[0] === "Мест в расчётной компоновке");
    assert.deepEqual(seats?.slice(1), [String(calculation.base.definition.systems.seats), String(calculation.ev.definition.systems.seats)], id);
    const results = document.sections.find(section => section.title === "База и вариант");
    const metrics = results?.blocks.find(block => block.kind === "table");
    const trip = metrics?.rows.find(row => row[0] === "Рейсовое топливо, кг");
    assert.ok(trip, `${id}: missing trip fuel row`);
    if (!snapshot.missionComparison.comparable) assert.equal(trip[3], "Недоступно", id);
    if (!calculation.ev.missionResult.feasible) assert.equal(trip[2], "Нет данных", id);
  }
  const pdf = Buffer.from(buildPdf(pdfDescription, fonts));
  const word = Buffer.from(await buildDocx(wordDescription));
  assert.equal(pdf.toString("ascii", 0, 5), "%PDF-", id);
  assert.match(pdf.toString("latin1"), /\/ToUnicode\b/, id);
  assert.match(pdf.toString("latin1"), /\/Type \/Page\b/, id);
  const xml = readWordDocument(word);
  assert.match(xml, /<w:document[\s>]/, id);
  const wordText = xml.replace(/<[^>]+>/g, " ").replace(/&(amp|quot|apos|lt|gt);/g, (_, entity: string) =>
    ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" })[entity]!);
  const sharedText = [id, "Мест в расчётной компоновке", ...requirementIds];
  if (!snapshot.variant.mission.feasible) sharedText.push("Невыполнима");
  if (snapshot.redesign?.converged === false) sharedText.push("Итерации не сошлись");
  checkRenderedText(wordText, [...sharedText, wordDescription.title, ...wordDescription.sections.map(section => section.title)], `${id}.docx`);
  if (extractPdf) {
    const pdfText = execFileSync("pdftotext", ["-enc", "UTF-8", "-", "-"], { input: pdf, encoding: "utf8" });
    checkRenderedText(pdfText, [...sharedText, pdfDescription.title, ...pdfDescription.sections.map(section => section.title)], `${id}.pdf`);
  }
  if (output) {
    mkdirSync(output, { recursive: true });
    writeFileSync(join(output, `${id}.pdf`), pdf);
    writeFileSync(join(output, `${id}.docx`), word);
  }
  return snapshot;
}

test("Report exports preserve neutral, changed-demand, infeasible and redesigned calculations", async () => {
  const a320 = "a320ceo";
  const a320Config = cabinDefinition(a320);
  const neutral = defaults(a320Config);
  const report = await generate(a320, a320Config, "fixed", neutral, "neutral", calculate(a320, a320Config, "fixed", neutral), []);
  assert.equal(report.missionComparison.comparable, true);
  assert.equal(report.base.metrics.oewKg, report.variant.metrics.oewKg);
  assert.equal(report.base.metrics.tripFuelKg, report.variant.metrics.tripFuelKg);

  const stretch: Values = { ...neutral, rows: 9 };
  const mismatch = await generate(a320, a320Config, "fixed", stretch, "mismatch", calculate(a320, a320Config, "fixed", stretch), ["rows"]);
  assert.ok(mismatch.variant.mission.requestedPax > mismatch.variant.mission.carriedPax);
  assert.notEqual(mismatch.base.mission.carriedPayloadKg, mismatch.variant.mission.carriedPayloadKg);
  assert.equal(mismatch.variant.mission.feasible, true);
  assert.equal(mismatch.missionComparison.comparable, false);
  assert.ok(mismatch.missionComparison.reason);

  const classic = "b737-300";
  const classicConfig = cabinDefinition(classic);
  const extreme = { rows: 12, mach: 0.84, t4: 1350, compEff: 0.83, turbEff: 0.83, cooling: 24 };
  const extremeValues = { ...defaults(classicConfig), ...extreme };
  const unfinished = calculate(classic, classicConfig, "fixed", extremeValues);
  assert.ok(keepsEngineClearance(unfinished));
  const infeasible = await generate(classic, classicConfig, "fixed", extremeValues, "infeasible", unfinished, Object.keys(extreme));
  assert.equal(infeasible.variant.mission.feasible, false);
  assert.equal(infeasible.missionComparison.comparable, false);
  assert.ok(infeasible.missionComparison.reason);
  assert.ok(infeasible.variant.constraints.some(c => c.id === "mission-distance" && c.status === "violation"));

  const harness: Values = { ...neutral, harness: 40 };
  const wired = await generate(a320, a320Config, "fixed", harness, "ewis", calculate(a320, a320Config, "fixed", harness), ["harness"],
    { id: "ewis", title: "Лёгкая кабельная сеть" });
  assert.equal(wired.missionComparison.comparable, true);
  assert.equal(wired.changes[0].requirementId, "EWIS-01");
  const harnessMass = wired.base.metrics.harnessKg;
  assert.ok(harnessMass !== null && harnessMass > 0);
  assert.ok(wired.variant.metrics.harnessKg !== null && Math.abs(wired.variant.metrics.harnessKg - harnessMass * 0.6) < 1e-6);

  const wing: Values = { ...neutral, compositeBox: true };
  const resized = await generate(a320, a320Config, "redesign", wing, "composite", calculate(a320, a320Config, "redesign", wing), ["compositeBox"],
    { id: "composite", title: "Композитное крыло" });
  assert.equal(resized.redesign?.converged, true);
  assert.ok(resized.variant.metrics.mtowKg !== null && resized.base.metrics.mtowKg !== null);
  assert.ok(resized.variant.metrics.mtowKg < resized.base.metrics.mtowKg);
});

test("Export uses the accepted evolution mission and applied controls", () => {
  const aircraftId = "a320ceo";
  const definition = cabinDefinition(aircraftId);
  const request: RedesignRequest = {
    id: 1,
    definition,
    baseDefinition: AIRCRAFT[aircraftId],
    values: { ...defaults(definition), mach: 0.84, harness: 25 },
    mode: "fixed",
    evolution: { distanceNm: 810, cruiseMach: 0.78, passengers: 181, massPerPaxKg: 95, cargoKg: 0 },
  };
  const calculation = restoreRedesignResult(evaluateRedesignRequest(request), request);
  assert.ok(calculation.evolution);
  assert.equal(calculation.evolutionControlFeasible, false);
  const snapshot = createReportSnapshot({
    id: "evolution-cabin-limit", createdAt, modelVersion: packageInfo.version, aircraftId, aircraftLabel: "A320ceo",
    configuration: definition, mode: "fixed", values: request.values, calculation,
    missionFeasibility: { base: calculation.evolutionControlFeasible, variant: calculation.evolution.feasible },
  });
  assert.deepEqual(snapshot.changes.map(change => change.id), ["harness"]);
  assert.equal(snapshot.variant.method.cruiseMach, 0.78);
  assert.equal(snapshot.variant.mission.requestedPax, 181);
  assert.equal(snapshot.variant.mission.carriedPax, 180);
  assert.equal(snapshot.variant.mission.feasible, false);
  assert.equal(snapshot.variant.metrics.tripFuelKg, null);
  assert.equal(snapshot.missionComparison.comparable, false);
});

// REPORT_EXPORT_MATRIX=fixed exercises the whole fixed matrix and a redesign per aircraft;
// REPORT_EXPORT_MATRIX=all adds every aircraft × lever in redesign mode.
// REPORT_EXPORT_AIRCRAFT optionally limits a process to a comma-separated catalog subset.
test("Report export acceptance matrix covers the catalog cabins and applicable controls", { skip: !matrix }, async t => {
  assert.ok(matrix === "fixed" || matrix === "all", "REPORT_EXPORT_MATRIX must be fixed or all");
  const aircraftIds = process.env.REPORT_EXPORT_AIRCRAFT?.split(",") ?? Object.keys(definitions);
  assert.ok(aircraftIds.every(id => Object.hasOwn(definitions, id)));
  assert.equal(new Set(aircraftIds).size, aircraftIds.length);
  let cabins = 0;
  let fixedPairs = 0;
  let redesignPairs = 0;
  let rejectedValues = 0;
  let infeasibleCases = 0;
  let unconvergedCases = 0;

  for (const aircraftId of aircraftIds) {
    await t.test(aircraftId, async () => {
      const layouts: readonly (CabinLayout | undefined)[] = presetFor(catalogueId(aircraftId))?.layouts ?? [undefined];
      for (const layout of layouts) {
        const configuration = cabinDefinition(aircraftId, layout);
        const initial = defaults(configuration);
        const baseline = calculate(aircraftId, configuration, "fixed", initial);
        assert.equal(baseline.ev.seats, layout ? seatsInLayout(layout) : configuration.systems.seats);
        await generate(aircraftId, configuration, "fixed", initial, `cabin-${layout?.id ?? "stock"}`, baseline, []);
        cabins++;
      }

      const configuration = cabinDefinition(aircraftId);
      const applicable = controlsFor(configuration);
      const limits = {
        fixed: mountLimit(configuration),
        redesign: mountLimit(calculate(aircraftId, configuration, "redesign", defaults(configuration)).ev.definition),
      };
      for (const mode of ["fixed", "redesign"] as const) {
        const controls: Control[] = mode === "fixed" || matrix === "all" ? applicable : applicable.filter(control => control.id === "compositeBox");
        assert.ok(controls.length, `${aircraftId}/${mode}`);
        for (const control of controls) {
          const selected = changeOne(aircraftId, configuration, mode, control, limits[mode]);
          const report = await generate(aircraftId, configuration, mode, selected.values, `control-${control.id}`, selected.calculation, selected.expected);
          rejectedValues += selected.rejected;
          infeasibleCases += Number(!report.variant.mission.feasible);
          unconvergedCases += Number(report.redesign?.converged === false);
          if (mode === "fixed") fixedPairs++;
          else redesignPairs++;
        }
      }
    });
  }
  t.diagnostic(`Cabins: ${cabins}, fixed pairs: ${fixedPairs}, redesigned pairs: ${redesignPairs}, rejected trial positions: ${rejectedValues}, infeasible missions: ${infeasibleCases}, unconverged redesigns: ${unconvergedCases}`);
  const configs = aircraftIds.map(id => definitions[id]);
  const expectedPairs = configs.reduce((count, def) => count + controlsFor(def).length, 0);
  assert.equal(cabins, aircraftIds.reduce((count, id) => count + (presetFor(catalogueId(id))?.layouts.length ?? 1), 0));
  assert.equal(fixedPairs, expectedPairs);
  assert.equal(redesignPairs, matrix === "all" ? expectedPairs : configs.length);
});
