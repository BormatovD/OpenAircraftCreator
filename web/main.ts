import { inspectFleet, fleetDoors } from "./scene/fleetReview.ts";
import "./style.css";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { isSuspensionHardware } from "./scene/pylonGeometry.ts";
import { pylonFor } from "./scene/pylonPackages.ts";
import { AIRCRAFT, AIRCRAFT_CHOICES, AIRCRAFT_LABEL, typeOf } from "./aircraftCatalog.ts";
import { FLIGHTCOST_TU214_V1 } from "./flightCostTu214V1.ts";
import { bindAircraftPickers } from "./aircraftPickers.ts";
import { aircraftTypeForPath, renderAircraftDetails } from "./aircraftDetails.ts";
import { contextFor } from "../src/aircraft/contextFor.ts";
import { type ConstraintResult } from "../src/constraints.ts";
import { constraintsForPart, constraintTints, isReferenceConstraint } from "./constraintPresentation.ts";
import { type AircraftDefinition } from "../src/definition.ts";
import { type Evaluation, evaluate } from "../src/evaluate.ts";
import { type MassNode, NODES } from "../src/mass/massTree.ts";
import { evaluateConfiguration } from "../src/integration/configuration.ts";
import { setupReportExport } from "./reports/export.ts";
import { createReportSnapshot, type ReportSnapshotV1 } from "./reports/snapshot.ts";
import { engineCycle, tsfcFactor } from "../src/propulsion.ts";
import { renderMethod } from "./method.ts";
import { fetchPassport, passportRows, passportSnapshotDate, savedPassports, type Passport } from "./passport.ts";
import { fleetPackages, isFleetStyle } from "./scene/fleetPackages.ts";
import { COMBUSTORS } from "./scene/combustor.ts";
import { engineDiagram } from "./engineDiagram.ts";
import { applyReverserMotion, coreRadiusFor, lptStagesFor, nacelleStyleFor, type Spool } from "./scene/shapes.ts";
import { scenarioFamily, CONTROLS, type Control, type Mode, SCENARIOS, type Values, controlsFor, defaults, isChanged, leversFor } from "./controls.ts";
import { type AircraftModel, type Family, type Part, FAMILY, aircraftGeometryKey, buildAircraft, installedGroundClearance, installationLimits, partCenter } from "./scene/aircraft.ts";
import type { CaptainView } from "./scene/flightDeckMesh.ts";
import { applyGearBracePose } from "./scene/landingGear.ts";
import { applyGearBayPose, gearLegTravel } from "./scene/gearBay.ts";
import { applyHighLiftHinge, type HighLiftHinge } from "./scene/highLiftHinge.ts";
import { Environment, PHASES, type Phase } from "./scene/environment.ts";
import { doorFinish } from "./scene/a320DoorFinish.ts";
import { applyDoorMotion, type DoorPanel } from "./scene/a320DoorMotion.ts";
import { hiddenDoorSystems, inspectDoors, isDoorView } from "./scene/a320DoorReview.ts";
import { apuFinish } from "./scene/a320ApuFinish.ts";
import { applyApuMotion } from "./scene/a320ApuMotion.ts";
import { inspectApu, isApuView } from "./scene/a320ApuReview.ts";
import { inspectTail, isTailView } from "./scene/a320TailReview.ts";
import { inspectWing, isWingView } from "./scene/a320WingReview.ts";
import { applyTailMotion, neutralTail, tailDegrees, tailRanges, tailReading, type TailAngles, type TailControl } from "./scene/a320TailMotion.ts";
import { applyWingFinish } from "./scene/a320WingFinish.ts";
import { applySpoilerDrive } from "./scene/a320SpoilerDrive.ts";
import { inspectMainGear, isMainGearView } from "./scene/a320MainReview.ts";
import { inspectNoseGear, isNoseGearView } from "./scene/a320NoseReview.ts";
import { noseGearFinish } from "./scene/a320NoseFinish.ts";
import { inspectLeap, isLeapView } from "./scene/leapReview.ts";
import { applyLeapFinish } from "./scene/leapFinish.ts";
import { createEngineFlow } from "./scene/engineFlow.ts";
import { engineExhaustMode, engineFlowPaths } from "./scene/engineFlowLayout.ts";
import { NO_LIVERY, PLAIN_FIN, type Livery, finLiveryTexture, liveriesFor, liveryById, selectedLiveryId } from "./scene/livery.ts";
import { fuselageTexture, htailTexture, nacelleBandTexture, wingTexture } from "./scene/textures.ts";
import { interiorShadows } from "./scene/interiorShadows.ts";
import { cabinPanes } from "./scene/features.ts";
import { neoInteriorFinish, cruiseBlend, setCabinDaylight } from "./scene/neoInteriorFinish.ts";
import { paintNoseMark } from "./scene/airbusNoseMark.ts";
import { finishForTone, technicalRelief, TECHNICAL_RELIEF_SCALE_M } from "./scene/technicalFinish.ts";
import { FRA_BCN_NM, flightCostRouteAtLoad } from "../src/integration/flightcostRoute.ts";
import { FC_ORIGIN, FC_PROTOCOL, FC_VERSION, PRESETS, flightCostDesign, layoutFor, presetFor, resolveFlightCostAircraft, withCabinLayout, routeModelFor } from "../src/integration/flightcost.ts";
import { SELECTED_EXPLODE_FRACTION, fitAircraftFrame, meshFramePoints, type SceneFrameArea } from "./scene/framing.ts";
import RedesignWorker from "./redesign.worker.ts?worker&inline";
import { restoreRedesignResult, type RedesignRequest, type RedesignResponse, type EvolutionComparisonRequest,
  type EvolutionComparisonResponse, type EvolutionComparisonProgress } from "./redesignWorkerProtocol.ts";
import { type EvolutionCase, type EvolutionCaseResult, type EvolutionMission } from "./evolutionCalculation.ts";
import { type EvolutionStage } from "./evolutionCatalog.ts";
import { mountEvolutionPanel } from "./evolutionPanel.ts";

declare const __OAC_MODEL_REVISION__: string;

performance.mark("oac:module-ready");

const FAMILY_LABEL: Record<Family, string> = {
  structure: "Конструкция",
  propulsion: "Силовая установка",
  systems: "Бортовые системы",
  cabin: "Салон и эксплуатант",
};
const FAMILY_ORDER: Family[] = ["structure", "propulsion", "systems", "cabin"];
/** Цвета огней (AC 2-10-0): левый навигационный — красный, правый — зелёный, проблесковые — белые, маяки — красные. */
const LIGHTS: Record<string, string> = {
  "nav-red": "#ff2a2a",
  "nav-green": "#22ff66",
  strobe: "#ffffff",
  beacon: "#ff3b2a",
  landing: "#fff6d8",
};
const COMPOSITE_PARTS: Record<string, string> = { compositeBox: "wing.box", compositeHighLift: "wing.highLift" };

const launchParams = new URLSearchParams(window.location.search);
const typePage = aircraftTypeForPath(window.location.pathname);
const typePageTitle = document.title;
const enginePage = enginePageAt(location.pathname);
const partPage = enginePage ?? tourPageAt(location.pathname);
const explicitConfig=["ac","aircraft","engine","layout","embed"].some(key=>launchParams.has(key));
if (typePage && !["ac", "aircraft", "model"].some(key => launchParams.has(key))) {
  launchParams.set("ac", typePage);
}
const flightCostOrigin = import.meta.env.VITE_FLIGHTCOST_ORIGIN || FC_ORIGIN;
const cardPreview = launchParams.get("view") === "aircraft-preview";
if (cardPreview) document.documentElement.classList.add("aircraft-preview");
const isFlightCostEmbed = launchParams.get("embed") === "flightcost" && window.parent !== window;
const usesTu214V1 = (id: string) => isFlightCostEmbed && id === "tu214-ps90a";
const definitionFor = (id: string) => usesTu214V1(id) ? FLIGHTCOST_TU214_V1 : AIRCRAFT[id];
const aircraftLabel = (id: string) => usesTu214V1(id) && !(state.evolution && state.aircraftId === id)
  ? FLIGHTCOST_TU214_V1.label : AIRCRAFT_LABEL[id];
const hasFlightCostParams = ["ac", "aircraft", "engine", "layout"].some((key) => launchParams.has(key));
const requested = hasFlightCostParams ? resolveFlightCostAircraft(launchParams) : null;
const launchError = requested && "error" in requested ? requested.error : null;
// On an unsupported engine, keep the ICAO airframe visible but disable export
// and display the error; the visible engine is NOT claimed to be a match.
const localModel = launchParams.get("model");
const isLocalReview = !hasFlightCostParams && localModel !== null && Object.hasOwn(AIRCRAFT, localModel);
const reviewView = isLocalReview ? launchParams.get("view") : null;
const leapView = !cardPreview && localModel === "a320neo" && isLeapView(reviewView) ? reviewView : null;
const noseGearView = !cardPreview && localModel === "a320neo" && isNoseGearView(reviewView) ? reviewView : null;
const wingView = !cardPreview && localModel === "a320neo" && isWingView(reviewView) ? reviewView : null;
const mainGearView = !cardPreview && localModel === "a320neo" && isMainGearView(reviewView) ? reviewView : null;
const tailView = !cardPreview && localModel === "a320neo" && isTailView(reviewView) ? reviewView : null;
const apuView = !cardPreview && localModel === "a320neo" && isApuView(reviewView) ? reviewView : null;
const editorDoor = isLocalReview && launchParams.get("part") === "fuselage" && launchParams.has("door");
const doorView = !cardPreview && localModel === "a320neo" && isDoorView(reviewView) ? reviewView : null;
const componentView = leapView ?? noseGearView ?? mainGearView ?? wingView ?? tailView ?? apuView ?? doorView ?? (!cardPreview && reviewView==="fleet" ? "fleet":null);
// Fixed inspection views use a minimum vertical FOV so the full console
// remains visible on widescreen displays as well as in portrait.
const consoleViews = {
  panel:    { eye: [3.53, .47, 0], look: [-1.27, -.403, 0], width: 88, height: 40 },
  fcu:      { eye: [2.83, .36, 0], look: [-.57, -.070, 0], width: 78, height: 24 },
  overhead: { eye: [3.03, .27, 0], look: [-.385, .73, 0], width: 65, height: 71 },
  pedestal: { eye: [3.24, .69, 0], look: [-.32, -.90, 0], width: 45, height: 74 },
} as const;
const interiorParts = {
  seats: "furnishings", lavatory: "furnishings", galley: "operatorItems",
  cockpit: "instruments", pilot: "instruments", deck: "instruments",
  panel: "instruments", fcu: "instruments", overhead: "instruments", pedestal: "instruments",
  aisle: "furnishings", frontrow: "furnishings", passenger: "furnishings",
} as const;
type InteriorView = keyof typeof interiorParts;
type CabinZone = "all" | "front" | "mid" | "aft";
function interiorViewFor(value: string | null | undefined): InteriorView | null {
  return value && Object.hasOwn(interiorParts, value) ? value as InteriorView : null;
}
const initialId = isLocalReview ? localModel : requested && "preset" in requested ? requested.preset.aircraftId
  : enginePage && !explicitConfig ? enginePage.aircraftId
  : (hasFlightCostParams ? PRESETS.find((p) => p.icao === (launchParams.get("ac") ?? "").toUpperCase())?.aircraftId : undefined) ?? "a320ceo";
const localCabinId = isLocalReview ? layoutFor(initialId, launchParams.get("cabin") ?? undefined)?.id : undefined;
const initialLayoutId = requested && "layout" in requested ? requested.layout.id
  : localCabinId ?? presetFor(initialId)?.defaultLayoutId ?? AIRCRAFT[initialId].cabinLayout?.id ?? "";

interface EvolutionEditorContext {
  stageId: string;
  label: string;
  mission: EvolutionMission;
  parts: readonly string[];
  scenario: boolean;
}
let evolutionPanel: ReturnType<typeof mountEvolutionPanel> | undefined;

const state = {
  aircraftId: initialId,
  layoutId: initialLayoutId,
  flightCostError: launchError as string | null,
  mode: "fixed" as Mode,
  values: defaults(definitionFor(initialId)),
  scenarioId: null as string | null,
  evolution: null as EvolutionEditorContext | null,
  explode: 0,
  reverserDeployment: 0,
  phase: (componentView || editorDoor ? "parked" : "cruise") as Phase,
  /** Агрегаты, на которые сейчас указывает рычаг (наведение или перетаскивание), — остальные становятся «стеклом». */
  focus: null as Set<string> | null,
  selected: null as string | null,
  interiorView: null as InteriorView | null,
  hovered: null as string | null,
  busy: false,
  spin: true,
  livery: null as string | null,
  /** Нижняя панель: открыта ли и какая вкладка — группа рычагов или «Об агрегате». */
  drawerOpen: false,
  drawerTab: "" as string,
  rightTab: "pr" as string,
};
/** Разбор выбранного агрегата (0…1) — анимируется отдельно от общего ползунка. */
let selK = 0;
let selPart: string | null = null;
let selectedSide = 0;
const individualSideParts = new Set(["engines", "nacelles", "gear.main", "wing.box", "wing.highLift", "htail", "wingtips", "antiIce"]);
const ABOUT_TAB = "about";
const REVERSER_TAB = "Реверс";
const MOUNTS_TAB = "Подвеска";
const TRAVEL_TAB = "Ход механизма";
const SPOILERS_TAB = "Спойлеры";
// The preview moves only the scene, independently of the flight calculation.
const CABIN_TAB = "Компоновка";
const cabinPart = (id: string | null) => id === "furnishings" || id === "operatorItems";
const inspectingCabin = () => cabinPart(state.selected) && (state.drawerTab === CABIN_TAB || state.interiorView !== null);
const reviewingSeats = () => state.interiorView === "seats"
  && $<HTMLSelectElement>("cabin-zone").value !== "all";
const cabinView = (v = state.interiorView) => v === "passenger" || v === "frontrow" || v === "aisle";
const consoleView = (v = state.interiorView) => v && Object.hasOwn(consoleViews, v) ? consoleViews[v as keyof typeof consoleViews] : undefined;
const pilotView = (v = state.interiorView) => v === "pilot" || v === "deck" || !!consoleView(v);
const insideView = (v = state.interiorView) => pilotView(v) || cabinView(v);
const reviewingCockpit = () => state.selected === "instruments" && (state.interiorView === "cockpit" || pilotView());
type CabinServiceRole = "galley" | "lavatory";
function selectedCabinService(): CabinServiceRole | undefined {
  if (state.interiorView === "galley") return "galley";
  if (state.interiorView === "lavatory") return "lavatory";
}
function closeCabinService() {
  const service = selectedCabinService();
  if (service && $<HTMLSelectElement>("cabin-zone").value !== "all") return service;
}
const closeDetailView = () => cabinView() || reviewingCockpit() || reviewingSeats() || !!closeCabinService();
const isCockpitGlazing = (tone: unknown) => tone === "glass" || tone === "glassFrame";
const TRIM_TAB = "Стабилизатор";
const DOORS_TAB = "Двери и выходы";
const doorOptions=document.getElementById("airframe-door") as HTMLSelectElement;
if(launchParams.has("door") && Array.from(doorOptions.options).some(o=>o.value===launchParams.get("door")))
  doorOptions.value=launchParams.get("door")!;
const inspectionTravel = { gear: 1, doors:.5, highLift: 1, apu: .5, spoilers: .5, rudder:.5, elevator:17/47, trim:4/17.5 };
function isTailControl(key: string | null): key is TailControl {
  return key==="elevator" || key==="rudder" || key==="trim";
}
type InspectionMechanism = keyof typeof inspectionTravel;
const airbusFamily=(id?:string)=>!!id && /^a3(19|20|21)(neo|ceo)$/.test(id);
const neoDeck=(id?:string)=>airbusFamily(id) && !!id?.endsWith("neo");
const hasGroundSpoilers = (id: string | null) => id === "wing.highLift";
const inspectingSpoilers = (id: string | null = state.selected) => state.drawerTab === SPOILERS_TAB && hasGroundSpoilers(id);
function mechanismFor(id: string | null) {
  if (id==="htail") return "elevator";
  if (id==="vtail") return "rudder";
  if (id === "gear.main" || id === "gear.nose") return "gear";
  if (id === "wing.highLift") return "highLift";
  if (id === "apu") return "apu";
  return null;
}
function inspectedMechanism(id: string | null = state.selected): InspectionMechanism | null {
  if(state.drawerTab===DOORS_TAB && id==="fuselage")return "doors";
  if (inspectingSpoilers(id)) return "spoilers";
  if (state.drawerTab===TRIM_TAB && mechanismFor(id)==="elevator") return "trim";
  return state.drawerTab === TRAVEL_TAB ? mechanismFor(id) : null;
}
let accessTravel=0;
let exposeMounts = false;

/** Постоянные выноски — только у агрегатов тяжелее этой доли OEW; остальные — при наведении или изменении. */
const ALWAYS_LABEL_SHARE = 0.02;

const nf = (v: number, digits = 0) => v.toLocaleString("ru-RU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtKg = (kg: number) => `${nf(Math.round(kg))} кг`;
const fmtDeltaKg = (d: number) => (Math.abs(d) < 0.5 ? "" : `${d > 0 ? "+" : "−"}${nf(Math.abs(Math.round(d)))}`);
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ——— Расчёт ———
const baseCache = new Map<string, Evaluation>();
function baseOf(id: string): Evaluation {
  let e = baseCache.get(id);
  if (!e) {
    const def = definitionFor(id);
    e = evaluate(def, [], contextFor(def));
    baseCache.set(id, e);
  }
  return e;
}

type ConfigurationResult = ReturnType<typeof restoreRedesignResult>;
let result: ConfigurationResult;

function configurationDefinition(baseDef: AircraftDefinition): AircraftDefinition {
  const layout = layoutFor(state.aircraftId, state.layoutId);
  return layout ? withCabinLayout(baseDef, layout) : baseDef;
}

const editorBaseDefinition = () => state.evolution ? AIRCRAFT[state.aircraftId] : definitionFor(state.aircraftId);

// Keep the accepted controls, calculations and meshes together when an attempted
// configuration would require relocating the engine. Slider edits replace values.
function configurationState() {
  const { aircraftId, layoutId, values, scenarioId, mode, flightCostError, evolution } = state;
  return { aircraftId, layoutId, values, scenarioId, mode, flightCostError, evolution };
}
let accepted: ReturnType<typeof configurationState>;
let raiseLimit = Infinity;
let reverserLimit = 100;
let mountNotice = "";

function applyConfiguration(candidate: ConfigurationResult): void {
  const def = candidate.ev.definition;
  const limits = installationLimits(def);
  const limit = Math.floor(limits.raise * 100) / 100;
  mountNotice = "";
  if (def.engine.nacelleRaiseM > limit && accepted) {
    mountNotice = limit < 0
      ? "Изменение отклонено. При таком размере гондолы зазора до крыла недостаточно даже при нулевом подъёме."
      : `Изменение отклонено. Сначала опустите двигатель до ${Math.round(limit * 100)} см или ниже — иначе гондола окажется слишком близко к крылу.`;
    Object.assign(state, accepted);
    syncHeader();
    renderScenarios();
    return;
  }
  const changedAircraft = accepted?.aircraftId !== state.aircraftId;
  if (accepted && changedAircraft) state.reverserDeployment = 0;
  result = candidate;
  raiseLimit = limit;
  reverserLimit = limits.reverse;
  state.reverserDeployment = Math.min(state.reverserDeployment, reverserLimit / 100);
  accepted = configurationState();
  if (changedAircraft) syncAircraftTitle();
  if (!accepted.evolution && changedAircraft) evolutionPanel?.setActiveConfiguration(accepted.aircraftId);
  if (accepted.evolution?.scenario) evolutionPanel?.setScenario(accepted.values, accepted.aircraftId, accepted.mode);
}

let calculationFrame = 0;
let configurationPending = false;
let redesignWorker: Worker | null = null;
let activeRedesign: { request: RedesignRequest; started: number } | null = null;
let nextRedesignId = 0;
let waitingForRedesignFrame = false;
let redesignCompletion: Promise<"idle" | "error"> | undefined;
let resolveRedesign: ((status: "idle" | "error") => void) | undefined;

function updateRedesignStatus(status: "idle" | "pending" | "error"): void {
  if (status === "pending") {
    redesignCompletion ??= new Promise((resolve) => { resolveRedesign = resolve; });
  } else {
    resolveRedesign?.(status);
    redesignCompletion = undefined;
    resolveRedesign = undefined;
  }
  state.busy = status === "pending";
  document.body.classList.toggle("busy", state.busy);
  $("redesign-progress").hidden = !state.busy;
  const label = $("redesign-status");
  const text = state.busy ? "Пересчитываем проект…" : status === "error"
    ? "Не удалось пересчитать проект. Повторите изменение." : "";
  if (label.textContent !== text) label.textContent = text;
  label.dataset.state = status;
  const blockedExport = accepted?.evolution && accepted.mode === "redesign";
  for (const id of ["fc-copy", "fc-send"]) {
    const button = $<HTMLButtonElement>(id);
    button.disabled = state.busy || !!blockedExport;
    button.title = blockedExport ? "Для перепроектирования с заданной миссией используйте снимок сравнения" : "";
  }
  const exportStatus = $("fc-status");
  const exportNotice = "Результат перепроектирования с заданной миссией доступен в снимке сравнения.";
  if (!state.busy && blockedExport) exportStatus.textContent = exportNotice;
  else if (exportStatus.textContent === exportNotice) exportStatus.textContent = "";
  $("metrics").setAttribute("aria-busy", String(state.busy));
}

function discardRedesign(): void {
  activeRedesign = null;
  redesignWorker?.terminate();
  redesignWorker = null;
}

function failRedesign(): void {
  discardRedesign();
  Object.assign(state, accepted);
  syncHeader();
  renderScenarios();
  renderLevers();
  updateRedesignStatus("error");
}

function createRedesignWorker(): Worker {
  const worker = new RedesignWorker();
  worker.onmessage = ({ data }: MessageEvent<RedesignResponse>) => {
    if (worker !== redesignWorker) return;
    // A native range change can be queued for the upcoming frame. Commit that
    // input first so a finished, superseded request cannot repaint the view.
    if (calculationFrame) finishPendingCalculation();
    const active = activeRedesign;
    if (worker !== redesignWorker || !active || data.id !== active.request.id) return;
    if ("error" in data) {
      failRedesign();
      return;
    }
    activeRedesign = null;
    run(restoreRedesignResult(data.result, active.request), active.started);
    if (document.body.classList.contains("method-mode")) {
      renderCurrentMethod();
      updateRedesignStatus("idle");
    } else waitingForRedesignFrame = true;
  };
  const onFailure = (event: Event) => {
    if (worker !== redesignWorker) return;
    if (calculationFrame) finishPendingCalculation();
    if (worker !== redesignWorker) return;
    event.preventDefault();
    if (activeRedesign) failRedesign();
    else discardRedesign();
  };
  worker.onerror = onFailure;
  worker.onmessageerror = onFailure;
  return worker;
}

function startRedesign(): void {
  mountNotice = "";
  updateRedesignStatus("pending");
  try {
    const baseDefinition = editorBaseDefinition();
    const request: RedesignRequest = { id: ++nextRedesignId, baseDefinition,
      definition: configurationDefinition(baseDefinition), values: { ...state.values },
      ...(state.evolution ? { evolution: state.evolution.mission, mode: state.mode } : {}) };
    activeRedesign = { request, started: performance.now() };
    redesignWorker ??= createRedesignWorker();
    redesignWorker.postMessage(request);
  } catch {
    failRedesign();
    return;
  }
  renderLevers();
}

function requestCalculationFrame(): void {
  if (!calculationFrame) calculationFrame = requestAnimationFrame(finishPendingCalculation);
}
function finishPendingCalculation(): void {
  cancelAnimationFrame(calculationFrame);
  calculationFrame = 0;
  const leverCommitted = commitReleasedLever();
  if (!configurationPending && !leverCommitted) return;
  configurationPending = false;
  waitingForRedesignFrame = false;
  if (activeRedesign) discardRedesign();
  if (state.mode === "redesign" || state.evolution) startRedesign();
  else {
    updateRedesignStatus("idle");
    run();
    if (document.body.classList.contains("method-mode")) renderCurrentMethod();
  }
}
/** Все завершённые изменения кадра считаются вместе по последнему состоянию. */
function schedule(): void {
  configurationPending = true;
  requestCalculationFrame();
}

/** A comparison has its own lifecycle, independent of the model on the stage. */
function compareEvolution(cases: EvolutionCase[], mission: EvolutionMission, options: {
  signal: AbortSignal;
  onProgress(completed: number, total: number): void;
}): Promise<EvolutionCaseResult[]> {
  return new Promise((resolve, reject) => {
    const { signal, onProgress } = options;
    signal.throwIfAborted();
    const worker = new RedesignWorker();
    const id = 1;
    const close = () => {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    };
    const abort = () => {
      close();
      reject(signal.reason);
    };
    const fail = (event: Event) => {
      event.preventDefault();
      close();
      reject(new Error("Не удалось запустить расчёт сравнения."));
    };
    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.onmessage = ({ data }: MessageEvent<EvolutionComparisonResponse | EvolutionComparisonProgress>) => {
      if (signal.aborted || data.id !== id) return;
      if (data.kind === "evolution-progress") {
        onProgress(data.completed, data.total);
        return;
      }
      close();
      if ("error" in data) reject(new Error(data.error));
      else resolve(data.results);
    };
    const request: EvolutionComparisonRequest = { kind: "evolution-comparison", id, cases, mission };
    try { worker.postMessage(request); }
    catch (error) { close(); reject(error); }
  });
}

const timing = { compute: 0, scene: 0, panels: 0, geometryBuilds: 0, updates: 0, numbersAt: 0, frameAt: 0, renderedUpdate: 0 };
function run(candidate?: ConfigurationResult, started = performance.now()): void {
  if (!candidate) {
    const def = configurationDefinition(definitionFor(state.aircraftId));
    candidate = evaluateConfiguration(def, leversFor(def, state.values), "fixed", baseOf(state.aircraftId));
  }
  applyConfiguration(candidate);
  timing.compute = performance.now() - started;
  let t = performance.now();
  buildScene();
  timing.scene = performance.now() - t;
  t = performance.now();
  if (!cardPreview) {
    renderMetrics();
    renderFlightCostRoute();
    renderPassport();
    renderPayloadRange();
    renderDrag();
    renderThrust();
    renderTakeoffLanding();
    renderConstraints();
    renderLevers();
  }
  timing.numbersAt = performance.now();
  timing.panels = timing.numbersAt - t;
  timing.updates++;
}

// ——— Сцена ———
const viewport = $("viewport");
const engineFlowKey = $("engine-flow-key");
const engineFlowMixedKey = $("engine-flow-mixed-key");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: cardPreview, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
viewport.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = "absolute";
labelRenderer.domElement.style.inset = "0";
labelRenderer.domElement.style.pointerEvents = "none";
viewport.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 2500);
// Только исходный ракурс: центр и расстояние определятся по геометрии выбранного типа.
if (cardPreview) camera.position.set(-36, 22, 70);
else camera.position.set(-60, 17.5, 56);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !reduceMotion && !cardPreview;
renderer.domElement.addEventListener("keydown", event => {
  if (!insideView()) return;
  const step = Math.PI / 36;
  switch (event.key) {
    case "ArrowLeft": controls.rotateLeft(step); break;
    case "ArrowRight": controls.rotateLeft(-step); break;
    case "ArrowUp": controls.rotateUp(step); break;
    case "ArrowDown": controls.rotateUp(-step); break;
    default: return;
  }
  event.preventDefault();
});
if (cardPreview) {
  controls.enablePan = false;
  controls.enableZoom = false;
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute("aria-label", initialId);
  window.addEventListener("keydown", (event) => {
    const step = Math.PI / 18;
    switch (event.key) {
      case "Escape":
        if (window.parent !== window) window.parent.postMessage({ type: "aircraft-preview-close" }, flightCostOrigin);
        break;
      case "ArrowLeft": controls.rotateLeft(step); break;
      case "ArrowRight": controls.rotateLeft(-step); break;
      case "ArrowUp": controls.rotateUp(step); break;
      case "ArrowDown": controls.rotateUp(-step); break;
      default: return;
    }
    event.preventDefault();
  });
}
controls.update();

scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-20, 40, 25);
scene.add(sun);
const cockpitFill = new THREE.DirectionalLight(0xe4eeff, 1.28);
cockpitFill.position.set(6, 3.9, -.6);
cockpitFill.visible = false;
scene.add(cockpitFill);

const env = new Environment(scene);
env.setPhase(state.phase);
let model: AircraftModel | null = null;
let engineFlow: ReturnType<typeof createEngineFlow> | undefined;
let geometryKey = "";
let sceneEdges: THREE.LineBasicMaterial;
const callouts = new Map<string, { el: HTMLDivElement; obj: CSS2DObject; line: THREE.Line; want?: boolean; priority?: number }>();
/** Подкраска агрегата: композит или нарушенное ограничение. */
const tint = new Map<string, "composite" | "warn" | "bad">();

function materialFor(family: Family, ghost: boolean, t?: "composite" | "warn" | "bad"): THREE.MeshStandardMaterial {
  const composite = t === "composite";
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(css(composite ? "--composite" : `--${family}`)),
    roughness: composite ? 0.4 : family === "structure" ? 0.55 : 0.7,
    metalness: composite ? 0.15 : family === "structure" ? 0.35 : 0.1,
    transparent: ghost,
    opacity: ghost ? 0.32 : 1,
    depthWrite: !ghost,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0x000000),
  });
}

function edgeMaterial(): THREE.LineBasicMaterial {
  const c = new THREE.Color();
  const raw = css("--edge");
  const m = raw.match(/rgba?\(([^)]+)\)/);
  let opacity = 0.35;
  if (m) {
    const [r, g, b, a] = m[1].split(",").map((x) => parseFloat(x));
    c.setRGB(r / 255, g / 255, b / 255);
    opacity = a ?? 1;
  } else if (/^#[0-9a-f]{8}$/i.test(raw)) {
    // Сборщик может переписать rgba() в #rrggbbaa.
    c.set(raw.slice(0, 7));
    opacity = parseInt(raw.slice(7, 9), 16) / 255;
  } else c.set(raw);
  return new THREE.LineBasicMaterial({ color: c, transparent: true, opacity });
}

function changedParts(): Set<string> {
  const { aircraftId, values, mode } = accepted;
  const def = AIRCRAFT[aircraftId];
  const out = new Set<string>();
  for (const c of CONTROLS) if (isChanged(c, def, values[c.id])) c.parts.forEach((p) => out.add(p));
  // Перепроектирование меняет всё, что масштабируется под MTOW.
  if (mode === "redesign" && result.ev.definition.weights.mtowKg !== def.weights.mtowKg)
    ["wing.box", "wing.highLift", "htail", "vtail", "engines", "nacelles"].forEach((p) => out.add(p));
  return out;
}

/** После замены модели освобождаем только буферы, которых больше нет в сцене. */
function disposeModel(previous: AircraftModel, next: AircraftModel): void {
  const retained = new Set<THREE.BufferGeometry>();
  next.root.traverse((o) => {
    if (o instanceof THREE.Mesh) retained.add(o.geometry);
  });
  const materials = new Set<THREE.Material>();
  previous.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Line)) return;
    if (!retained.has(o.geometry)) o.geometry.dispose();
    const mat = o.material as THREE.Material | THREE.Material[];
    for (const material of Array.isArray(mat) ? mat : [mat]) {
      if (material !== selectEdgeMat && material !== sceneEdges) materials.add(material);
    }
  });
  for (const material of materials) {
    const map = (material as THREE.MeshStandardMaterial).map;
    if (map && !map.userData.cached) map.dispose();
    material.dispose();
  }
  sceneEdges.dispose();
}

function finMap(livery: Livery) {
  const planar = model!.aircraftId === "a320neo";
  return finLiveryTexture(livery, model!.finXY, planar ? (tailView && livery !== PLAIN_FIN ? 200 : 96) : undefined);
}

function paintPart(part: Part): void {
  const { ev } = result;
  const mat = materialFor(part.family, !!part.ghost, tint.get(part.id));
  if ((part.id==="htail" || part.id==="vtail")) {
    // At an open actuator bay only the outer face carries the livery.
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb=vec3(.18,.22,.21);");
    };
  }
  const toned = new Map<string, THREE.MeshStandardMaterial>();
  let nacelleBandMaterial: THREE.MeshStandardMaterial | undefined;
  part.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const tone = o.userData.tone as string | null;
    // Детали двигателя красятся по валам: НД, ВД, камера сгорания; кожух — цветом группы.
    if (o.geometry.userData.bellyPaint) {
      o.material = mat.clone();
    } else if (o.geometry.userData.airframeDoor) {
      const {finish}=o.geometry.userData.airframeDoor as DoorPanel;
      const key="airframe-door-"+finish;
      if(!toned.has(key)){
        const m=mat.clone();
        doorFinish(m,finish);
        toned.set(key,m);
      }
      o.material=toned.get(key)!;
    } else if (o.geometry.userData.apuFinish && (part.id !== "engines" || componentView === "fleet")) {
      const finish=o.geometry.userData.apuFinish;
      const key=o.geometry.userData.apuZone==="door" ? "door-"+finish : finish;
      if(!toned.has(key)){
        const m=mat.clone();
        apuFinish(m,finish);
        toned.set(key,m);
      }
      o.material=toned.get(key)!;
    } else if (o.geometry.userData.wingFinish) {
      const finish = o.geometry.userData.wingFinish;
      const key = "a320-wing-" + finish;
      if (!toned.has(key)) {
        const m = mat.clone();
        applyWingFinish(m,finish);
        toned.set(key,m);
      }
      o.material = toned.get(key)!;
    } else if (o.geometry.userData.noseFinish) {
      const finish = o.geometry.userData.noseFinish;
      const key = "a320-nose-" + finish;
      if (!toned.has(key)) {
        const m = mat.clone();
        noseGearFinish(m,finish);
        toned.set(key,m);
      }
      o.material = toned.get(key)!;
    } else if (o.geometry.userData.leapFinish) {
      const finish = o.geometry.userData.leapFinish;
      const key = "leap1a-" + finish;
      if (!toned.has(key)) {
        const m = mat.clone();
        applyLeapFinish(m, finish);
        toned.set(key, m);
      }
      o.material = toned.get(key)!;
    } else if (!tone && part.id === "nacelles" && o.geometry.hasAttribute("uv1")) {
      o.material = (nacelleBandMaterial ??= mat.clone());
    } else if (tone === "casing") {
      if (!toned.has(tone)) {
        const m = mat.clone();
        m.transparent = true;
        m.opacity = 0.45;
        m.depthWrite = false;
        toned.set(tone, m);
      }
      o.material = toned.get(tone)!;
    } else if (tone) {
      const role = o.geometry.userData.cabinRole ?? (airbusFamily(ev.definition.id) ? o.geometry.userData.cockpitRole : undefined);
      const key = role ? role + ":" + tone : tone;
      if (!toned.has(key)) {
        const m = mat.clone();
        const light = LIGHTS[tone];
        m.color = new THREE.Color(light ?? css(`--${tone}`));
        // Корпус топливного бака остаётся полупрозрачным, но его насосы, шпангоуты
        // и магистрали должны быть видны внутри во время инженерного разбора.
        if (part.ghost && tone.startsWith("detail")) {
          m.opacity = 0.88;
          m.transparent = true;
          m.depthWrite = false;
        }
        if (tone === "hot") m.emissive = new THREE.Color(css("--hot"));
        if (light) {
          m.emissive = new THREE.Color(light);
          m.emissiveIntensity = 1;
          m.map = null;
        }
        // Техническая микрофактура только на внутреннем оборудовании. Карты
        // переиспользуются между перестроениями сцены и не меняют геометрию.
        const finish = finishForTone(tone);
        if (finish) {
          m.bumpMap = technicalRelief(finish);
          m.bumpScale = TECHNICAL_RELIEF_SCALE_M;
          m.roughness = tone === "detailSteel" ? .42 : tone === "detailPanel" ? .58 : .65;
          m.metalness = tone === "detailSteel" ? .55 : tone === "detailPanel" ? .33 : .20;
        }
        if (tone === "gearRubber") {
          m.roughness = .92;
          m.metalness = .02;
        }
        if (tone === "detailSeatFabric" || tone === "detailSeatAccent" || tone === "cockpitSeatGrey" ||
          tone === "cockpitClassicSeat" || tone === "cockpit757Seat" || tone === "cockpitTuSeat") {
          m.roughness = .94;
          m.metalness = 0;
        }
        if (tone === "cockpitDisplay") {
          m.vertexColors = true;
          m.roughness = .87;
          m.metalness = 0;
        }
        if (tone === "cockpitGlass") {
          m.opacity = .10;
          m.transparent = true;
          m.depthWrite = false;
          m.roughness = .40;
        }
        if (tone === "glassFrame") {
          // Одинаковая яркость на передних и боковых стёклах даже при разных нормалях.
          m.metalness = 0.04;
          m.roughness = 0.88;
        }
        if (tone === "glass") {
          m.roughness = 0.15;
          m.metalness = 0.6;
        }
        if (role) neoInteriorFinish(m, role, tone, ev.definition.id);
        toned.set(key, m);
      }
      o.material = toned.get(key)!;
    } else o.material = mat;
  });
  // Детали из чертежей AC — текстурами поверх формы.
  const detail: Record<string, () => THREE.Texture> = {
    fuselage: () => cachedTexture(fuselagePaintKey(ev.definition, NO_LIVERY), () => fuselageTexture(ev.definition,null,"body")),
    "wing.box": () => cachedTexture(`wing|${ev.definition.shapeSet ?? "a320"}`, wingTexture),
    "wing.highLift": () => cachedTexture(`wing|${ev.definition.shapeSet ?? "a320"}`, wingTexture),
    htail: () => cachedTexture(`htail|${ev.definition.shapeSet ?? "a320"}`, htailTexture),
    vtail: () => cachedTexture(`fin|${ev.definition.id}|${ev.definition.vtail.areaM2}|${ev.definition.vtail.spanM}|plain`, () => finMap(PLAIN_FIN)),
  };
  if (detail[part.id] && part.id!=="htail") {
    const tex = detail[part.id]();
    part.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.MeshStandardMaterial;
        if (!m.map && !o.userData.tone && !o.geometry.userData.bellyPaint && !o.geometry.userData.wingFinish) {
          m.map = tex;
          m.needsUpdate = true;
        }
      }
    });
  }
  // Исходная прозрачность — чтобы режим «стекла» можно было снять.
  part.group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const m = o.material as THREE.MeshStandardMaterial;
      if (!m.userData.base) m.userData.base = { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite };
    }
  });
}

function updateCallouts(harnessChanged: boolean): void {
  const { ev, base } = result;
  for (const part of model!.parts.values()) {
    const node = ev.masses.byId.get(part.id);
    let callout = callouts.get(part.id);
    if (!node || node.kg < 1) {
      if (callout) {
        callout.obj.removeFromParent();
        callout.line.removeFromParent();
        callout.line.geometry.dispose();
        callouts.delete(part.id);
      }
      continue;
    }
    if (!callout) {
      const el = document.createElement("div");
      el.className = "callout";
      el.style.setProperty("--fam", css(`--${part.family}`));
      el.addEventListener("click", (event) => {
        event.stopPropagation();
        select(part.id);
      });
      const obj = new CSS2DObject(el);
      const line = new THREE.Line(new THREE.BufferGeometry(), sceneEdges);
      part.group.add(obj, line);
      callout = { el, obj, line };
      callouts.set(part.id, callout);
    }
    const geometry = callout.line.geometry;
    if (!geometry.getAttribute("position") || (harnessChanged && part.id === "electrical.harness")) {
      // A callout's old line must not participate in the part's bounds.
      callout.line.removeFromParent();
      const center = partCenter(part);
      callout.obj.position.copy(center).add(part.labelOffset);
      geometry.setFromPoints([center, callout.obj.position]);
      geometry.computeBoundingSphere();
      part.group.add(callout.line);
    }
    const d = fmtDeltaKg(node.kg - (base.masses.byId.get(part.id)?.kg ?? node.kg));
    const text = `<b>${node.label}</b><span>${fmtKg(node.kg)}${d ? ` <em class="${d.startsWith("−") ? "good" : "bad"}">${d}</em>` : ""}${node.ata ? `   ATA ${node.ata}` : ""}</span>`;
    if (callout.el.innerHTML !== text) callout.el.innerHTML = text;
  }
}

function buildScene(repaint = false): void {
  const { ev } = result;
  const key = aircraftGeometryKey(ev.definition);
  const baseHarness = baseOf("a320ceo").masses.byId.get("electrical.harness")!.kg;
  const harnessShare = ev.masses.byId.get("electrical.harness")!.kg / baseHarness;
  const previous = model;
  const rebuild = !previous || key !== geometryKey || repaint;
  let harnessChanged = false;
  if (rebuild) {
    clearTimeout(edgesTimer);
    const next = buildAircraft(ev.definition, { harnessShare, previous: previous ?? undefined });
    for (const { obj } of callouts.values()) obj.removeFromParent();
    callouts.clear();
    if (previous) {
      engineFlow?.dispose();
      engineFlow?.group.removeFromParent();
      engineFlow = undefined;
      scene.remove(previous.root);
      disposeModel(previous, next);
    }
    const selectedDoor=model ? doorOptions.value : launchParams.get("door");
    model = next;
    const doors=fleetDoors(model);
    doorOptions.replaceChildren(...doors.map(d=>new Option(d.label,d.id)));
    if(selectedDoor && doors.some(d=>d.id===selectedDoor))doorOptions.value=selectedDoor;
    setCabinDaylight(cabinPanes(ev.definition,1),ev.definition.fuselage.widthM);
    geometryKey = key;
    scene.add(next.root);
    sceneEdges = edgeMaterial();
    timing.geometryBuilds++;
  } else {
    harnessChanged = previous.updateHarness(harnessShare);
  }

  const previousComposites = new Set([...tint].filter(([, color]) => color === "composite").map(([id]) => id));
  tint.clear();
  for (const [ctrl, part] of Object.entries(COMPOSITE_PARTS)) if (accepted.values[ctrl]) tint.set(part, "composite");
  for (const [part, severity] of constraintTints(ev.constraints)) tint.set(part, severity);
  for (const part of model!.parts.values()) {
    if (rebuild) {
      paintPart(part);
    } else if (previousComposites.has(part.id) !== (tint.get(part.id) === "composite")) {
      const previousMaterials = new Set<THREE.Material>();
      part.group.traverse((o) => {
        if (o instanceof THREE.Mesh) previousMaterials.add(o.material as THREE.Material);
      });
      paintPart(part);
      for (const material of previousMaterials) material.dispose();
    }
  }

  if (cardPreview) {
    applyExplode();
    requestCameraFrame();
    return;
  }
  updateCallouts(harnessChanged);
  renderTree();
  if (rebuild && state.selected === "engines") applySelection();
  if (rebuild || (harnessChanged && state.selected === "electrical.harness")) requestCameraFrame();
  if (rebuild) {
    const built = model!;
    const material = sceneEdges;
    edgesTimer = window.setTimeout(() => addEdges(built, material), 220);
  }
}

let edgesTimer = 0;
function addEdges(m: AircraftModel, mat: THREE.LineBasicMaterial): void {
  if (m !== model || componentView) return;
  for (const part of m.parts.values()) {
    // Фюзеляж гладкий — контурные линии на стыках таблицы дают ложные «кольца»; кресла и жгуты — слишком мелкие.
    if (part.id === "furnishings" || part.id === "electrical.harness" || part.id === "fuselage") continue;
    for (const o of part.group.children) {
      if (!(o instanceof THREE.Mesh)) continue;
      // At blade pitch a per-edge overlay obscures the rotor and guide rows.
      if (o.geometry.userData.apuFinish || o.geometry.userData.cockpitRole || o.geometry.userData.leapFinish || o.geometry.userData.noseFinish || o.geometry.userData.wingFinish) continue;
      if (part.id === "engines" && (/-(compressor|stator|turbine-rotor|turbine-guide)$/.test(o.geometry.name) || o.geometry.name.startsWith("combustor-"))) continue;
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 28), mat);
      edges.userData.isEdge = true;
      edges.userData.baseMat = mat;
      o.add(edges);
    }
  }
  paintEdges();
}

/** Выбранный агрегат обводится контуром цвета акцента — окраска и цвета деталей остаются как есть. */
const selectEdgeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.6, depthTest: true });
function paintEdges(): void {
  if (!model) return;
  selectEdgeMat.color.set(css("--accent"));
  const closeDetail = closeDetailView();
  const spoilers = inspectingSpoilers();
  for (const part of model.parts.values()) {
    const on = part.id === state.selected || !!state.focus?.has(part.id) || evolutionHighlights(part.id);
    const glass = inspectionGhost(part.id);
    part.group.traverse((o) => {
      if (o instanceof THREE.LineSegments && o.userData.isEdge) {
        const selected = on && (!spoilers || o.parent?.userData.hinge?.kind === "spoiler");
        o.material = selected ? selectEdgeMat : (o.userData.baseMat as THREE.Material);
        o.visible = !glass && !closeDetail && !engineBackdrop(part.id);
      }
    });
  }
}

function syncEngineFlow(): void {
  if (!model || cardPreview) return;
  const show = state.selected === "engines";
  if (show && !engineFlow) {
    const { layout, origin, duct } = model.engineFlow;
    const paths = engineFlowPaths(layout);
    engineFlow = createEngineFlow(paths, layout.fanRadiusM, { origin, geometry: duct });
    model.root.add(engineFlow.group);
    engineFlowMixedKey.hidden = !paths.some(path => path.kind === "mixed");
  }
  if (engineFlow) engineFlow.group.visible = show;
  engineFlowKey.hidden = !show;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Положение каждой детали: разбор (k), выпуск механизации и уборка шасси по фазе полёта.
 * Вызывается каждый кадр — фаза меняется плавно.
 */
function pose(phase: { gear: number; flaps: number } = env.current, groundDrop = env.current.drop, groundSpoilerTravel = 0): void {
  if (!model) return;
  const inspecting = inspectedMechanism();
  const tail:TailAngles=isTailControl(inspecting) ?
    {...neutralTail,[inspecting]:tailDegrees(inspecting,inspectionTravel[inspecting])} : neutralTail;
  const spoilers = inspecting === "spoilers";
  const spoilerTravel = spoilers ? inspectionTravel.spoilers : groundSpoilerTravel;
  const k = state.interiorView || spoilers ? 0 : ease(state.explode);
  const retraction = (1 - (inspecting === "gear" ? inspectionTravel.gear : phase.gear)) * (1 - k);
  const flaps = spoilers ? PHASES.landing.flaps : inspecting === "highLift" ? inspectionTravel.highLift : phase.flaps;
  // The truck levels under load on the runway. Blend to its free angle as the aircraft lifts.
  const unloaded = THREE.MathUtils.smoothstep(groundDrop, 0, PHASES.takeoff.groundDrop);
  const inspectingReverser = state.selected === "nacelles" && state.drawerTab === REVERSER_TAB;
  const inspectingMounts = state.selected === "nacelles" && state.drawerTab === MOUNTS_TAB;
  const cabinInspection = inspectingCabin();
  const closeSeatView = reviewingSeats();
  const closeLavatory = closeCabinService() === "lavatory";
  const cockpit = reviewingCockpit();
  const seated = pilotView();
  for (const part of model.parts.values()) {
    // Выбор слегка отделяет агрегат; полного разлёта добиваются общим ползунком.
    // Expose the selected landing gear for inspection even in cruise.
    const gearUp = retraction * (!inspecting && part.id === selPart ? 1 - ease(selK) : 1);
    const kp = part.id === selPart && !cabinInspection && !inspecting && !inspectingReverser && !inspectingMounts && !cockpit ? Math.max(k, ease(selK) * SELECTED_EXPLODE_FRACTION) : k;
    part.group.position.copy(part.explode).multiplyScalar(kp);
    const flowGroup = engineFlow?.group;
    const flowSide = part.id === "engines" && flowGroup?.visible ? selectedSide || 1 : 0;
    if (flowGroup && flowSide) {
      const { origin } = model.engineFlow;
      flowGroup.scale.z = flowSide;
      flowGroup.position.copy(part.group.position).add(origin);
      flowGroup.position.z = part.group.position.z + flowSide * (origin.z + part.sideSpread * kp);
    }
    for (const o of part.group.children) {
      if (!(o instanceof THREE.Mesh)) continue;
      const off = o.userData.offset as THREE.Vector3 | null;
      const b = o.userData.basePos as THREE.Vector3 | null;
      const d = o.userData.deploy as THREE.Vector3 | null;
      if (part.id === "instruments") {
        const role = o.geometry.userData.cockpitRole;
        if (role === "windowFrame") o.visible = cockpit;
        if (role === "liner") o.visible = seated;
      }
      if (part.id === "furnishings") {
        const role = o.geometry.userData.cabinRole;
        if (role === "cabinPrint" || role === "liner" || role === "panes" || role === "ceiling" || role === "cabinTrim" || role === "serviceStrip")
          o.visible = cabinView() || inspecting==="doors";
        if (role === "overheadBins") o.visible = !closeSeatView && !closeLavatory;
        if (role === "seats" || role === "wardrobe" || role === "lighting" || role === "floor" || role === "aisle") o.visible = !closeLavatory;
      }
      if (part.id === "nacelles") {
        const cut = inspectingMounts && exposeMounts && o.userData.side === selectedSide;
        const structural = isSuspensionHardware(o.geometry.userData.installationRole);
        o.visible = cut ? structural : !structural || k > .12;
      }
      // Keep the inspected flow section assembled, with the opposite engine free to explode.
      const offsetFraction = flowSide && o.userData.side === flowSide ? 0 : kp;
      const origin = o.geometry.userData.reverserOrigin as THREE.Vector3 | undefined;
      if (origin) applyReverserMotion(o, inspectingReverser ? state.reverserDeployment : 0, origin);
      else o.position.set(0, 0, 0);
      if (o.geometry.userData.tailMount) applyTailMotion(o,tail);
      const panel=o.geometry.userData.airframeDoor as DoorPanel|undefined;
      if(panel){
        const selected=inspecting==="doors" && panel.door.id===doorOptions.value;
        applyDoorMotion(o,selected?inspectionTravel.doors:0);
        o.visible=panel.action==="hold"?selected:!(cabinView()&&panel.door.cargo);
      }
      if (part.id==="apu" && (o.geometry.userData.apuDoor || o.geometry.userData.apuHatch || o.geometry.userData.apuLink)) {
        applyApuMotion(o,inspecting==="apu"?inspectionTravel.apu:0,inspecting==="apu"?accessTravel:0);
      }
      o.position.x += (b?.x ?? 0) + (off?.x ?? o.geometry.userData.panelOffset ?? 0) * offsetFraction + (d?.x ?? 0) * flaps;
      o.position.y += (b?.y ?? 0) + (off?.y ?? 0) * offsetFraction + (d?.y ?? 0) * flaps;
      o.position.z += (b?.z ?? 0) + (o.userData.side ?? 0) * part.sideSpread * kp + (off?.z ?? 0) * offsetFraction;
      // Механизация: выдвижение и поворот вокруг шарнира. Взлёт (≈0,45) — закрылки ≈10–15°, предкрылки ≈18°;
      // посадка — 40° и 27°. Каретка выдвигается быстрее, чем растёт угол (так устроен Фаулер).
      const h = o.userData.hinge as HighLiftHinge | null;
      if (h) {
        const extension = h.kind === "spoiler" ? spoilerTravel : flaps;
        applyHighLiftHinge(o, h, extension * (1 - kp));
      }
      if (o.geometry.userData.spoilerDrive) applySpoilerDrive(o,spoilerTravel*(1-kp));
      if (o.userData.hideRetracted) o.visible = gearUp < 0.08;
      const profile = o.geometry.userData.gearProfile;
      const legTravel = profile ? gearLegTravel(profile, gearUp) : gearUp;
      const r = o.userData.retract as { axis: "x" | "z"; angle: number } | null;
      if (r) {
        if (profile) o.rotation.set(0, 0, 0);
        o.rotation[r.axis] = r.angle * legTravel;
        if (r.axis === "z") o.visible = !!o.geometry.userData.bayOpening || (profile==="a320" && !!o.geometry.userData.noseFinish) || inspecting === "gear" || gearUp < 0.97;
      }
      if (o.geometry.userData.gearBrace) {
        applyGearBracePose(o, legTravel);
        if (inspecting === "gear" || (profile==="a320" && o.geometry.userData.noseFinish)) o.visible = true;
      }
      if (profile) applyGearBayPose(o, gearUp, unloaded);
    }
  }
  env.setGround(model.groundY, 11 * k);
}

/** Наружные системные агрегаты (ПОС на передней кромке) в собранном виде окрашены как обшивка — цвета групп
 * показываются в разборе, при выборе и в «рентгене». */
const NATURAL_WHEN_ASSEMBLED = ["antiIce", "flightControls"];
// ——— Окраска ———
const textureCache = new Map<string, THREE.Texture>();

function fuselagePaintKey(def: AircraftDefinition, paint: string): string {
  const { lengthM, widthM, heightM, shapeStretch } = def.fuselage;
  return `fus|${def.id}|${lengthM}|${widthM}|${heightM}|${shapeStretch?.referenceLengthM}|${shapeStretch?.forwardM}|${def.cabinLayout?.id}|${def.shortName}|${paint}`;
}

function cachedTexture(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = textureCache.get(key);
  if (!t) {
    t = make();
    t.userData.cached = true;
    textureCache.set(key, t);
    // Кеш небольшой: окраски × длины фюзеляжа; старые записи вытесняем.
    if (textureCache.size > 24) {
      const first = textureCache.keys().next().value!;
      textureCache.get(first)!.dispose();
      textureCache.delete(first);
    }
  }
  return t;
}

/**
 * В собранном виде (без разбора, выбора и «рентгена») самолёт показан в окраске; в остальных режимах —
 * цветами групп масс, чтобы читалась раскладка.
 */
function applyLivery(natural: boolean): void {
  if (!model || !result) return;
  const def = result.ev.definition;
  const { aircraftId } = accepted;
  const l = natural ? liveryById(paintId(aircraftId), aircraftId) : null;
  const paint = (id: string, color: string | null, map?: THREE.Texture | null) => {
    const p = model!.parts.get(id);
    if (!p) return;
    p.group.traverse((o) => {
      // Полупрозрачный кожух двигателя — тоже в цвет окраски гондолы.
      if (!(o instanceof THREE.Mesh) || (o.userData.tone && o.userData.tone !== "casing")) return;
      const m = o.material as THREE.MeshStandardMaterial;
      if (o.geometry.userData.bellyPaint) {
        m.color.set(l?.belly ?? css(`--${p.family}`));
        return;
      }
      if (o.geometry.userData.wingFinish) return;
      if (o.geometry.userData.noseSkin) paintNoseMark(m, l?.artwork?.registration === "F-WNEW");
      if (m.userData.leapMark) m.userData.leapMark.value = l?.artwork?.registration === "F-WNEW";
      const nacelleMap = id === "nacelles" && o.geometry.hasAttribute("uv1");
      m.color.set(nacelleMap && map && o.userData.tone !== "casing" ? "#ffffff" : color ?? css(`--${p.family}`));
      if (o.userData.tone === "casing") return;
      if (map !== undefined && (id !== "nacelles" || nacelleMap) && m.map !== map) {
        m.map = map;
        m.needsUpdate = true;
      }
    });
  };
  if (l) {
    paint("fuselage", "#ffffff", cachedTexture(fuselagePaintKey(def, l.id), () => fuselageTexture(def,l,"body")));
    paint("vtail", "#ffffff", cachedTexture(`fin|${def.id}|${def.vtail.areaM2}|${def.vtail.spanM}|${l.id}`, () => finMap(l)));
    const artwork = l.artwork;
    const nacelleMap = artwork?.nacelleBands
      ? cachedTexture(`nacelle|${l.id}`, () => nacelleBandTexture(artwork)) : null;
    paint("nacelles", l.nacelle, nacelleMap);
    paint("wingtips", l.wingtip ?? l.fin[1]);
    for (const id of ["wing.box", "wing.highLift", "htail"]) paint(id, l.wing);
  } else {
    paint("fuselage", null, cachedTexture(fuselagePaintKey(def, NO_LIVERY), () => fuselageTexture(def,null,"body")));
    paint("vtail", null, cachedTexture(`fin|${def.id}|${def.vtail.areaM2}|${def.vtail.spanM}|plain`, () => finMap(PLAIN_FIN)));
    paint("nacelles", null, null);
    for (const id of ["wingtips", "wing.box", "wing.highLift", "htail"]) paint(id, null);
  }
  {
    const hull=model!.parts.get("fuselage")!.group.children[0] as THREE.Mesh;
    const leaf=cachedTexture("door|"+fuselagePaintKey(def,l?.id??NO_LIVERY),()=>fuselageTexture(def,l,"leaf"));
    for(const o of model.parts.get("fuselage")!.group.children) {
      if(!(o instanceof THREE.Mesh)||o.geometry.userData.airframeDoor?.finish!=="skin") continue;
      const skin=o.material as THREE.MeshStandardMaterial;
      skin.color.copy((hull.material as THREE.MeshStandardMaterial).color);
      if(skin.map!==leaf) {skin.map=leaf;skin.needsUpdate=true;}
    }
    for(const o of model!.parts.get("apu")!.group.children) {
      if(!(o instanceof THREE.Mesh)||o.geometry.userData.apuFinish!=="skin") continue;
      const skin=o.material as THREE.MeshStandardMaterial;
      const paint=hull.material as THREE.MeshStandardMaterial;
      skin.color.copy(paint.color);
      if(skin.map!==paint.map) {skin.map=paint.map;skin.needsUpdate=true;}
    }
  }
}

function applyNaturalColors(): void {
  if (!model) return;
  const natural = state.explode < 0.12 && !state.focus;
  // Окраска остаётся в разборе и при выборе агрегата; цвета групп — только в «рентгене».
  applyLivery(!state.focus);
  for (const id of NATURAL_WHEN_ASSEMBLED) {
    const p = model.parts.get(id);
    if (!p) continue;
    const c = new THREE.Color(css(natural ? "--structure" : `--${p.family}`));
    p.group.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.userData.tone) (o.material as THREE.MeshStandardMaterial).color.copy(c);
    });
  }
}

function applyExplode(): void {
  if (!model) return;
  pose();
  applyNaturalColors();
  const changed = changedParts();
  const masses = result.ev.masses;
  const closeDetail = closeDetailView();
  for (const [id, c] of callouts) {
    const node = masses.byId.get(id)!;
    const major = node.kg / masses.oewKg >= ALWAYS_LABEL_SHARE;
    const evolutionPart = evolutionHighlights(id);
    const show = !closeDetail && ((state.explode > 0.25 && (major || changed.has(id))) || id === state.selected || id === state.hovered || evolutionPart);
    c.want = show;
    // Приоритет при наложении: выбранный и наведённый, затем изменённые рычагами, затем по массе.
    c.priority = (id === state.selected || id === state.hovered ? 1e9 : 0) + (changed.has(id) ? 1e7 : 0) + node.kg;
    c.obj.visible = show;
    c.line.visible = show;
    c.el.classList.toggle("changed", changed.has(id) || evolutionPart);
  }
}

/**
 * Выноски не должны перекрываться: раз в ~150 мс проходим по видимым от важных к менее важным и прячем
 * те, что накладываются на уже показанные (они появятся при наведении на агрегат).
 */
let declutterAt = 0;
function declutter(now: number): void {
  if (now - declutterAt < 150) return;
  declutterAt = now;
  const placed: DOMRect[] = [];
  const list = [...callouts.values()].filter((c) => c.want).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const part = state.selected && model?.parts.get(state.selected);
  let protectedRect: DOMRect | undefined;
  if (part && list.length) {
    const viewportRect = viewport.getBoundingClientRect();
    const bounds = new THREE.Box2();
    for (const p of meshFramePoints(part.group, selectedSide)) {
      p.project(camera);
      if (p.z < -1 || p.z > 1) continue;
      bounds.expandByPoint(new THREE.Vector2(viewportRect.left + (1 + p.x) * viewportRect.width / 2,
        viewportRect.top + (1 - p.y) * viewportRect.height / 2));
    }
    if (!bounds.isEmpty()) protectedRect = new DOMRect(bounds.min.x, bounds.min.y,
      bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y);
  }
  for (const c of list) {
    // Прячем через visibility: элемент остаётся в раскладке, и его прямоугольник можно мерить каждый проход.
    const r = c.el.getBoundingClientRect();
    const pad = 4;
    const hit = r.width > 0 && placed.some((p) => r.left < p.right + pad && r.right + pad > p.left && r.top < p.bottom + pad && r.bottom + pad > p.top);
    const coversPart = protectedRect && r.left < protectedRect.right + pad && r.right > protectedRect.left - pad
      && r.top < protectedRect.bottom + pad && r.bottom > protectedRect.top - pad;
    const keep = !coversPart && (!hit || (c.priority ?? 0) >= 1e9);
    c.el.classList.toggle("clutter", !keep);
    c.line.visible = keep;
    if (keep && r.width > 0) placed.push(r);
  }
}

function inspectingGearBay(): boolean {
  return state.drawerTab === TRAVEL_TAB && mechanismFor(state.selected) === "gear"
    && (state.selected !== "gear.main" || $<HTMLInputElement>("expose-gear-bay").checked);
}

function engineBackdrop(id: string): boolean {
  return state.selected === "engines" && id !== "engines";
}

function inspectionGhost(id: string): boolean {
  if (state.focus) return !state.focus.has(id);
  if (reviewingCockpit()) return id !== "instruments";
  if (inspectingCabin()) {
    if (closeCabinService()) return id !== state.selected;
    return state.selected === "operatorItems" ? id !== "operatorItems" : !cabinPart(id);
  }
  if (state.selected === "apu" && state.drawerTab === TRAVEL_TAB && $<HTMLInputElement>("expose-apu").checked) return id !== "apu";
  return inspectingGearBay() && id !== state.selected;
}

function evolutionHighlights(id: string): boolean {
  return !!evolutionPanel?.isOpen() && !!accepted.evolution?.parts.includes(id);
}

function applySelection(): void {
  if (!model) return;
  interiorDirty = true;
  const accent = new THREE.Color(css("--accent"));
  const warn = new THREE.Color(css("--warn"));
  const bad = new THREE.Color(css("--bad"));
  const focus = state.focus;
  const inspectingBay = inspectingGearBay();
  const exposeApu=state.drawerTab===TRAVEL_TAB && state.selected==="apu" && $<HTMLInputElement>("expose-apu").checked;
  const cockpit = reviewingCockpit();
  const cockpitCutaway = cockpit && !!model.captainView;
  const doorInspection = inspectedMechanism()==="doors";
  const closeDetail = closeDetailView();
  document.documentElement.classList.toggle("spoiler-review", inspectingSpoilers());
  cockpitFill.visible = cockpitCutaway;
  env.group.visible = !cardPreview && state.selected !== "engines" && !inspectingCabin() && !inspectingSpoilers()
    && (!cockpit || pilotView()) && !exposeApu;
  const assembledFan = !focus && state.selected !== "engines" && state.explode < 0.12;
  for (const part of model.parts.values()) {
    const cabinDoorView=cabinView() && part.id==="fuselage";
    part.group.visible = cabinView() ? cabinPart(part.id)||cabinDoorView :
      doorInspection ? !hiddenDoorSystems.has(part.id) : !cockpitCutaway || part.id === "instruments";
    const on = part.id === state.selected || !!focus?.has(part.id) || evolutionHighlights(part.id);
    const t = tint.get(part.id);
    const glass = !cabinDoorView && inspectionGhost(part.id);
    const backdrop = engineBackdrop(part.id);
    if(backdrop && document.body.classList.contains("tour")) part.group.visible=false;
    part.group.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.userData.isEdge) {
        if (part.id === "engines") {
          o.visible = state.selected !== "engines" || o.userData.side === (selectedSide || 1);
        }
        if(part.id==="fuselage" && !o.geometry.userData.airframeDoor){
          if(cabinDoorView && o.visible){o.userData.hiddenInCabin=true;o.visible=false;}
          else if(!cabinDoorView && o.userData.hiddenInCabin){o.visible=true;delete o.userData.hiddenInCabin;}
        }
        if (o.geometry.userData.gearWell) o.visible = !(inspectingBay && part.id === state.selected);
        const m = o.material as THREE.MeshStandardMaterial;
        const tone = o.userData.tone;
        // Keep the educational spool colours available in the cutaway.
        if (part.id === "engines" && componentView !== "fleet" && model?.engineFlow.layout.style === "leap1a"
          && (tone === "lp" || tone === "hp" || tone === "stator" || tone === "casing")) {
          m.userData.cutawayColor ??= m.color.clone();
          if (assembledFan) m.color.set("#282d32");
          else m.color.copy(m.userData.cutawayColor);
        }
        const fanFace = tone === "fanBlade" || tone === "fanSpinner";
        const engineFinish = part.id === "engines" && componentView === "fleet" && o.geometry.userData.apuFinish;
        if (fanFace && !o.geometry.userData.leapFinish && !engineFinish) {
          m.color.set(css(assembledFan ? `--${tone}` : "--lp"));
          m.metalness = 0.45;
          m.roughness = 0.5;
        }
        const base = m.userData.base as { opacity: number; transparent: boolean; depthWrite: boolean } | undefined;
        if (base) {
          const hatch=exposeApu && o.geometry.userData.apuZone==="door";
          const faded = glass || backdrop || hatch;
          m.transparent = faded || base.transparent;
          const ghostOpacity = cockpit && part.id === "fuselage" && isCockpitGlazing(tone) ? .28
            : closeDetail && part.id !== "fuselage" ? .008
            : cockpit || state.drawerTab === CABIN_TAB || state.selected === "apu" ? .025 : .09;
          m.opacity = faded ? Math.min(base.opacity, hatch ? .075 : backdrop ? .04 : ghostOpacity) : base.opacity;
          m.depthWrite = !faded && base.depthWrite;
        }
        if (LIGHTS[tone]) {
          // The selection outline identifies the part; its lamp keeps its signalling colour.
          m.emissive.set(LIGHTS[tone]);
        } else if (on) {
          // Лёгкое свечение акцентом поверх собственного цвета детали; основное выделение — контур.
          m.emissive.copy(accent);
          const role = o.geometry.userData.cabinRole;
          m.emissiveIntensity = closeDetail || o.geometry.userData.apuFinish || role === "seats" || role === "galley" || role === "lavatory" ? .012 : .07;
        } else if ((t === "warn" || t === "bad") && !(fanFace && assembledFan)) {
          m.emissive.copy(t === "bad" ? bad : warn);
          m.emissiveIntensity = 0.4;
        } else if (o.userData.tone === "hot" && !engineFinish) {
          m.emissive.set(css("--hot"));
          m.emissiveIntensity = 0.5;
        } else if (o.userData.tone === "glassFrame") {
          m.emissive.set(css("--glassFrame"));
          m.emissiveIntensity = 0.48;
        } else {
          m.emissive.setRGB(0, 0, 0);
          m.emissiveIntensity = 0;
        }
      }
    });
  }
  for (const [id, c] of callouts) {
    c.el.classList.toggle("selected", id === state.selected || !!focus?.has(id));
    c.el.classList.toggle("dim", (state.selected !== null && id !== state.selected) || (!!focus && !focus.has(id)));
  }
  paintEdges();
  markLinkedLevers();
  for (const b of document.querySelectorAll<HTMLButtonElement>(".tree button")) b.setAttribute("aria-pressed", String(b.dataset.id === state.selected));
  if (state.drawerTab === ABOUT_TAB) renderDetail();
  syncEngineFlow();
  applyExplode();
}

function cabinModuleForZone(role: CabinServiceRole, zone: string) {
  if (!model || zone === "all") return;
  const rooms = model.cabin.modules.filter(m => m.role === role).sort((a, b) => a.x0 - b.x0);
  if (zone === "front") return rooms[0];
  if (zone === "aft") return rooms.at(-1);
  return rooms.find(m => m.x0 > rooms[0].x0 + 3 && m.x1 < rooms.at(-1)!.x1 - 3);
}

function cabinZoneBounds() {
  if (!model) return;
  const zone = $<HTMLSelectElement>("cabin-zone").value;
  if (zone === "all") return;
  const modules = model.cabin.modules;
  if (!modules.length) return;
  const front = Math.min(...modules.map(m => m.x0)), aft = Math.max(...modules.map(m => m.x1));
  const mid = (front + aft) / 2;
  const role = selectedCabinService() ?? (state.selected === "operatorItems" ? "galley" : undefined);
  const room = role && cabinModuleForZone(role, zone);
  if (room) return { x0: room.x0 - .7, x1: room.x1 + .7, side: Math.sign(room.z0 + room.z1) };
  const x0 = zone === "front" ? front - .15 : zone === "aft" ? aft - 5.2 : mid - 2.7;
  return { x0, x1: x0 + 5.4, side: 0 };
}

function aimInside() {
  if (!model) return;
  const service = selectedCabinService();
  const side = service || state.selected === "operatorItems" ? cabinZoneBounds()?.side : 0;
  const direction = state.selected === "apu" ? model.apu.direction
    : reviewingCockpit() ? (model.captainView ? new THREE.Vector3(1, .92, .48) : new THREE.Vector3(-1, .41, .40)).normalize()
    : reviewingSeats() ? new THREE.Vector3(-.84, .63, .85).normalize()
    : service && side ? new THREE.Vector3(-side * (service === "lavatory" ? .15 : .45), service === "lavatory" ? .89 : .62, -side).normalize()
    : side ? new THREE.Vector3(.65, .65, -side).normalize() : new THREE.Vector3(-.10, 1, .48).normalize();
  const distance = camera.position.distanceTo(controls.target);
  camera.position.copy(controls.target).addScaledVector(direction, distance || 12);
  camera.lookAt(controls.target);
  controls.update();
}

function aimAtSpoilers(): void {
  const direction = new THREE.Vector3(.95, .36, -.24 * (selectedSide || 1)).normalize();
  const distance = camera.position.distanceTo(controls.target);
  camera.position.copy(controls.target).addScaledVector(direction, distance || 12);
  camera.lookAt(controls.target);
  controls.update();
}

const interiorViewButtons = Array.from($("interior-views").querySelectorAll<HTMLButtonElement>("[data-interior-view]"));
const exteriorDirection = camera.position.clone().sub(controls.target).normalize();
const availableCaptainView = () => accepted?.aircraftId === state.aircraftId ? model?.captainView : undefined;
let exteriorFogColor: THREE.Color | undefined;

function syncInteriorButtons(): void {
  for (const button of interiorViewButtons) {
    const view = interiorViewFor(button.dataset.interiorView);
    button.setAttribute("aria-pressed", String(view === state.interiorView));
    if (view === "pilot") button.hidden = !availableCaptainView();
    if (view === "deck" || consoleView(view)) button.hidden = !neoDeck(model?.aircraftId);
    if(view==="overhead") button.hidden=model?.aircraftId!=="a320neo";
    if(cabinView(view)) button.hidden = !model?.cabin.rows.length;
  }
}

function interiorCamera(view: InteriorView | null): CaptainView | undefined {
  if (!model || !insideView(view)) return;
  if (view === "pilot") return availableCaptainView();
  if (view==="overhead" && model.aircraftId!=="a320neo") return;
  if (!cabinView(view) && !neoDeck(model.aircraftId)) return;
  const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const station = consoleView(view);
  if (station) return { eye: new THREE.Vector3().fromArray(station.eye), direction: new THREE.Vector3().fromArray(station.look) };
  if (view === "deck") return { eye: point(3.70, .69, 0), direction: point(-1, -.24, 0) };
  const { floorY, rows } = model.cabin;
  if (!rows.length) return;
  // Anchor the passenger viewpoints to the selected layout and its actual row pitch.
  if (view === "passenger") {
    const panes = cabinPanes(result.ev.definition, 1);
    // Find a seat with a clear view of a pane a little forward of the eye.
    const options = rows.slice(3, 10);
    const score = (row: typeof rows[number]) =>
      Math.min(...panes.map(w => Math.abs(row.x0 + .35 - (w.x0 + w.x1) / 2 - .23)));
    const row = options.sort((a,b) => score(a)-score(b))[0] ?? rows[0];
    return { eye: point(row.x0 + .35, floorY + 1.17, 1.425), direction: point(-1, .07, 1.07) };
  }
  if (view === "frontrow") return { eye: point(rows[0].x0 - .91, floorY + 1.39, .03), direction: point(1, -.165, 0) };
  return { eye: point(rows[Math.floor(rows.length * .72)].x0, floorY + 1.47, 0), direction: point(-1, -.075, 0) };
}

let interiorPass: ReturnType<typeof interiorShadows> | undefined;
let interiorDirty = true;
controls.addEventListener("change", () => { interiorDirty = true; });
function setInteriorCamera(view?: CaptainView): void {
  const inside = !!view;
  interiorDirty = true;
  if (inside && (cabinView() || neoDeck(model?.aircraftId))) interiorPass ??= interiorShadows();
  else if (interiorPass) {
    interiorPass.dispose();
    interiorPass = undefined;
  }
  const overlay = $<HTMLDetailsElement>("cockpit-view-controls");
  (inside ? overlay : $("interior-views-home")).append($("interior-views"));
  overlay.hidden = !inside;
  overlay.open = false;
  document.documentElement.classList.toggle("cockpit-review", inside);

  const canvas = renderer.domElement;
  $("console-zoom-label").hidden = !consoleView();
  $("cockpit-view-title").textContent = pilotView() && neoDeck(model?.aircraftId)
    ? "Виды самолёта · без индикации" : "Виды самолёта";
  if (camera.zoom !== 1) {
    camera.zoom = 1;
    camera.updateProjectionMatrix();
  }
  $<HTMLInputElement>("console-zoom").value = "1";
  controls.enablePan = controls.enableZoom = !inside;
  if (view) {
    // Keep head turns inside the space around the viewer's eyes.
    const radius = .018;
    const forward = view.direction.clone().normalize();
    camera.position.copy(view.eye);
    controls.target.copy(view.eye).addScaledVector(forward, radius);
    // OrbitControls reports a zoom every frame if both limits are exactly
    // equal and the recomputed length differs by a rounding error.
    controls.minDistance = radius - 1e-6;
    controls.maxDistance = radius + 1e-6;
    controls.minAzimuthAngle = cabinView() ? -Infinity : .55;
    controls.maxAzimuthAngle = cabinView() ? Infinity : 2.45;
    controls.minPolarAngle = cabinView() ? .35 : consoleView() ? .04 : .64;
    controls.maxPolarAngle = cabinView() ? 2.7 : consoleView() ? 3.10 : 2.10;
    camera.near = .035;
    const sky = new THREE.Color("#a8c6dd");
    scene.background = sky;
    if (scene.fog instanceof THREE.Fog) {
      exteriorFogColor ??= scene.fog.color.clone();
      scene.fog.color.copy(sky);
    }
    canvas.tabIndex = 0;
    const label = interiorViewButtons.find(b => b.dataset.interiorView === state.interiorView)?.textContent;
    canvas.setAttribute("aria-label", [aircraftLabel(state.aircraftId), label].join(" · "));
  } else {
    controls.minDistance = 0;
    controls.maxDistance = Infinity;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;
    camera.near = .5;
    camera.fov = 32;
    scene.background = new THREE.Color(css("--bg"));
    if (scene.fog instanceof THREE.Fog && exteriorFogColor) scene.fog.color.copy(exteriorFogColor);
    exteriorFogColor = undefined;
    canvas.removeAttribute("tabindex");
    canvas.removeAttribute("aria-label");
  }
  controls.update();
  resize();
  if (inside) canvas.focus({ preventScroll: true });
}

// Inspect small legends without moving the eye through controls or panels.
function setConsoleZoom(value: number) {
  camera.zoom = THREE.MathUtils.clamp(value, 1, 5);
  $<HTMLInputElement>("console-zoom").value = String(camera.zoom);
  camera.updateProjectionMatrix();
  interiorDirty = true;
}
$("console-zoom").addEventListener("input", e => setConsoleZoom((e.target as HTMLInputElement).valueAsNumber));
renderer.domElement.addEventListener("wheel", e => {
  if (!consoleView() || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const amount = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
  setConsoleZoom(camera.zoom * Math.exp(-amount * .0025));
}, { passive: false });

function openInteriorView(view: InteriorView | null, zone: CabinZone = "front"): void {
  if (insideView(view) && !interiorCamera(view)) return;
  select(view ? interiorParts[view] : null, 0, view ? { view, zone } : undefined);
  if (insideView(view)) $<HTMLDetailsElement>("cockpit-view-controls").open = false;
}

function select(id: string | null, hitSide = 0, interior?: { view: InteriorView; zone: CabinZone }, preferredTab?: string): void {
  const previousView = state.interiorView;
  const view = interior?.view ?? null;
  if (!previousView && view) exteriorDirection.copy(camera.position).sub(controls.target).normalize();
  if (previousView || view) {
    state.interiorView = view;
    state.hovered = null;
    state.focus = null;
    renderer.domElement.style.cursor = "";
    mobilePose = null;
    aim = null;
    cameraFrameReady = false;
    if (insideView(view) || insideView(previousView)) setInteriorCamera(interiorCamera(view));
  }
  const showingAll = mobileLayout.matches && (mobileAllLevers || !$("mobile-settings-panel").hidden);
  if (mobileLayout.matches) { closeMobileConstraints(); $("mobile-results-panel").hidden = true; $("mobile-settings-panel").hidden = true; mobileAllLevers = false; }
  const side = id && individualSideParts.has(id) ? hitSide : 0;
  const same = !interior && !showingAll && state.selected === id && (!side || side === selectedSide)
    && (!preferredTab || preferredTab === state.drawerTab);
  state.selected = same ? null : id;
  selectedSide = 0;
  if (state.selected) {
    const group = model?.parts.get(state.selected)?.group;
    if (group && individualSideParts.has(state.selected)) {
      // A tree or callout selects the near instance of a paired assembly.
      const nearSide = group.worldToLocal(camera.position.clone()).z < 0 ? -1 : 1;
      selectedSide = side || (group.children.some(m => m.userData.side === nearSide) ? nearSide : 0);
    }
    if (selPart !== state.selected) selK = 0;
    selPart = state.selected;
    const family = $("tree").querySelector<HTMLDetailsElement>(`details[data-family="${familyOf(state.selected)}"]`);
    if (family) family.open = true;
    const groups = linkedGroups(state.selected);
    state.drawerOpen = mobileLayout.matches
      ? !interior && state.selected !== "engines"
      : !insideView(view) && view !== "cockpit";
    state.drawerTab = preferredTab && groups.includes(preferredTab) ? preferredTab : groups[0] ?? ABOUT_TAB;
    if (inspectedMechanism()==="doors") aimAtDoor();
    if (inspectingSpoilers()) aimAtSpoilers();
    if (!cabinView() && (cabinPart(state.selected) || state.selected === "apu")) {
      $<HTMLSelectElement>("cabin-zone").value = interior?.zone ?? (state.selected === "operatorItems" ? "front" : "all");
      aimInside();
    }
    if (reviewingCockpit() && !pilotView()) aimInside();
    // Use a near side view for the airflow, with enough front angle to see the fan.
    if (state.selected === "engines" || state.selected === "gear.main" || state.selected === "gear.nose") {
      const side = selectedSide || (camera.position.z < controls.target.z ? -1 : 1);
      const direction = (state.selected === "engines" ? new THREE.Vector3(-.25, .16, side)
        : state.selected === "gear.main" ? new THREE.Vector3(.62, -.53, side) : new THREE.Vector3(-.42, .06, side)).normalize();
      const distance = camera.position.distanceTo(controls.target);
      camera.position.copy(controls.target).addScaledVector(direction, distance);
      camera.lookAt(controls.target);
      controls.update();
    }
  } else {
    state.drawerOpen = false;
    if (previousView) {
      camera.position.copy(controls.target).addScaledVector(exteriorDirection, 12);
      controls.update();
    }
  }
  applySelection();
  renderLevers();
  if (mobileLayout.matches) {
    syncMobileActions();
  }
  requestCameraFrame();
}

/** Рамка считается только после изменения модели/выбора/макета, не на ручной zoom/orbit. */
let cameraFramePending = false;
let cameraFrameReady = false;
let cameraInteracting = false;
let frameLowerBeacon: THREE.Mesh | undefined;
let aim: {
  fromTarget: THREE.Vector3; toTarget: THREE.Vector3;
  direction: THREE.Vector3; fromDistance: number; toDistance: number; t: number;
} | null = null;
function requestCameraFrame(): void {
  cameraFramePending = true;
}
controls.addEventListener("start", () => {
  cameraInteracting = true;
  cameraFramePending = false;
  aim = null;
});
controls.addEventListener("end", () => { cameraInteracting = false; });

/** Свободная область сцены по реальным плашкам, включая закрытую панель и KPI compare. */
function sceneFrameArea(): SceneFrameArea {
  const rect = viewport.getBoundingClientRect();
  const inset = 14;
  let top = inset;
  let bottom = inset;
  const intersects = (r: DOMRect) => r.width > 0 && r.height > 0 && r.right > rect.left
    && r.left < rect.right && r.bottom > rect.top && r.top < rect.bottom;
  const metrics = $("metrics");
  if (getComputedStyle(metrics).position === "absolute") {
    for (const el of [metrics, ...metrics.querySelectorAll<HTMLElement>(".kpi-compare")]) {
      const r = el.getBoundingClientRect();
      if (intersects(r)) top = Math.max(top, r.bottom - rect.top + inset);
    }
  }
  if (closeDetailView() || state.selected === "engines") {
    const actions = document.querySelector<HTMLElement>(".mobile-actions")?.getBoundingClientRect();
    if (actions && intersects(actions)) bottom = Math.max(bottom, rect.bottom - actions.top + inset);
  }
  let left = inset, right = inset;
  for (const panel of [$("drawer"), $("mobile-constraints-panel"), $("mobile-results-panel"), $("mobile-settings-panel")]) {
    const position = getComputedStyle(panel).position;
    if (position !== "absolute" && position !== "fixed") continue;
    const r = panel.getBoundingClientRect();
    if (!intersects(r)) continue;
    if (position === "fixed" && matchMedia("(orientation: landscape)").matches) right = Math.max(right, rect.right - r.left + inset);
    else bottom = Math.max(bottom, rect.bottom - r.top + inset);
  }
  return { width: rect.width, height: rect.height, top, bottom, left, right };
}

function frameCamera(): void {
  if (!model || cameraInteracting) return;
  if (insideView()) {
    const aspect = viewport.clientWidth / viewport.clientHeight;
    if (!Number.isFinite(aspect) || aspect <= 0) return;
    camera.aspect = aspect;
    const station = consoleView();
    const horizontalFov = station?.width ?? (cabinView() ? (aspect < .85 ? 77 : 96)
      : state.interiorView === "deck" ? (aspect < .85 ? 87 : 99) : aspect < .85 ? 100 : 105);
    const verticalFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(horizontalFov / 2)) / aspect));
    camera.fov = THREE.MathUtils.clamp(verticalFov, station?.height ?? 50, cabinView() ? 105 : model.aircraftId === "a320neo" ? 111 : 126);
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    cameraFrameReady = true;
    cameraFramePending = false;
    return;
  }
  const area = sceneFrameArea();
  const selected = state.selected ? model.parts.get(state.selected) : undefined;
  const subject = selected?.group ?? model.root;
  const spoilers = inspectingSpoilers() ? subject.children.filter(mesh =>
    mesh.userData.hinge?.kind === "spoiler" && (!selectedSide || mesh.userData.side === selectedSide)) : [];
  const subjectPoints = () => {
    if(inspectedMechanism()==="doors")return subject.children.filter(m=>m instanceof THREE.Mesh &&
      m.geometry.userData.airframeDoor?.door.id===doorOptions.value && m.geometry.userData.airframeDoor?.action!=="hold")
      .flatMap(m=>meshFramePoints(m));
    if (spoilers.length) return spoilers.flatMap(mesh => meshFramePoints(mesh));
    const points = meshFramePoints(subject, selectedSide);
    if (engineFlow?.group.visible) points.push(...meshFramePoints(engineFlow.group));
    return points;
  };
  let points = subjectPoints();
  // Центр вращения выбранного узла должен совпадать с его конечной позой.
  const previous = selK;
  const next = state.selected ? 1 : 0;
  const phase = PHASES[state.phase];
  if (next !== previous || phase.gear !== env.current.gear || phase.flaps !== env.current.flaps || phase.groundDrop !== env.current.drop) {
    selK = next;
    pose(phase, phase.groundDrop);
    const final = subjectPoints();
    if (selected && final.length) points = final;
    else points.push(...final);
    selK = previous;
    pose();
  }
  const mechanism = selected ? inspectedMechanism(selected.id) : null;
  if (mechanism === "gear" || mechanism === "doors" || mechanism === "spoilers" || isTailControl(mechanism)) {
    // Fit the whole sweep once so comparisons and slider movement share the camera.
    const extension = inspectionTravel[mechanism];
    for (const sample of [0, .25, .5, .75, 1]) {
      if (extension === sample) continue;
      inspectionTravel[mechanism] = sample;
      pose();
      points.push(...subjectPoints());
    }
    inspectionTravel[mechanism] = extension;
    pose();
  }
  if (reviewingCockpit() && !model.captainView) {
    for (const mesh of model.parts.get("fuselage")?.group.children ?? []) {
      if (isCockpitGlazing(mesh.userData.tone)) points.push(...meshFramePoints(mesh));
    }
  }
  if (selected && inspectingCabin()) {
    const bounds = cabinZoneBounds();
    if (bounds) {
      const b = new THREE.Box3().setFromPoints(points);
      const origin = selected.group.getWorldPosition(new THREE.Vector3());
      b.min.x = origin.x + bounds.x0;
      b.max.x = origin.x + bounds.x1;
      const role = selectedCabinService();
      const room = role && cabinModuleForZone(role, $<HTMLSelectElement>("cabin-zone").value);
      if (room) {
        b.min.set(origin.x + room.x0, origin.y + model.cabin.floorY, origin.z + room.z0);
        b.max.set(origin.x + room.x1, origin.y + model.cabin.floorY + room.heightM, origin.z + room.z1);
      }
      if (reviewingSeats()) {
        const rows = model.cabin.rows.filter(row => row.x1 >= bounds.x0 && row.x0 <= bounds.x1);
        if (rows.length) {
          b.min.x = origin.x + rows[0].x0 - .10;
          b.max.x = origin.x + rows[Math.min(1, rows.length - 1)].x1 + .10;
          b.max.y = b.min.y + 1.25;
          b.min.z = origin.z + .2;
        }
      }
      points = [];
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) points.push(new THREE.Vector3(x,y,z));
    }
  }
  if (frameLowerBeacon) {
    points.push(...meshFramePoints(frameLowerBeacon));
    frameLowerBeacon = undefined;
  }
  if (!points.length) points = meshFramePoints(model.root);
  const frame = fitAircraftFrame(points, camera.position.clone().sub(controls.target), camera.up,
    camera.fov, camera.zoom, camera.near, area);
  if (!frame) return;
  cameraFramePending = false;
  camera.setViewOffset(area.width, area.height, frame.offsetX, frame.offsetY, area.width, area.height);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const projected = new THREE.Vector3();
  const currentFits = points.every((point) => {
    projected.copy(point).project(camera);
    const x = (projected.x + 1) * area.width / 2;
    const y = (1 - projected.y) * area.height / 2;
    return x >= area.left && x <= area.width - area.right && y >= area.top
      && y <= area.height - area.bottom && projected.z > -1 && projected.z < 1;
  });
  // Если новая панель уже перекрывает самолёт, вписываем сразу. Плавное приближение
  // безопасно, когда весь самолёт помещается и в начальный, и в конечный кадр.
  if (cardPreview || !cameraFrameReady || reduceMotion || !currentFits) {
    controls.target.copy(frame.target);
    camera.position.copy(frame.position);
    aim = null;
  } else {
    aim = {
      fromTarget: controls.target.clone(), toTarget: frame.target,
      direction: frame.direction, fromDistance: camera.position.distanceTo(controls.target),
      toDistance: frame.distance, t: 0,
    };
  }
  cameraFrameReady = true;
}

function stepCamera(dt: number): void {
  if (cameraFramePending) frameCamera();
  // Разбор выбранного агрегата: 0,6 с туда и обратно.
  const want = state.selected ? 1 : 0;
  const was = selK;
  selK = reduceMotion ? want : Math.max(0, Math.min(1, selK + Math.sign(want - selK) * dt / 0.6));
  if (selK === 0 && !state.selected) selPart = null;
  if (was !== selK) applyExplode();
  if (!aim) return;
  aim.t = reduceMotion ? 1 : Math.min(1, aim.t + dt / 0.45);
  const k = ease(aim.t);
  const p = aim.fromTarget.clone().lerp(aim.toTarget, k);
  const distance = THREE.MathUtils.lerp(aim.fromDistance, aim.toDistance, k);
  controls.target.copy(p);
  camera.position.copy(p).addScaledVector(aim.direction, distance);
  if (aim.t >= 1) aim = null;
}

/** Рычаги, которые действуют на выбранный агрегат. */
function linkedControls(id: string | null): Control[] {
  return id ? controlsFor(AIRCRAFT[state.aircraftId]).filter((c) => c.parts.includes(id)) : [];
}
/** Группы рычагов агрегата — вкладки нижней панели. */
function linkedGroups(id: string | null): string[] {
  const groups: string[] = [...new Set(linkedControls(id).map((c) => c.group))];
  if (hasGroundSpoilers(id)) groups.unshift(SPOILERS_TAB);
  if (mechanismFor(id)==="elevator") groups.unshift(TRIM_TAB);
  if (mechanismFor(id)) groups.unshift(TRAVEL_TAB);
  if(id==="fuselage")groups.push(DOORS_TAB);
  if (cabinPart(id)) groups.unshift(CABIN_TAB);
  if (id === "nacelles" && model?.parts.get(id)?.group.children.some(o =>
    o instanceof THREE.Mesh && o.geometry.userData.reverserOrigin)) groups.unshift(REVERSER_TAB);
  if (id === "nacelles" && result && pylonFor(nacelleStyleFor(result.ev.definition.engine))) groups.splice(groups.includes(REVERSER_TAB) ? 1 : 0,0,MOUNTS_TAB);
  return groups;
}
function markLinkedLevers(): void {
  const ids = new Set(linkedControls(state.selected).map((c) => c.id));
  for (const row of document.querySelectorAll<HTMLElement>(".lever[data-row]")) row.classList.toggle("linked", ids.has(row.dataset.row!));
}

/** Наведение на рычаг: его агрегаты светятся, остальные становятся «стеклом» (как рентген в роликах ОДК). */
let focusCtrl: string | null = null;
function setFocusCtrl(id: string | null): void {
  if (id === focusCtrl) return;
  focusCtrl = id;
  const c = CONTROLS.find((x) => x.id === id);
  const parts = c?.focus ?? c?.parts ?? [];
  state.focus = parts.length ? new Set(parts) : null;
  applySelection();
}

// ——— Левая панель: сценарии, режим, рычаги ———
function renderScenarios(): void {
  const box = $("scenarios");
  const fam = scenarioFamily(state.aircraftId);
  box.innerHTML = SCENARIOS.filter((s) => scenarioFamily(s.aircraft) === fam).map(
    (s) => `<button class="chip" data-scenario="${s.id}" aria-pressed="${s.id === state.scenarioId}">${s.title}</button>`,
  ).join("");
  for (const b of box.querySelectorAll<HTMLButtonElement>("button"))
    b.addEventListener("click", () => applyScenario(b.dataset.scenario === state.scenarioId ? null : b.dataset.scenario!));
  const s = SCENARIOS.find((x) => x.id === state.scenarioId);
  const text = $("scenario-text");
  const e = state.evolution;
  text.textContent = e ? `${e.label} · ${nf(e.mission.distanceNm)} мор. миль · ${nf(e.mission.passengers)} пасс.` : s?.text ?? (fam === "b737-800"
    ? "737-800 · CFM56-7B26. Для сравнения компоновок выберите салон."
    : fam === "b737-8"
    ? "Сценарии про решения самого 737: что дал бы больший вентилятор, старое крыло, пилон."
    : fam === "tu214"
      ? usesTu214V1(state.aircraftId)
        ? "Версия FlightCost v1 для расчёта и сохранения проекта. Рабочий сценарий 65 265 кг доступен в отдельной вкладке Aircraft Designer."
        : AIRCRAFT_CHOICES[state.aircraftId].variant === "operational"
        ? "Рабочая точка: OEW 65 265 кг, нагрузка 22 370 кг, дальность 3 800 км. MZFW 87 635 кг — допущение модели. Вариант «КДСТ 2020» показывает расчёт при опубликованном пределе 86 000 кг."
        : AIRCRAFT_CHOICES[state.aircraftId].variant === "published-limit"
          ? "Предел MZFW 86 000 кг по карте Росавиации FATA-02019A (2020). При опорной OEW 65 265 кг это даёт до 20 735 кг нагрузки. Дальность рассчитана моделью."
          : "Иллюстративная заводская комплектация с OEW 59 000 кг. Дальность рассчитана моделью."
    : fam === "b757"
      ? "757-200: выберите RB211 или PW2037 и сравните расчёт. Исходная масса пока недооценена; это контрольный тип для модели масс."
      : "Сценарии — готовые наборы рычагов с объяснением. Нажмите ещё раз, чтобы снять.");
  document.querySelector(".scenario-label")!.textContent = fam === "b757" ? "757-200" : fam === "tu214" ? "Ту-214" : "Сценарии";
  text.classList.toggle("idle", !s);
  text.title = s ? "Нажмите, чтобы развернуть" : "";
  text.classList.remove("open");
}

$("scenario-text").addEventListener("click", (e) => (e.currentTarget as HTMLElement).classList.toggle("open"));

function applyScenario(id: string | null): void {
  if (leverDrag) leverDrag.discarded = true;
  state.scenarioId = id;
  const s = SCENARIOS.find((x) => x.id === id);
  if (s) {
    if (s.aircraft !== state.aircraftId && state.interiorView) openInteriorView(null);
    state.evolution = null;
    state.aircraftId = s.aircraft;
    state.layoutId = presetFor(s.aircraft)?.defaultLayoutId ?? AIRCRAFT[s.aircraft].cabinLayout?.id ?? "";
    state.flightCostError = null;
    state.mode = s.mode;
    state.values = { ...defaults(definitionFor(s.aircraft)), ...s.values };
  } else {
    state.values = defaults(editorBaseDefinition());
  }
  syncHeader();
  renderScenarios();
  schedule();
}

function syncAircraftTitle(): void {
  const id = accepted?.aircraftId ?? state.aircraftId;
  // Use the catalogue preset in a separate tab so the current design and
  // any FlightCost import remain intact in the editor.
  const fleet = $<HTMLAnchorElement>("nav-fleet");
  fleet.href = "/?" + new URLSearchParams({model:id, view:"fleet", unit:"engine", detail:"core", extension:"50"});
  fleet.title = "Агрегаты · " + aircraftLabel(id) + " · базовая модель в новой вкладке";
  const nameNow = AIRCRAFT[id].shortName ?? aircraftLabel(id);
  if(!explicitConfig && !isLocalReview && (typePage ? presetFor(id)?.icao===typePage : id===(enginePage?.aircraftId ?? "a320ceo"))){
    document.title=typePageTitle;
    return;
  }
  document.querySelector(".brand h1")!.textContent = `${nameNow} в разборе`;
  document.title = typePage && presetFor(id)?.icao === typePage ? typePageTitle : `${nameNow} в разборе`;
}

function syncHeader(): void {
  syncAircraftTitle();
  syncPickers();
  renderLiveries();
  for (const o of document.querySelectorAll<HTMLButtonElement>("[data-mode]")) o.setAttribute("aria-checked", String(o.dataset.mode === state.mode));
  const select = $("cabin-layout") as HTMLSelectElement;
  const preset = presetFor(state.aircraftId);
  const details = $<HTMLDetailsElement>("aircraft-details");
  details.hidden = isFlightCostEmbed || !preset;
  if (preset && !isFlightCostEmbed && details.dataset.aircraftType !== preset.icao) {
    details.open = false;
    details.innerHTML = renderAircraftDetails(preset.icao);
    details.dataset.aircraftType = preset.icao;
  }
  select.hidden = !preset;
  select.disabled = !!state.evolution;
  select.title = state.evolution ? "Компоновка зафиксирована для сравнения этапов" : "";
  document.querySelector<HTMLLabelElement>('label[for="cabin-layout"]')!.hidden = !preset;
  document.querySelector<HTMLElement>(".fc-exchange")!.hidden = !preset;
  select.replaceChildren();
  for (const layout of preset?.layouts ?? []) {
    const option = document.createElement("option");
    option.value = layout.id;
    option.textContent = layout.label;
    option.selected = layout.id === state.layoutId;
    select.appendChild(option);
  }
  const warning = $("fc-warning");
  warning.hidden = !state.flightCostError;
  warning.textContent = state.flightCostError ?? "";
  if (state.flightCostError) {
    // A FlightCost PW1100G link may show the A20N airframe as a preview,
    // but export stays blocked until the user explicitly selects LEAP-1A.
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.textContent = `Я выбираю модель ${preset?.engine ?? "этого двигателя"}`;
    confirm.addEventListener("click", () => {
      state.flightCostError = null;
      syncHeader();
      schedule();
    });
    warning.append(" ", confirm);
  }
}

function controlDisplay(c: Control, def: AircraftDefinition) {
  const v = state.values[c.id];
  const limitedRaise = c.kind === "range" && c.id === "raise" && state.aircraftId === accepted?.aircraftId && raiseLimit <= c.max;
  const disabled = (c.id === "mach" && state.values.lrc === true) || (limitedRaise && raiseLimit <= 0);
  const changed = isChanged(c, def, v) && !(c.id === "mach" && disabled);
  const hint = limitedRaise
    ? `Предел по зазору до крыла — ${Math.round(raiseLimit * 100)} см.${v === raiseLimit ? " Выше поднять нельзя." : ""}`
    : disabled ? "Отключите LRC, чтобы задать постоянный Мах. Фактические скорости показаны справа."
    : `${c.hint}${changed && c.kind === "range" ? ` · база ${c.format(c.base(def) as number)}` : ""}`;
  return { v, disabled, changed, hint, max: c.kind === "range" ? (limitedRaise ? raiseLimit : c.max) : 0 };
}

function controlRow(c: Control, def: AircraftDefinition): string {
  const { v, disabled, changed, hint, max } = controlDisplay(c, def);
  const hintTitle = hint.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  if (c.kind === "toggle")
    return `<label class="lever toggle${changed ? " changed" : ""}" data-row="${c.id}">
      <input id="ctrl-${c.id}" type="checkbox" data-ctrl="${c.id}" ${v ? "checked" : ""} />
      <span class="lever-text"><span class="lever-label">${c.label}</span><span class="lever-hint" id="hint-${c.id}" title="${hintTitle}">${hint}</span></span>
    </label>`;
  const baseV = c.base(def);
  return `<div class="lever range${changed ? " changed" : ""}" data-row="${c.id}">
    <div class="lever-top"><label class="lever-label" for="ctrl-${c.id}">${c.label}</label><output id="out-${c.id}">${disabled && c.id === "mach" ? "LRC" : c.format(v as number)}</output></div>
    <input id="ctrl-${c.id}" type="range" data-ctrl="${c.id}" min="${c.min}" max="${max}" step="${c.step}" value="${v}" aria-describedby="hint-${c.id}"
      ${disabled ? "disabled" : ""} style="--base:${((baseV - c.min) / (max - c.min || 1)) * 100}%" />
    <span class="lever-hint" id="hint-${c.id}" title="${hintTitle}">${hint}</span>
  </div>`;
}

let leversBuilt = "";
let leverDrag: {
  input: HTMLInputElement;
  pointerId: number;
  preview: number | null;
  released: boolean;
  discarded: boolean;
} | null = null;
let leverKeyboard: HTMLInputElement | null = null;
const leverAdjustmentKeys = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

function commitLeverValue(id: string, value: number | boolean): boolean {
  if (state.values[id] === value) return false;
  state.values = { ...state.values, [id]: value };
  if (state.scenarioId !== null) {
    state.scenarioId = null;
    renderScenarios();
  }
  return true;
}

function commitReleasedLever(): boolean {
  const drag = leverDrag;
  if (!drag?.released) return false;
  leverDrag = null;
  return !drag.discarded && drag.input.isConnected && drag.preview !== null
    && commitLeverValue(drag.input.dataset.ctrl!, drag.preview);
}

$("levers").addEventListener("pointerdown", event => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== "range" || !input.dataset.ctrl || input.disabled || event.button !== 0) return;
  if (leverDrag && !leverDrag.released) return;
  // A second gesture can start before the calculation frame runs.
  if (commitReleasedLever()) schedule();
  leverDrag = { input, pointerId: event.pointerId, preview: null, released: false, discarded: false };
});
for (const name of ["pointerup", "pointercancel"] as const) window.addEventListener(name, event => {
  const drag = leverDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  // Native input/change can arrive after pointerup in the same frame.
  drag.released = true;
  requestCalculationFrame();
});
function updateReverserControl(): void {
  const input = $<HTMLInputElement>("reverser-deployment");
  const style = nacelleStyleFor(result.ev.definition.engine);
  const pct = Math.round(100 * state.reverserDeployment);
  const position = pct === 0 ? "Убран · 0%" : pct === 100 ? "Выпущен · 100%" : `${pct}% хода`;
  if (model) {
    const gap = installedGroundClearance(model, state.reverserDeployment);
    const ground = $("reverser-ground");
    ground.textContent = `До земли в этом положении: ${nf(gap * 100, 1)} см.`
      + (gap <= 0 ? " Расчётный контакт с землёй." : " Эксплуатационный допуск зависит от условий массы, CG и стоек.");
  }
  input.max = String(reverserLimit);
  input.disabled = reverserLimit === 0;
  input.value = String(pct);
  input.setAttribute("aria-valuetext", position);
  $("reverser-position").textContent = position;
  $("reverser-hint").textContent = reverserLimit < 100
    ? `При этой установке доступно ${reverserLimit}% хода по зазору до крыла. Для большего хода опустите двигатель или уменьшите диаметр гондолы.`
    : isFleetStyle(style) ? fleetPackages[style].reverserLabel : "Обечайки открывают решётки, створки поворачиваются в канал вентилятора. Ход в модели приближённый.";
}
$("reverser-deployment").addEventListener("input", (event) => {
  state.reverserDeployment = (event.currentTarget as HTMLInputElement).valueAsNumber / 100;
  updateReverserControl();
  pose();
});
/**
 * Нижняя панель. Выбран агрегат — его рычаги по группам и вкладка «Об агрегате»; ничего не выбрано —
 * все рычаги по группам (панель открывается кнопкой «Рычаги»).
 */
$("expose-mounts").addEventListener("change", event => {
  exposeMounts = (event.currentTarget as HTMLInputElement).checked;
  applyExplode();
});
$("expose-gear-bay").addEventListener("change", () => {
  applySelection();
  renderLevers();
});
$("cabin-zone").addEventListener("change", () => {
  if (state.interiorView) applySelection();
  aimInside();
  requestCameraFrame();
});
function aimAtDoor(){
  const side=doorOptions.value.endsWith("L")?1:-1;
  const direction=new THREE.Vector3(.26,.08,side).normalize();
  camera.position.copy(controls.target).addScaledVector(direction,Math.max(3,camera.position.distanceTo(controls.target)));
  controls.update();
}
doorOptions.addEventListener("change",()=>{pose();aimAtDoor();requestCameraFrame();});
$("expose-apu").addEventListener("change", applySelection);
$("apu-access-range").addEventListener("input",event=>{
  accessTravel=(event.currentTarget as HTMLInputElement).valueAsNumber/100;
  $("apu-access-position").textContent=Math.round(accessTravel*100)+"%";
  pose();
});
const spoilerPositionButtons = Array.from($("spoiler-comparison").querySelectorAll<HTMLButtonElement>("button"));
function syncTravelPosition(mechanism: InspectionMechanism): void {
  const pct = Math.round(100 * inspectionTravel[mechanism]);
  $<HTMLInputElement>("travel-range").value = String(pct);
  $("travel-position").textContent = isTailControl(mechanism) ?
    tailReading(mechanism,tailDegrees(mechanism,inspectionTravel[mechanism])) : pct + "%";
  if (mechanism === "spoilers") for (const button of spoilerPositionButtons) {
    button.setAttribute("aria-pressed", String(pct === Number(button.dataset.spoilerPosition)));
  }
}
function setInspectionTravel(mechanism: InspectionMechanism, percent: number): void {
  const center=mechanism==="elevator"?17/47:mechanism==="trim"?4/17.5:.5;
  inspectionTravel[mechanism] = isTailControl(mechanism) && percent===Math.round(100*center) ? center : percent/100;
  syncTravelPosition(mechanism);
  pose();
}
$("travel-range").addEventListener("input", event => {
  const mechanism = inspectedMechanism();
  if (mechanism) setInspectionTravel(mechanism, (event.currentTarget as HTMLInputElement).valueAsNumber);
});
for (const button of spoilerPositionButtons) button.addEventListener("click", () => {
  if (inspectingSpoilers()) setInspectionTravel("spoilers", Number(button.dataset.spoilerPosition));
});
let mobileAllLevers = false;
function renderLevers(): void {
  syncInteriorButtons();
  const def = AIRCRAFT[state.aircraftId];
  const notice = $("mount-notice");
  notice.hidden = !mountNotice;
  notice.textContent = mountNotice;
  const visible = controlsFor(def).filter((c) => !state.evolution || (c.id !== "mach" && c.id !== "lrc"));
  const activeControls = visible.filter((c) => c.id !== "mach" || state.values.lrc !== true);
  const allGroups = [...new Set(visible.map((c) => c.group))];
  const sel = mobileAllLevers ? null : state.selected;
  const groups = sel ? linkedGroups(sel) : allGroups;
  const tabs = sel ? [...groups, ABOUT_TAB] : groups;
  if (!tabs.includes(state.drawerTab)) state.drawerTab = tabs[0];
  const drawer = $("drawer");
  drawer.dataset.open = String(state.drawerOpen);
  drawer.dataset.mode = sel ? "part" : "all";
  $("drawer-toggle").setAttribute("aria-expanded", String(state.drawerOpen));
  const anyChanged = activeControls.some((c) => isChanged(c, def, state.values[c.id]));
  const nChanged = activeControls.filter((c) => isChanged(c, def, state.values[c.id])).length;
  $("drawer-toggle").innerHTML = state.drawerOpen ? "Рычаги ▾" : `Рычаги ▴${nChanged ? ` <span class="badge">${nChanged}</span>` : ""}`;
  ($("reset") as HTMLButtonElement).disabled = !anyChanged;
  const n = sel ? result?.ev.masses.byId.get(sel) : null;
  if (inspectingSpoilers(sel)) {
    $("drawer-title").innerHTML = '<span class="swatch" style="background:var(--structure)"></span><b>Спойлеры</b><span class="muted">ATA 27</span>';
  } else if (n && result) {
    const d = fmtDeltaKg(n.kg - (result.base.masses.byId.get(n.id)?.kg ?? n.kg));
    $("drawer-title").innerHTML = `<span class="swatch" style="background:var(--${familyOf(n.id)})"></span><b>${n.label}</b>
      <span class="muted">${fmtKg(n.kg)}${d ? ` <em class="${d.startsWith("−") ? "good" : "bad"}">${d}</em>` : ""}${n.ata ? ` · ATA ${n.ata}` : ""}</span>`;
  } else $("drawer-title").innerHTML = state.drawerOpen ? `<b>Все рычаги</b><span class="muted">нажмите на агрегат — останутся только его</span>` : "";
  const changedIn = (g: string) => activeControls.some((c) => c.group === g && isChanged(c, def, state.values[c.id]));
  $("drawer-tabs").innerHTML = tabs
    .map(
      (t) =>
        `<button role="tab" data-dtab="${t}" aria-selected="${t === state.drawerTab}">${t === ABOUT_TAB ? "Об агрегате" : t}${t !== ABOUT_TAB && changedIn(t) ? '<i class="dot"></i>' : ""}</button>`,
    )
    .join("");
  for (const b of $("drawer-tabs").querySelectorAll<HTMLButtonElement>("button"))
    b.onclick = () => {
      state.drawerTab = b.dataset.dtab!;
      if(state.drawerTab===DOORS_TAB) aimAtDoor();
      if (inspectingSpoilers()) aimAtSpoilers();
      applySelection();
      renderLevers();
      requestCameraFrame();
    };
  const about = state.drawerTab === ABOUT_TAB;
  const reverser = state.drawerTab === REVERSER_TAB;
  drawer.dataset.content = about ? "detail" : reverser ? "reverser" : "levers";
  $("reverser-panel").hidden = !reverser;
  $("detail").hidden = !about;
  const mechanism = inspectedMechanism(sel);
  $("travel-panel").hidden = !mechanism;
  doorOptions.hidden=mechanism!=="doors";
  $("spoiler-comparison").hidden = mechanism !== "spoilers";
  const cabin = state.drawerTab === CABIN_TAB && cabinPart(sel);
  $("cabin-panel").hidden = !cabin;
  $("apu-cutaway-view").hidden = mechanism !== "apu";
  $("apu-access-view").hidden = mechanism !== "apu" || !airbusFamily(state.aircraftId);
  const inspectingMounts = state.drawerTab === MOUNTS_TAB;
  $("pylon-panel").hidden = !inspectingMounts;
  $("levers").hidden = about || reverser || inspectingMounts || !!mechanism || cabin;
  if (cabin && model) {
    drawer.dataset.content = "cabin";
    const plan = model.cabin;
    const zones = $<HTMLSelectElement>("cabin-zone");
    const center = zones.querySelector<HTMLOptionElement>('option[value="mid"]')!;
    const role = selectedCabinService() ?? (sel === "operatorItems" ? "galley" : undefined);
    center.hidden = !!role && !cabinModuleForZone(role, "mid");
    if (center.hidden && zones.value === "mid") zones.value = "all";
    const count = (role: string) => plan.modules.filter(m => m.role === role).length;
    const business = plan.rows.reduce((n, r) => n + (r.class === "business" ? r.seats : 0), 0);
    $("cabin-counts").textContent = `Мест: ${plan.seatCount}${business ? ` (бизнес — ${business})` : ""} · рядов: ${plan.rows.length} · кухонных блоков: ${count("galley")} · туалетов: ${count("lavatory")}.`;
    $("cabin-layout-note").textContent = ["Служебные зоны показаны эскизно.", plan.capacityWarning].filter(Boolean).join(" ");
    return;
  }
  if (mechanism) {
    drawer.dataset.content = mechanism === "spoilers" ? "spoilers" : "travel";
    $("gear-bay-view").hidden = mechanism !== "gear" || state.selected !== "gear.main";
    syncTravelPosition(mechanism);
    if(mechanism==="doors"){
      $("travel-label").textContent="Открытие";
      $("travel-hint").textContent="Надкрыльные люки снимаются внутрь салона. Ход показан схематично.";
      return;
    }
    if (isTailControl(mechanism)) {
      const [name,low,high]=tailRanges[mechanism];
      $("travel-label").textContent=name;
      $("travel-hint").textContent=tailReading(mechanism,low)+" — "+tailReading(mechanism,high)+".";
      return;
    }
    if (mechanism === "spoilers") {
      $("travel-label").textContent = "Выпуск спойлеров";
      $("travel-hint").textContent = airbusFamily(state.aircraftId) ? "Крыло в посадочной конфигурации. Полный выпуск панелей — 50°." : "Показан выпуск на пробеге. Углы и положение секций приближённые.";
      return;
    }
    $("travel-label").textContent = mechanism === "gear" ? "Выпуск шасси" : "Выпуск механизации крыла";
    if (mechanism === "apu" && model) {
      $("travel-label").textContent = model.apu.name + (airbusFamily(state.aircraftId) ? " · впускная створка" : " · створки воздухозаборника");
      $("travel-hint").textContent = model.apu.note + " 0% — закрыто, 100% — открыто.";
      return;
    }
    $("travel-hint").textContent = inspectingGearBay()
      ? "0% — убрано, 100% — выпущено. Стенки выбранной ниши скрыты для осмотра."
      : "Ход в 3D: 0% — убрано, 100% — выпущено.";
    return;
  }
  if (inspectingMounts && result) {
    drawer.dataset.content = "mounts";
    const spec = pylonFor(nacelleStyleFor(result.ev.definition.engine));
    if (spec) {
      $("pylon-front").textContent = spec.forwardMountLabel;
      $("pylon-middle").textContent = spec.middleMountLabel ?? "";
      $("pylon-middle-row").hidden = !spec.middleMountLabel;
      $("pylon-rear").textContent = spec.rearMountLabel;
      $("pylon-cowls").textContent = spec.cowlLabel;
    }
    return;
  }
  if (reverser) {
    updateReverserControl();
    return;
  }
  if (about) {
    renderDetail();
    return;
  }
  const list = visible.filter((c) => c.group === state.drawerTab && (!sel || c.parts.includes(sel)));
  const contentKey = `${state.aircraftId}|${sel ?? ""}|${state.drawerTab}|${list.map((c) => c.id).join()}`;
  const box = $("levers");
  // Keep the native inputs attached while dragging or using the keyboard.
  if (leversBuilt === contentKey) {
    for (const c of list) {
      const { v, max, disabled, changed, hint } = controlDisplay(c, def);
      const input = $<HTMLInputElement>(`ctrl-${c.id}`);
      input.closest(".lever")!.classList.toggle("changed", changed);
      const note = $(`hint-${c.id}`);
      note.title = note.textContent = hint;
      if (c.kind === "toggle") {
        input.checked = Boolean(v);
        continue;
      }
      if ((leverDrag?.input === input && !leverDrag.discarded) || leverKeyboard === input) continue;
      input.max = String(max);
      input.value = String(v);
      input.disabled = disabled;
      input.style.setProperty("--base", `${((c.base(def) - c.min) / (max - c.min || 1)) * 100}%`);
      $(`out-${c.id}`).textContent = c.id === "mach" && disabled ? "LRC" : c.format(v as number);
    }
    return;
  }
  leversBuilt = contentKey;
  box.innerHTML = list.map((c) => controlRow(c, def)).join("");
  box.scrollTop = 0;
  const aircraftId = state.aircraftId;
  for (const input of box.querySelectorAll<HTMLInputElement>("input[data-ctrl]")) {
    const c = CONTROLS.find((x) => x.id === input.dataset.ctrl)!;
    const isCurrentInput = () => input.isConnected && state.aircraftId === aircraftId;
    if (c.kind === "toggle") {
      input.addEventListener("change", () => {
        if (isCurrentInput() && commitLeverValue(c.id, input.checked)) schedule();
      });
      continue;
    }
    const changeRange = () => {
      if (!isCurrentInput() || input.disabled) return;
      const drag = leverDrag?.input === input ? leverDrag : null;
      if (drag?.discarded) {
        input.value = String(state.values[c.id]);
        return;
      }
      const value = input.valueAsNumber;
      $(`out-${c.id}`).textContent = c.format(value);
      if (drag) drag.preview = value;
      else if (leverKeyboard !== input && commitLeverValue(c.id, value)) schedule();
    };
    input.addEventListener("input", changeRange);
    input.addEventListener("change", changeRange);
    input.addEventListener("keydown", (event) => {
      if (leverAdjustmentKeys.has(event.key)) leverKeyboard = input;
    });
    const finishKeyboard = () => {
      if (leverKeyboard !== input) return;
      leverKeyboard = null;
      changeRange();
    };
    input.addEventListener("keyup", (event) => {
      if (leverAdjustmentKeys.has(event.key)) finishKeyboard();
    });
    input.addEventListener("blur", finishKeyboard);
  }
}
$("drawer-toggle").addEventListener("click", () => {
  state.drawerOpen = !state.drawerOpen;
  renderLevers();
  requestCameraFrame();
});
$("drawer-close").addEventListener("click", () => {
  if (!mobileLayout.matches && state.selected) select(state.selected);
  else { state.drawerOpen = false; mobileAllLevers = false; renderLevers(); }
  syncMobileActions();
});

// ——— Правая панель ———
/** Всплывающая подсказка: одна на страницу, позиция — у значка, прижата к краям окна. */
const tipPop = document.createElement("div");
tipPop.className = "tip-pop";
tipPop.hidden = true;
document.body.append(tipPop);
function showTip(el: HTMLElement): void {
  tipPop.textContent = el.dataset.tip ?? "";
  tipPop.hidden = false;
  const r = el.getBoundingClientRect();
  const w = tipPop.offsetWidth;
  const h = tipPop.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  const below = r.bottom + 6 + h < window.innerHeight;
  tipPop.style.left = `${left}px`;
  tipPop.style.top = `${below ? r.bottom + 6 : r.top - h - 6}px`;
}
const hideTip = () => (tipPop.hidden = true);
document.addEventListener("pointerover", (e) => {
  const t = (e.target as HTMLElement).closest?.(".tip") as HTMLElement | null;
  if (t) showTip(t);
});
document.addEventListener("pointerout", (e) => {
  if ((e.target as HTMLElement).closest?.(".tip")) hideTip();
});
document.addEventListener("focusin", (e) => {
  const t = (e.target as HTMLElement).closest?.(".tip") as HTMLElement | null;
  if (t) showTip(t);
});
document.addEventListener("focusout", hideTip);
document.addEventListener("scroll", hideTip, true);

/** Подсказка при наведении (и по фокусу/касанию). */
function tip(text: string): string {
  return `<span class="tip" tabindex="0" role="note" aria-label="${text}" data-tip="${text}">?</span>`;
}

function deltaPct(cur: number, base: number, lowerIsBetter = true, digits = 1): string {
  const p = ((cur - base) / base) * 100;
  if (Math.abs(p) < 0.05) return `<span class="delta zero">как у базы</span>`;
  const good = lowerIsBetter ? p < 0 : p > 0;
  return `<span class="delta ${good ? "good" : "bad"}">${p > 0 ? "+" : "−"}${nf(Math.abs(p), digits)}%</span>`;
}

/** Главные показатели — полоса сверху по центру сцены. */
function renderMetrics(): void {
  const { ev, base, redesign: rd } = result;
  const km = ev.mission.distanceNm * 1.852;
  const evolution = result.evolution;
  const compareFuel = !evolution || (evolution.feasible && result.evolutionControlFeasible);
  const fuelDelta = (current: number, reference: number) => compareFuel ? deltaPct(current, reference) : "";
  const scenario = SCENARIOS.find((s) => s.id === state.scenarioId);
  const cmp = scenario?.compareWith ? baseOf(scenario.compareWith) : null;
  const requestedSeats = evolution?.requestedPassengers ?? ev.seats;
  const seatsNote = ev.seatsCarried < requestedSeats ? `${ev.seatsCarried} из ${requestedSeats} — лимит нагрузки` : `${requestedSeats} ${evolution ? "пасс." : "мест"}`;
  const name = aircraftLabel(state.aircraftId);
  const same = Number.isFinite(ev.fuelPerSeatPer100KmKg) && Number.isFinite(base.fuelPerSeatPer100KmKg) &&
    Math.abs(ev.fuelPerSeatPer100KmKg / base.fuelPerSeatPer100KmKg - 1) < 5e-4;
  const tile = (label: string, value: string, delta: string, note: string) =>
    `<div class="kpi-tile" title="${note}"><div class="kpi-label">${label}</div><div class="kpi-value">${value}</div><div class="kpi-delta">${delta}</div></div>`;
  const effect = $("mobile-lever-effect");
  effect.innerHTML = ev.missionResult.feasible && evolution?.feasible !== false
    ? `Топливо на рейс: ${fmtKg(ev.tripFuelKg)}${compareFuel ? ` · ${fuelDelta(ev.tripFuelKg, base.tripFuelKg)}` : ""}`
    : "Рейс недостижим — см. ограничения";
  const actionable = ev.constraints.filter((c) => !isReferenceConstraint(c));
  const references = ev.constraints.filter(isReferenceConstraint).length;
  const uncertain = ev.constraints.filter(c => isReferenceConstraint(c) && (c.status === "warning" || c.status === "violation")).length;
  const bad = actionable.filter((c) => c.status === "violation").length;
  const warn = actionable.filter((c) => c.status === "warning").length;
  const badge = $("mobile-constraint-badge");
  const alertText = bad ? `✕ ${bad}` : warn ? `! ${warn}` : uncertain ? `? ${uncertain}` : "";
  badge.hidden = !alertText;
  badge.dataset.severity = bad ? "bad" : warn ? "warn" : "uncertain";
  badge.textContent = alertText;
  const descriptions = [bad ? `нарушено: ${bad}` : "", warn ? `предупреждений: ${warn}` : "", uncertain ? `требуют сверки модели: ${uncertain}` : ""].filter(Boolean);
  $("mobile-constraints").setAttribute("aria-label", descriptions.length ? `Ограничения: ${descriptions.join(", ")}` : "Ограничения");
  const metrics = $("metrics");
  const scrollLeft = metrics.querySelector<HTMLElement>(".kpi-strip")?.scrollLeft ?? 0;
  metrics.innerHTML = `
    <div class="kpi-strip" role="group" aria-label="Показатели рейса" tabindex="0">
    <div class="kpi-main" title="Рейс ${nf(Math.round(km))} км, ${seatsNote}">
      <div class="kpi-label">Топливо на место · ${nf(Math.round(km))} км</div>
      <div class="kpi-big">${evolution?.feasible === false ? "—" : nf(ev.fuelPerSeatPer100KmKg, 3)}<small> кг/100 км</small></div>
      <div class="kpi-delta">${compareFuel ? `${same ? "как у базы" : fuelDelta(ev.fuelPerSeatPer100KmKg, base.fuelPerSeatPer100KmKg)} · ` : ""}${seatsNote}</div>
    </div>
    ${tile("Топливо на рейс", evolution?.feasible === false ? "—" : fmtKg(ev.tripFuelKg), fuelDelta(ev.tripFuelKg, base.tripFuelKg), "без резервов")}
    ${tile("Пустой снаряжённый", fmtKg(ev.oewKg), deltaPct(ev.oewKg, base.oewKg), "OEW")}
    ${tile("MTOW", fmtKg(ev.definition.weights.mtowKg), deltaPct(ev.definition.weights.mtowKg, base.definition.weights.mtowKg), rd ? "под ту же миссию" : "максимальная взлётная масса")}
    ${tile(evolution ? "Дальность с нагрузкой" : "Дальность, все места", `${nf(Math.round(ev.rangeWithMissionPayloadNm))} nm`, deltaPct(ev.rangeWithMissionPayloadNm, base.rangeWithMissionPayloadNm, false), `${nf(Math.round(ev.rangeWithMissionPayloadNm * 1.852))} км`)}
    <button class="kpi-tile kpi-limits ${bad ? "bad" : warn || uncertain ? "warn" : "ok"}" id="kpi-limits" title="Открыть список ограничений">
      <div class="kpi-label">Ограничения</div>
      <div class="kpi-value">${alertText || (references ? `i ${references}` : "✓")}</div>
      <div class="kpi-delta">${bad ? "нарушено" : warn ? "на грани" : uncertain ? "нужна сверка модели" : references ? "справочные данные" : "в норме"}${references && (bad || warn) ? ` · ${references} справ.` : ""}</div>
    </button>
    </div>
    ${cmp ? `<div class="kpi-compare">${AIRCRAFT_LABEL[scenario!.compareWith!]}: ${nf(cmp.fuelPerSeatPer100KmKg, 3)} кг/100 км, OEW ${fmtKg(cmp.oewKg)}</div>` : ""}`;
  ($("tour-key") ?? metrics).append(engineFlowKey);
  metrics.querySelector<HTMLElement>(".kpi-strip")!.scrollLeft = scrollLeft;
  // Невыполнимый рейс / ноль пассажиров: нельзя показывать NaN как реальный расход.
  if (!Number.isFinite(ev.fuelPerSeatPer100KmKg)) {
    const value = metrics.querySelector<HTMLElement>(".kpi-main .kpi-big");
    if (value) value.innerHTML = "—<small> кг/100 км</small>";
  }
  if (!Number.isFinite(ev.fuelPerSeatPer100KmKg) || !Number.isFinite(result.base.fuelPerSeatPer100KmKg)) {
    const delta = metrics.querySelector<HTMLElement>(".kpi-main .kpi-delta");
    if (delta) delta.textContent = ev.missionResult.feasible ? "нет сопоставимой базы / пассажиров" : "рейс недостижим — см. ограничения";
  }
  if (cmp && !Number.isFinite(cmp.fuelPerSeatPer100KmKg)) {
    const compare = metrics.querySelector<HTMLElement>(".kpi-compare");
    if (compare) compare.textContent = `${AIRCRAFT_LABEL[scenario!.compareWith!]}: — кг/100 км, OEW ${fmtKg(cmp.oewKg)}`;
  }
  $("kpi-limits").onclick = () => {
    if (mobileLayout.matches) openMobileConstraints();
    else setRightTab("constraints");
  };
  const d = result.ev.definition;
  $("mode-hint").innerHTML =
    state.mode === "fixed"
      ? "Геометрия, MTOW и MZFW выбранного самолёта. Меняются массы, расход и дальность."
      : `Самолёт масштабируется под ту же нагрузку и ${nf(Math.round(rd!.designRangeNm))} nm: площадь крыла ${nf(d.wing.areaM2, 1)} м², размах ${nf(d.wing.spanM, 2)} м, тяга ×${nf(d.engine.thrustScale, 3)}.${rd!.converged ? "" : " <b>Итерации не сошлись.</b>"}`;
}

// Both powerplant variants share the public passport for their ICAO type.
const livePassports = new Map<string, Passport>();
const passportRequests = new Map<string, number>();
function renderPassport(): void {
  const { aircraftId, layoutId } = accepted;
  const icao = presetFor(aircraftId)?.icao;
  if (!icao) return;
  const details = $<HTMLDetailsElement>("aircraft-passport");
  const source = $<HTMLAnchorElement>("passport-source");
  source.href = `${FC_ORIGIN}/ru/type/${encodeURIComponent(icao)}`;
  details.querySelector<HTMLElement>(".passport-name")!.textContent = icao;
  const live = livePassports.get(icao);
  const facts = live ?? savedPassports[icao];
  $("passport-status").textContent = live ? "" : facts ? ` · копия от ${passportSnapshotDate}` : " · данные недоступны";
  const rows = facts ? passportRows(facts) : [];
  if (layoutFor(aircraftId, layoutId)) {
    rows.unshift({ label: "Выбранный салон (3D и расчёт)", value: `${result.ev.definition.systems.seats} мест` });
  }
  $("passport-body").replaceChildren(...rows.flatMap(({ label, value }) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = value;
    return [dt, dd];
  }));

  if (!details.open || location.protocol === "file:" || live || Date.now() < (passportRequests.get(icao) ?? 0)) return;
  passportRequests.set(icao, Date.now() + 60_000);
  void fetchPassport(icao).then(passport => {
    livePassports.set(icao, passport);
    if (presetFor(accepted.aircraftId)?.icao === icao) renderPassport();
  }).catch(() => { /* Keep the dated FlightCost copy visible if the service is unavailable. */ });
}
$("aircraft-passport").addEventListener("toggle", renderPassport);

/** Правая панель — вкладки вместо длинной прокрутки. */
function setRightTab(tab: string): void {
  state.rightTab = tab;
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-rtab]")) b.setAttribute("aria-selected", String(b.dataset.rtab === tab));
  for (const p of document.querySelectorAll<HTMLElement>("[data-rpanel]")) p.hidden = p.dataset.rpanel !== tab;
  try {
    localStorage.setItem("oac-rtab", tab);
  } catch {
    /* без сохранения */
  }
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-rtab]")) b.addEventListener("click", () => setRightTab(b.dataset.rtab!));
{
  let saved: string | null = null;
  try {
    saved = localStorage.getItem("oac-rtab");
  } catch {
    /* без сохранения */
  }
  setRightTab(saved && document.querySelector(`[data-rtab="${saved}"]`) ? saved : "pr");
}

const DRAG_COLORS: Record<string, string> = {
  wing: "#8fa3b4",
  fuselage: "#6f8597",
  htail: "#a9b8c5",
  vtail: "#c2ced8",
  nacelles: "var(--propulsion)",
  misc: "#56697a",
  induced: "var(--accent)",
  wave: "var(--hot)",
};
/** Раскладка сопротивления: трение и форма по агрегатам, индуктивное и волновое — в каунтах (×10⁴). */
function renderDrag(): void {
  const d = result.ev.cruiseDrag;
  const b = result.base.cruiseDrag;
  const seg = d.parts
    .map((p) => `<span style="flex:${Math.max(0.001, p.counts)};background:${DRAG_COLORS[p.id]}" title="${p.label}: ${nf(p.counts, 1)}"></span>`)
    .join("");
  const rows = d.parts
    .map((p) => {
      const bp = b.parts.find((x) => x.id === p.id)?.counts ?? 0;
      const dd = p.counts - bp;
      return `<li><i style="background:${DRAG_COLORS[p.id]}"></i><span>${p.label}</span><span class="kg">${nf(p.counts, 1)}${
        Math.abs(dd) >= 0.05 ? ` <em class="${dd < 0 ? "good" : "bad"}">${dd > 0 ? "+" : "−"}${nf(Math.abs(dd), 1)}</em>` : ""
      }</span></li>`;
    })
    .join("");
  const cdTip =
    "Коэффициент лобового сопротивления всего самолёта в крейсере. В авиации его удобно считать в «каунтах»: 1 каунт = 0,0001 CD, у A320 это ≈0,35% всего сопротивления. Числа ниже — вклады агрегатов в каунтах.";
  const ldTip =
    "Аэродинамическое качество: во сколько раз подъёмная сила больше сопротивления в середине крейсера. Если рычаг облегчил самолёт, падают и нужная подъёмная сила, и индуктивное сопротивление — качество может не измениться, хотя топлива уходит меньше.";
  $("drag").innerHTML = `
    <div class="drag-head"><span>C<sub>D</sub> <b>${nf(d.total / 1e4, 4)}</b> ${deltaPct(d.total, b.total)}${tip(cdTip)}</span><span>Качество L/D <b>${nf(d.ld, 1)}</b> ${deltaPct(d.ld, b.ld, false)}${tip(ldTip)}</span></div>
    <div class="drag-bar">${seg}</div>
    <ul class="drag-list">${rows}</ul>
    <p class="drag-note">Вклады — в каунтах (0,0001 C<sub>D</sub>). Срез расчётной миссии: M ${nf(d.mach, 3)}, FL${nf(d.fl)}, C<sub>L</sub> ${nf(d.cl, 2)}; число Маха расходимости сопротивления — ${nf(d.mdd, 3)}.</p>
    ${missionProfileNote(result.ev)}`;
}

function missionProfileNote(ev: Evaluation): string {
  const a = ev.missionAssumptions;
  const m = ev.missionResult;
  const p = m.trip;
  const lrc = a.cruiseSpeedMode === "lrc";
  const machSpan = Math.abs(p.maxMach - p.minMach);
  const machDigits = machSpan < 0.001 ? 4 : 3;
  const speed = machSpan < 1e-6 ? `M ${nf(p.minMach, 3)}` : `M ${nf(p.minMach, machDigits)}–${nf(p.maxMach, machDigits)}`;
  const levels = p.initialFL === p.finalFL ? `FL${nf(p.initialFL)}` : `FL${nf(p.initialFL)} → FL${nf(p.finalFL)}`;
  return `<p class="drag-note"><b>Рейс ${nf(Math.round(ev.mission.distanceNm * 1.852))} км:</b> ${lrc ? "LRC" : "постоянный Мах"}, ${speed}; ${levels}.
    ${lrc ? "Используется таблица скоростей базового 737-8; оптимум изменённого самолёта заново не ищется." : ""}</p>
    ${p.lrcFallback || m.reserves.lrcFallback ? `<p class="drag-note"><b>Вне таблицы LRC:</b> на части рейса или резервной миссии применён постоянный M ${nf(a.cruiseMach, 2)}. Экстраполяция таблицы не выполняется.</p>` : ""}
    ${p.flightLevelLimited || m.reserves.flightLevelLimited ? '<p class="drag-note"><b>Ограничение высоты:</b> часть рейса или резервной миссии не проходит проверку модели по C<sub>L</sub> и тяге с запасом 300 фут/мин. Это диагностическое ограничение расчёта.</p>' : ""}
    ${!m.feasible ? `<p class="drag-note"><b>Недостаточный запас топлива:</b> дефицит резервов ${fmtKg(m.reserveShortfallKg)}.</p>` : ""}`;
}

function renderPayloadRange(): void {
  const { ev, base } = result;
  const W = 300;
  const H = 180;
  const P = { l: 34, r: 10, t: 10, b: 28 };
  const maxX = Math.max(...ev.payloadRange.map((p) => p.rangeNm), ...base.payloadRange.map((p) => p.rangeNm)) * 1.05;
  const maxY = (Math.max(...ev.payloadRange.map((p) => p.payloadKg), ...base.payloadRange.map((p) => p.payloadKg)) / 1000) * 1.15;
  const sx = (nm: number) => P.l + (nm / maxX) * (W - P.l - P.r);
  const sy = (t: number) => H - P.b - (t / maxY) * (H - P.t - P.b);
  const pts = (pr: Evaluation["payloadRange"]) => pr.map((p) => `${sx(p.rangeNm).toFixed(1)},${sy(p.payloadKg / 1000).toFixed(1)}`).join(" ");
  const xt: string[] = [];
  for (let x = 0; x <= maxX; x += 1000)
    xt.push(`<line x1="${sx(x)}" x2="${sx(x)}" y1="${P.t}" y2="${H - P.b}" class="grid"/><text x="${sx(x)}" y="${H - P.b + 14}" text-anchor="middle">${nf(x)}</text>`);
  const yt: string[] = [];
  for (let y = 0; y <= maxY; y += 5)
    yt.push(`<line x1="${P.l}" x2="${W - P.r}" y1="${sy(y)}" y2="${sy(y)}" class="grid"/><text x="${P.l - 6}" y="${sy(y) + 4}" text-anchor="end">${y}</text>`);
  const missionPoint = ev.mission.distanceNm <= maxX
    ? `<circle cx="${sx(ev.mission.distanceNm)}" cy="${sy(ev.payloadKg / 1000)}" r="3.5" class="pr-mission"/>` : "";
  $("pr").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Диаграмма нагрузка — дальность: база и текущий вариант">
      ${xt.join("")}${yt.join("")}
      <polyline points="${pts(base.payloadRange)}" class="pr-base"/>
      <polyline points="${pts(ev.payloadRange)}" class="pr-cur"/>
      ${missionPoint}
      <text x="${W - P.r}" y="${H - 4}" text-anchor="end">nm</text>
      <text x="4" y="${P.t + 4}">т</text>
    </svg>
    <div class="pr-legend"><span><i class="k-cur"></i>сейчас</span><span><i class="k-base"></i>${aircraftLabel(state.aircraftId)}</span><span><i class="k-mission"></i>рейс ${nf(Math.round(ev.mission.distanceNm * 1.852))} км</span></div>
    ${ev.definition.shapeSet === "tu214" ? `<p class="drag-note"><b>${fmtKg(ev.maxPayloadKg)} нагрузки · ${nf(Math.round(ev.payloadRange[1].rangeNm * 1.852))} км.</b>
      Ту-214 — инженерная оценка. Дальность и взлётные характеристики требуют сверки по РЛЭ.
      ${ev.definition.id === "tu214-ps90a" ? "MZFW 87 635 кг принят для рабочей точки. Предел карты Росавиации 2020 года — 86 000 кг." : ""}
      </p>` : ""}
    ${missionProfileNote(ev)}`;
}

/** Механизация: CLmax по конфигурациям и что из них следует на взлёте и посадке. */
function renderTakeoffLanding(): void {
  const { ev, base } = result;
  const h = ev.highLift;
  const hb = base.highLift;
  const tofl = (e: Evaluation) => parseFloat(e.constraints.find((c) => c.id === "takeoff-field")!.value.replace(/\s/g, ""));
  const oeiGradient = (normal: number, emergency?: number) => emergency === undefined
    ? `${nf(normal * 100, 1)}%`
    : `${nf(normal * 100, 1)}% штат. / ${nf(emergency * 100, 1)}% ЧР`;
  const row = (label: string, v: string, note: string, t?: string) => `<tr>
    <th scope="row"><span class="tol-label"><span>${label}</span>${t ? tip(t) : ""}</span></th>
    <td><strong>${v}</strong><small>${note}</small></td>
  </tr>`;
  const kt = (cur: number, b: number) => (Math.abs(cur - b) < 0.5 ? `<span class="delta zero">как у базы</span>` : `<span class="delta ${cur < b ? "good" : "bad"}">${cur > b ? "+" : "−"}${nf(Math.abs(cur - b), 0)} уз</span>`);
  $("tol").innerHTML = `
    <table class="tol">
      ${row("C<sub>L max</sub> чистое крыло", nf(h.clMaxClean, 2), deltaPct(h.clMaxClean, hb.clMaxClean, false), "Максимальный коэффициент подъёмной силы без механизации. Чем он выше, тем медленнее может лететь самолёт без сваливания.")}
      ${row("C<sub>L max</sub> взлёт", nf(h.clMaxTakeoff, 2), deltaPct(h.clMaxTakeoff, hb.clMaxTakeoff, false), "Взлётная конфигурация (CONF 1+F): предкрылки 18°, закрылки 10°.")}
      ${row("C<sub>L max</sub> посадка", nf(h.clMaxLanding, 2), deltaPct(h.clMaxLanding, hb.clMaxLanding, false), "Посадочная конфигурация (CONF FULL): предкрылки 27°, закрылки 40°. Привязано к A320 по скорости захода 134 уз.")}
      ${row("V₂MIN в рейсе", `${nf(ev.oei.v2Ms / 0.514444, 0)} уз`, kt(ev.oei.v2Ms / 0.514444, base.oei.v2Ms / 0.514444), "Расчётная нижняя оценка V₂ = 1,13·VSR при фактической массе рейса; это не выбранная или одобренная AFM V₂.")}
      ${row("V₂ при MTOW", `${nf(h.v2Kt, 0)} уз`, kt(h.v2Kt, hb.v2Kt), "Расчётная нижняя оценка V₂ = 1,13·VSR при MTOW; это не выбранная или одобренная AFM V₂.")}
      ${row("Заход при MLW", `${nf(h.vAppKt, 0)} уз`, kt(h.vAppKt, hb.vAppKt), "1,23 скорости сваливания в посадочной конфигурации. По ней ИКАО делит самолёты на категории: C — до 140 уз.")}
      ${row("ВПП при MTOW", `${nf(tofl(ev))} м`, deltaPct(tofl(ev), tofl(base)))}
      ${row("Набор OEI в рейсе", oeiGradient(ev.oei.gradient, ev.oeiEmergency?.gradient),
        `масса ${fmtKg(ev.oei.massKg)} · ${deltaPct(ev.oei.gradient, base.oei.gradient, false)}`,
        "Второй сегмент с одним двигателем, рассчитан при фактической взлётной массе и V₂MIN. Это оценка модели, не утверждённые AFM/РЛЭ данные.")}
      ${row("Набор OEI при MTOW", oeiGradient(ev.oeiAtMtow.gradient, ev.oeiEmergencyAtMtow?.gradient),
        `масса ${fmtKg(ev.oeiAtMtow.massKg)}`,
        "Отдельная точка при MTOW. V₂MIN = 1,13·VSR; для ПС-90А показан также расчёт на кратковременной ЧР, не более 3 минут. Не является выводом о сертификации.")}
    </table>`;
}

/** Тяга на верху набора: располагаемая (две двигателя, максимальный режим) и потребная по эшелонам. */
function renderThrust(): void {
  const { ev, base } = result;
  const W = 300;
  const H = 190;
  const P = { l: 40, r: 12, t: 10, b: 28 };
  const all = [...ev.thrust.points, ...base.thrust.points].flatMap((p) => [p.availableN, p.requiredN]);
  const minX = Math.floor(Math.min(...all) / 10000) * 10;
  const maxX = Math.ceil(Math.max(...all) / 10000) * 10;
  const fl0 = ev.thrust.points[0].fl;
  const fl1 = ev.thrust.points[ev.thrust.points.length - 1].fl;
  const sx = (kn: number) => P.l + ((kn - minX) / (maxX - minX)) * (W - P.l - P.r);
  const sy = (fl: number) => H - P.b - ((fl - fl0) / (fl1 - fl0)) * (H - P.t - P.b);
  const line = (c: Evaluation["thrust"], key: "availableN" | "requiredN") => c.points.map((p) => `${sx(p[key] / 1000).toFixed(1)},${sy(p.fl).toFixed(1)}`).join(" ");
  const grid: string[] = [];
  for (let x = minX; x <= maxX; x += 10)
    grid.push(`<line x1="${sx(x)}" x2="${sx(x)}" y1="${P.t}" y2="${H - P.b}" class="grid"/><text x="${sx(x)}" y="${H - P.b + 14}" text-anchor="middle">${x}</text>`);
  for (let fl = fl0; fl <= fl1; fl += 40)
    grid.push(`<line x1="${P.l}" x2="${W - P.r}" y1="${sy(fl)}" y2="${sy(fl)}" class="grid"/><text x="${P.l - 6}" y="${sy(fl) + 4}" text-anchor="end">FL${fl}</text>`);
  const ceil = ev.thrust.ceilingFl;
  const cy = sy(Math.min(ceil, fl1));
  $("thrust").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Располагаемая и потребная тяга по эшелонам на верху набора">
      ${grid.join("")}
      <polyline points="${line(base.thrust, "availableN")}" class="th-base"/>
      <polyline points="${line(base.thrust, "requiredN")}" class="th-base"/>
      <polyline points="${line(ev.thrust, "requiredN")}" class="th-req"/>
      <polyline points="${line(ev.thrust, "availableN")}" class="th-avail"/>
      <line x1="${P.l}" x2="${W - P.r}" y1="${cy}" y2="${cy}" class="th-ceil"/>
      <text x="${W - P.r - 2}" y="${cy - 4}" text-anchor="end" class="th-ceil-t">потолок FL${Math.min(ceil, 398)}</text>
      <text x="${W - P.r}" y="${H - 4}" text-anchor="end">кН</text>
    </svg>
    <div class="pr-legend"><span><i class="k-avail"></i>располагаемая</span><span><i class="k-req"></i>потребная + 300 фут/мин</span><span><i class="k-base"></i>${aircraftLabel(state.aircraftId)}</span></div>
    <p class="drag-note">Масса ${nf(Math.round(ev.thrust.massKg / 100) / 10, 1)} т (MTOW − 2% на набор), M ${nf(ev.thrust.mach, 2)}. Тяга на FL350 — ${nf(
      Math.round((ev.thrust.points.find((p) => p.fl === 350)!.availableN / ev.definition.engine.count / 4.448 / 100)) * 100,
    )} lbf на двигатель, ${nf(Math.round((ev.thrust.points.find((p) => p.fl === 350)!.availableN / (ev.definition.engine.takeoffThrustKn * 1000 * ev.definition.engine.thrustScale * ev.definition.engine.count)) * 100))}% взлётной.</p>`;
}

const STATUS_ICON = { ok: "✓", info: "i", warning: "!", violation: "✕" } as const;
function renderConstraints(): void {
  const cs: ConstraintResult[] = result.ev.constraints;
  const links: Record<string, string[]> = {
    "span-code": ["span"], "nacelle-clearance": ["bpr", "raise"], "tail-strike": ["rows"],
    "thrust-ceiling": ["thrust"], "oei-climb": ["thrust"], "oei-mtow": ["thrust"],
    "takeoff-field": ["thrust", "doubleFlaps", "flapChord", "slats"],
    "approach-speed": ["doubleFlaps", "flapChord", "slats"], "mzfw": ["rows"], "bpr-range": ["bpr"],
  };
  const available = controlsFor(AIRCRAFT[state.aircraftId]);
  const renderRows = (items: ConstraintResult[], mobile: boolean) => items.map(c => {
    if (!mobile) return `<li class="c-${c.status}">
      <span class="c-icon" aria-hidden="true">${STATUS_ICON[c.status]}</span>
      <div><div class="c-head"><span>${c.label}</span><span class="c-value">${c.value}</span></div>
        <div class="c-msg">${c.message}</div>
        <details class="constraint-evidence"><summary>Условия и источник</summary>
          <div class="c-limit">${c.limit}</div>${c.source ? `<div class="c-source">${c.source}</div>` : ""}</details></div></li>`;
    const related = (links[c.id] ?? []).map(id => available.find(control => control.id === id)).filter((v): v is Control => !!v);
    return `<li class="c-${c.status}">
      <span class="c-icon" aria-hidden="true">${STATUS_ICON[c.status]}</span>
      <div><div class="c-head"><span>${c.label}</span><span class="c-value">${c.value}</span></div>
        <div class="c-msg">${c.message}</div><div class="c-limit">Предел: ${c.limit}</div>
        <details class="constraint-evidence"><summary>Условия и источник</summary><div class="c-limit">${c.limit}</div>${c.source ? `<div class="c-source">Источник: ${c.source}</div>` : c.id === "span-code" ? `<div class="c-source">Основание: ICAO Annex 14, классификация аэродромов по размаху.</div>` : ""}${isReferenceConstraint(c) ? `<div class="c-source">Справочный предел: применимость указана в пояснении.</div>` : ""}</details>
        ${related.map(control => `<button type="button" class="constraint-lever" data-constraint-control="${control.id}">Изменить рычаг${related.length > 1 ? `: ${control.label}` : ""}</button>`).join("")}</div></li>`;
  }).join("");
  const ordered = [...cs].sort((a, b) => ({violation: 0, warning: 1, info: 2, ok: 3}[a.status] - {violation: 0, warning: 1, info: 2, ok: 3}[b.status]));
  const active = cs.filter(c => !isReferenceConstraint(c));
  const references = cs.filter(isReferenceConstraint);
  $("constraints").innerHTML = `${renderRows(active, false)}${references.length ? `<li class="constraint-reference-group"><h3>Применимость расчёта и справочные данные</h3></li>${renderRows(references, false)}` : ""}`;
  $("mobile-constraints-list").innerHTML = renderRows(ordered, true);
}

const mobileLayout = window.matchMedia("(max-width: 980px), (max-width: 1100px) and (pointer: coarse)");
// Move the original controls into mobile sheets and restore them in place on desktop.
const mobileMoves: Array<{ node: HTMLElement; marker: Comment; destination: HTMLElement }> = [
  ["scenario-bar", "mobile-settings-scenarios"],
  ["#left-panel .recalc-card", "mobile-settings-recalc"],
  ["#left-panel .summary", "mobile-settings-assemblies"],
  [".view-tools", "mobile-settings-view"],
  ["theme-toggle", "mobile-settings-theme"],
  [".right-content", "mobile-results-content"],
].map(([selector, destination]) => {
  const node = (selector.startsWith(".") || selector.includes(" ") ? document.querySelector<HTMLElement>(selector) : $(selector))!;
  const marker = document.createComment("mobile placement");
  node.before(marker);
  return { node, marker, destination: $(destination) };
});
function placeMobileContent(): void {
  for (const { node, marker, destination } of mobileMoves) {
    if (mobileLayout.matches) destination.append(node);
    else marker.after(node);
  }
}
placeMobileContent();
let mobilePose: { distance: number; zoomFactor: number; interactionStart: number; offsetX: number; offsetY: number; width: number; height: number } | null = null;
function syncMobileFrame(): void {
  const open = mobileLayout.matches && (state.drawerOpen || !$("mobile-constraints-panel").hidden || !$("mobile-results-panel").hidden || !$("mobile-settings-panel").hidden);
  if (open && !mobilePose) {
    const rect = viewport.getBoundingClientRect();
    mobilePose = { distance: camera.position.distanceTo(controls.target), zoomFactor: 1, interactionStart: 0, offsetX: camera.view?.offsetX ?? 0, offsetY: camera.view?.offsetY ?? 0, width: rect.width, height: rect.height };
  }
  if (!open && mobilePose) {
    const direction = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(direction, mobilePose.distance * mobilePose.zoomFactor);
    const saved = mobilePose;
    mobilePose = null;
    aim = null;
    cameraFramePending = false;
    const rect = viewport.getBoundingClientRect();
    camera.setViewOffset(rect.width, rect.height, saved.offsetX * rect.width / saved.width, saved.offsetY * rect.height / saved.height, rect.width, rect.height);
  } else if (open) requestCameraFrame();
}
controls.addEventListener("start", () => { if (mobilePose) mobilePose.interactionStart = camera.position.distanceTo(controls.target); });
controls.addEventListener("end", () => {
  if (mobilePose && mobilePose.interactionStart > 0) {
    mobilePose.zoomFactor *= camera.position.distanceTo(controls.target) / mobilePose.interactionStart;
    mobilePose.interactionStart = 0;
  }
});
function syncMobileActions(): void {
  $("mobile-levers").setAttribute("aria-expanded", String(state.drawerOpen && mobileLayout.matches));
  $("mobile-constraints").setAttribute("aria-expanded", String(!$("mobile-constraints-panel").hidden));
  $("mobile-results").setAttribute("aria-expanded", String(!$("mobile-results-panel").hidden));
  $("mobile-options").setAttribute("aria-expanded", String(!$("mobile-settings-panel").hidden));
  requestAnimationFrame(syncMobileFrame);
}
function closeMobileConstraints(): void {
  $("mobile-constraints-panel").hidden = true;
  syncMobileActions();
}
$("mobile-levers").addEventListener("click", () => {
  const opening = !state.drawerOpen || !$("mobile-constraints-panel").hidden || !$("mobile-results-panel").hidden || !$("mobile-settings-panel").hidden;
  $("mobile-results-panel").hidden = true;
  $("mobile-settings-panel").hidden = true;
  closeMobileConstraints();
  mobileAllLevers = opening && state.selected !== "engines" && !closeDetailView();
  state.drawerOpen = opening;
  renderLevers();
  syncMobileActions();
});
function openMobileConstraints(): void {
  state.drawerOpen = false;
  $("mobile-results-panel").hidden = true;
  $("mobile-settings-panel").hidden = true;
  renderLevers();
  $("mobile-constraints-panel").hidden = false;
  syncMobileActions();
}
$("mobile-constraints").addEventListener("click", () => {
  if ($("mobile-constraints-panel").hidden) openMobileConstraints();
  else closeMobileConstraints();
});
$("mobile-constraints-close").addEventListener("click", closeMobileConstraints);
function toggleMobileSheet(id: "mobile-results-panel" | "mobile-settings-panel"): void {
  const opening = $(id).hidden;
  state.drawerOpen = false;
  $("mobile-constraints-panel").hidden = true;
  $("mobile-results-panel").hidden = true;
  $("mobile-settings-panel").hidden = true;
  $(id).hidden = !opening;
  if (id === "mobile-results-panel" && state.rightTab === "constraints") setRightTab("pr");
  renderLevers();
  syncMobileActions();
}
$("mobile-results").addEventListener("click", () => toggleMobileSheet("mobile-results-panel"));
$("mobile-options").addEventListener("click", () => toggleMobileSheet("mobile-settings-panel"));
$("mobile-results-close").addEventListener("click", () => toggleMobileSheet("mobile-results-panel"));
$("mobile-settings-close").addEventListener("click", () => toggleMobileSheet("mobile-settings-panel"));
mobileLayout.addEventListener("change", () => { closeMobileConstraints(); $("mobile-results-panel").hidden = true; $("mobile-settings-panel").hidden = true; mobileAllLevers = false; placeMobileContent(); renderLevers(); syncMobileActions(); });
window.addEventListener("resize", () => { if (mobilePose) requestCameraFrame(); });
$("mobile-constraints-list").addEventListener("click", event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-constraint-control]");
  const control = controlsFor(AIRCRAFT[state.aircraftId]).find(c => c.id === button?.dataset.constraintControl);
  if (!control) return;
  closeMobileConstraints();
  $("mobile-results-panel").hidden = true;
  $("mobile-settings-panel").hidden = true;
  mobileAllLevers = mobileLayout.matches;
  state.drawerOpen = true;
  state.drawerTab = control.group;
  renderLevers();
  syncMobileActions();
  const input = document.querySelector<HTMLInputElement>(`#levers [data-ctrl="${control.id}"]`);
  input?.scrollIntoView({ block: "nearest", inline: "nearest" });
  input?.focus({ preventScroll: true });
});

function familyOf(id: string): Family {
  return FAMILY[id] ?? "systems";
}

function leaves(): MassNode[] {
  return NODES.filter((n) => n.estimate).map((n) => result.ev.masses.byId.get(n.id)!).filter((n) => n.kg > 0.5);
}

function renderTree(): void {
  const tree = $("tree");
  const panel = $("left-panel");
  const scrollTop = panel.scrollTop;
  const expanded = new Map([...tree.querySelectorAll<HTMLDetailsElement>("details[data-family]")]
    .map((group) => [group.dataset.family!, group.open]));
  const active = document.activeElement as HTMLElement | null;
  const focusedFamily = active && tree.contains(active) && active.matches("summary")
    ? active.parentElement?.dataset.family : null;
  const focusedPart = active && tree.contains(active) ? active.dataset.id : null;
  const masses = result.ev.masses;
  const baseMasses = result.base.masses;
  const byFamily = new Map<Family, number>();
  for (const n of leaves()) byFamily.set(familyOf(n.id), (byFamily.get(familyOf(n.id)) ?? 0) + n.kg);
  $("legend").innerHTML =
    FAMILY_ORDER.map(
      (f) => `<li><span class="swatch" style="background:var(--${f})"></span><span class="legend-label">${FAMILY_LABEL[f]}</span><span class="kg">${Math.round(((byFamily.get(f) ?? 0) / masses.oewKg) * 100)}%</span></li>`,
    ).join("") +
    ([...tint.values()].some((v) => v === "composite")
      ? `<li><span class="swatch" style="background:var(--composite)"></span><span class="legend-label">Композит</span></li>`
      : "") +
    ([...tint.values()].some((v) => v === "warn" || v === "bad")
      ? `<li><span class="swatch" style="background:var(--warn)"></span><span class="legend-label">Ограничение</span></li>`
      : "");

  const max = Math.max(...leaves().map((n) => n.kg));
  tree.innerHTML = FAMILY_ORDER.map((f) => {
    const items = leaves()
      .filter((n) => familyOf(n.id) === f)
      .sort((a, b) => b.kg - a.kg)
      .map((n) => {
        const d = fmtDeltaKg(n.kg - (baseMasses.byId.get(n.id)?.kg ?? 0));
        return `<li><button data-id="${n.id}" aria-pressed="false"><span class="swatch" style="background:var(--${f})"></span><span class="part-label">${n.label}</span><span class="kg">${fmtKg(n.kg)}${
          d ? ` <em class="${d.startsWith("−") ? "good" : "bad"}">${d}</em>` : ""
        }</span><span class="bar-fill" style="width:${(n.kg / max) * 100}%;background:var(--${f})"></span></button></li>`;
      })
      .join("");
    return `<li><details class="family-card" data-family="${f}" style="--family:var(--${f})"${(expanded.get(f) ?? true) ? " open" : ""}>
      <summary class="group-row"><span>${FAMILY_LABEL[f]}</span><span class="group-mass">${fmtKg(byFamily.get(f) ?? 0)}</span></summary>
      <ol class="tree">${items}</ol>
    </details></li>`;
  }).join("");
  for (const b of tree.querySelectorAll<HTMLButtonElement>("button")) b.addEventListener("click", () => {
    select(b.dataset.id!);
  });
  applySelection();
  if (focusedFamily) tree.querySelector<HTMLElement>(`details[data-family="${focusedFamily}"] > summary`)?.focus({ preventScroll: true });
  else if (focusedPart) tree.querySelector<HTMLElement>(`button[data-id="${focusedPart}"]`)?.focus({ preventScroll: true });
  panel.scrollTop = scrollTop;
}

function renderDetail(): void {
  const box = $("detail");
  if (!state.selected || !result || state.drawerTab !== ABOUT_TAB) {
    box.hidden = true;
    return;
  }
  const masses = result.ev.masses;
  const n = masses.byId.get(state.selected);
  if (!n) {
    box.hidden = true;
    return;
  }
  const factor = masses.factors.get(n.id);
  queueMicrotask(() => {
    for (const b of box.querySelectorAll<HTMLButtonElement>("[data-goto]"))
      b.onclick = () => {
        state.drawerTab = b.dataset.goto!;
        renderLevers();
      };
  });
  const baseKg = result.base.masses.byId.get(n.id)?.kg ?? n.kg;
  const spec = NODES.find((s) => s.id === n.id)!;
  const causes = constraintsForPart(result.ev.constraints, n.id);
  box.hidden = false;
  box.innerHTML = `
    <div class="detail-main">
    <dl>
      <dt>Масса</dt><dd>${fmtKg(n.kg)}</dd>
      ${Math.abs(n.kg - baseKg) > 0.5 ? `<dt>У ${aircraftLabel(accepted.aircraftId)}</dt><dd>${fmtKg(baseKg)}</dd>` : ""}
      <dt>Доля пустого снаряжённого</dt><dd>${nf((n.kg / masses.oewKg) * 100, 1)}%</dd>
      ${factor !== undefined ? `<dt>Оценка по формуле</dt><dd>${fmtKg(n.rawKg)}</dd><dt>Поправка по аналогу</dt><dd>×${nf(factor, 2)}</dd>` : ""}
    </dl>
    <p class="source">${spec.source}</p>
    ${n.id === "furnishings" ? "<p class=\"source\">Классы и число кресел соответствуют выбранной компоновке. Положение кухонь, туалетов и багажных полок приближённое.</p>" : ""}
    ${
      linkedGroups(n.id).length
        ? `<div class="linked-levers"><span>Рычаги:</span>${linkedGroups(n.id)
            .map((g) => `<button class="chip small" data-goto="${g}">${g}</button>`)
            .join("")}</div>`
        : `<p class="source">Рычагов у этого агрегата нет — его масса меняется вслед за другими.</p>`
    }
    <a class="method-link" href="#${METHOD_ANCHOR[n.id] ?? "m-mass"}">Как рассчитано →</a>
    </div>
    ${causes.length ? `<section class="aggregate-constraints"><h3>Проверки агрегата</h3><ul class="constraints">${causes.map(c => `<li class="c-${c.status}">
      <span class="c-icon" aria-hidden="true">${STATUS_ICON[c.status]}</span><div>
        <div class="c-head"><span>${c.label}</span><span class="c-value">${c.value}</span></div>
        ${c.limit ? `<div class="c-limit">Порог: ${c.limit}</div>` : ""}<div class="c-msg">${c.message}</div>
        ${c.source ? `<div class="c-source">Источник: ${c.source}</div>` : ""}</div></li>`).join("")}</ul></section>` : ""}
    ${n.id === "engines" ? engineExplainer() : ""}`;
}

const METHOD_ANCHOR: Record<string, string> = { engines: "m-engine", nacelles: "m-engine", "wing.highLift": "m-mass", fuel: "m-mission" };

/** Суть двухконтурного двигателя: деление потока, валы, КПД — по текущему варианту. */
function engineExplainer(): string {
  const e = result.ev.definition.engine;
  const be = result.base.definition.engine;
  const B = e.bypassRatio;
  const cy = engineCycle(e);
  const ep = cy.etaPropulsive;
  const et = cy.etaThermal;
  const dT = (tsfcFactor(be, e) - 1) * 100;
  const rc = coreRadiusFor(1, B);
  const arch = e.architecture;
  const lpt = lptStagesFor(B, e.cycle.gearbox, arch.lptStages);
  const style = nacelleStyleFor(e);
  const exhaust = engineExhaustMode(style, arch.exhaust);
  const fleet = isFleetStyle(style) ? fleetPackages[style] : undefined;
  const combustor = arch.combustor ? COMBUSTORS[arch.combustor] : fleet && { label: fleet.combustorLabel, injectors: fleet.injectorCount };
  const bladeRows = (["hp", "ip", "lp"] as const).map(spool => {
    const stages = arch.turbineBlading?.[spool];
    if (!stages) return "";
    const name = { hp: "ТВД", ip: "ТСД", lp: "ТНД" }[spool];
    const rotors = stages.map(s => s.rotor ?? "—").join(" / ");
    const vanes = stages.every(s => s.vanes === undefined) ? "условно" : stages.map(s => s.vanes ?? "—").join(" / ");
    return `<dt>${name}</dt><dd>${rotors}<br><small>сопловые · ${vanes}</small></dd>`;
  }).join("");
  const v0 = 0.78 * 296.5;
  const bypassShare = B / (1 + B);
  return `
  <div class="engine-explainer">
    <h4>${e.name} · продольный разрез</h4>
    ${engineDiagram({
      ...arch,
      exhaust,
      installation: isFleetStyle(style) ? style : undefined,
      coreRadius: rc,
      lptStages: lpt,
      separateFlow: exhaust === "separateNozzles",
    })}
    <div class="flow-split" aria-label="Деление потока">
      <span class="cold" style="flex:${bypassShare}">наружный контур ${nf(bypassShare * 100, 0)}%</span>
      <span class="hot" style="flex:${1 - bypassShare}">${nf((1 - bypassShare) * 100, 0)}%</span>
    </div>
    <p>Из каждых ${nf(1 + B, 1)} кг воздуха за вентилятором ${nf(B, 1)} кг идут в наружный контур и только 1 кг — в ядро, где горит топливо.
    ${exhaust === "annularMixer"
      ? `У ${e.name} потоки соединяются перед общим соплом. Расчёт цикла оценивает скорости контуров по отдельности. Вентилятор сжимает воздух в ${nf(cy.fanPressureRatio, 2)} раза.`
      : `Работы ядра хватает, чтобы разогнать большой поток немного, а не маленький сильно: в крейсере (${nf(v0)} м/с) струя наружного контура ${nf(cy.bypassJetMs)} м/с,
    ядра — ${nf(cy.coreJetMs)} м/с; вентилятор сжимает воздух в ${nf(cy.fanPressureRatio, 2)} раза.`}</p>
    <ul class="spools">
      <li><i class="lp"></i>Вал НД · вентилятор${arch.boosterStages ? `, компрессор НД (${arch.boosterStages} ст.)` : ""} ← турбина НД (${lpt} ст.)</li>
      ${arch.spools === 3 ? `<li><i class="ip"></i>Вал СД · компрессор СД (${arch.ipcStages} ст.) ← турбина СД (${arch.iptStages} ст.)</li>` : ""}
      <li><i class="hp"></i>Вал ВД · компрессор ВД (${e.architecture.hpcStages} ст.) ← турбина ВД (${e.architecture.hptStages} ст.)</li>
      <li><i class="hot"></i>Камера сгорания между ними</li>
    </ul>
    ${bladeRows ? `<details><summary>Лопатки турбин по ступеням</summary>
      <p>Число рабочих лопаток дано по ходу газа. Под каждым рядом указаны сопловые лопатки. Профили и осевые зазоры показаны схематично.</p>
      <dl>${bladeRows}</dl></details>` : ""}
    <dl>
      <dt>Выпускная система</dt><dd>${exhaust === "annularMixer" ? "Смешение потоков и общее сопло" : "Переднее сопло вентилятора и заднее сопло ядра"}</dd>
      ${combustor ? `<dt>Камера сгорания</dt><dd>${combustor.label}</dd>
      ${combustor.injectors ? `<dt>Топливные форсунки</dt><dd>${combustor.injectors} по окружности</dd>` : ""}` : ""}
      <dt>Двухконтурность</dt><dd>${nf(B, 1)}</dd>
      ${arch.compressorBlading ? `<dt>Рабочие лопатки КНД</dt><dd>${arch.compressorBlading.lp?.join(" / ")}</dd>
        <dt>Рабочие лопатки КВД</dt><dd>${arch.compressorBlading.hp?.join(" / ")}</dd>` : ""}
      <dt>Вентилятор</dt><dd>${nf(e.fanDiameterM, 2)} м, ${e.architecture.fanBlades} лопаток</dd>
      <dt>Ядро на входе</dt><dd>${nf(rc * 100, 0)}% радиуса вентилятора</dd>
      <dt>Пропульсивный КПД η<sub>p</sub></dt><dd>${nf(ep, 3)}</dd>
      <dt>Тепловой КПД η<sub>th</sub></dt><dd>${nf(et, 3)}</dd>
      <dt>Перед турбиной</dt><dd>${nf(e.cycle.t4K)} К, охлаждение ${nf(e.cycle.coolingFrac * 100, 0)}%</dd>
      <dt>КПД вентилятора / компрессоров / турбин</dt><dd>${nf(e.cycle.fanEff, 3)} / ${nf(e.cycle.compEff, 3)} / ${nf(e.cycle.hptEff, 3)}–${nf(e.cycle.lptEff, 3)}</dd>${e.cycle.gearbox ? "<dt>Привод вентилятора</dt><dd>через редуктор</dd>" : ""}
      <dt>Расход TSFC к ${aircraftLabel(accepted.aircraftId)}</dt><dd>${Math.abs(dT) < 0.05 ? "как у базы" : `${dT > 0 ? "+" : "−"}${nf(Math.abs(dT), 1)}%`}</dd>
    </dl>
  </div>`;
}

// ——— Взаимодействие ———
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downAt: { x: number; y: number } | null = null;
renderer.domElement.addEventListener("pointerdown", (e) => (downAt = { x: e.clientX, y: e.clientY }));
renderer.domElement.addEventListener("pointerup", (e) => {
  const start = downAt;
  downAt = null;
  if (cardPreview || componentView || cabinView() || reviewingCockpit() || !start || !model) return;
  const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
  if (moved > 4) return;
  const r = renderer.domElement.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(model.root.children, true).find((h) => h.object.visible && h.object.userData.partId && !inspectionGhost(h.object.userData.partId));
  const tab = hit?.object.userData.hinge?.kind === "spoiler" ? SPOILERS_TAB : undefined;
  if(touring){
    if(!hit || state.selected)return;
    const id=tourHitPart(hit.object);
    if(tourList.querySelector(`[data-part="${id}"]`))tourPart(id);
    else goEditor(id);
    return;
  }
  select(hit ? (hit.object.userData.partId as string) : null, hit?.object.userData.side ?? 0, undefined, tab);
});

// Match the assembly shown by the list, including its outer shell.
function tourHitPart(object:THREE.Object3D):string {
  const id=object.userData.partId;
  if(id==="nacelles")return "engines";
  if(id==="wingtips")return "wing.box";
  if(id==="fuselage" && isCockpitGlazing(object.userData.tone))return "instruments";
  return id;
}

let hoverFrame = 0;
let hoveredRow:HTMLButtonElement|null=null;
let hoveredPart:string|null=null;
function highlightTourPart(id:string|null){
  if(id===hoveredPart)return;
  hoveredPart=id;
  if(id && model)locator.show(model,id,false);
  else locator.clear();
  const row=id?tourList.querySelector<HTMLButtonElement>(`[data-part="${id}"]`):null;
  if(row===hoveredRow)return;
  hoveredRow?.classList.remove("model-hover");
  hoveredRow=row;
  if(row){
    row.classList.add("model-hover");
    revealPart(row);
  }
}
function clearModelHover(){
  cancelAnimationFrame(hoverFrame);
  highlightTourPart(null);
  renderer.domElement.style.cursor="";
  if(state.hovered!==null){
    state.hovered=null;
    applyExplode();
  }
}
renderer.domElement.addEventListener("pointerleave",clearModelHover);
renderer.domElement.addEventListener("pointerdown",clearModelHover);
renderer.domElement.addEventListener("pointercancel",()=>{downAt=null;clearModelHover()});
window.addEventListener("blur",()=>{downAt=null;clearModelHover()});
renderer.domElement.addEventListener("pointermove", (e) => {
  if (cardPreview || componentView || cabinView() || reviewingCockpit() || !model || downAt) return;
  cancelAnimationFrame(hoverFrame);
  hoverFrame = requestAnimationFrame(() => {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(model!.root.children, true).find((h) => h.object.visible && h.object.userData.partId && !inspectionGhost(h.object.userData.partId));
    const id = hit ? (hit.object.userData.partId as string) : null;
    if(touring){
      // The list identifies the part. Keep engineering callouts out of the tour.
      const part=hit && !state.selected ? tourHitPart(hit.object) : null;
      highlightTourPart(part);
      renderer.domElement.style.cursor=part?"pointer":"";
      return;
    }
    if (id !== state.hovered) {
      state.hovered = id;
      renderer.domElement.style.cursor = id ? "pointer" : "";
      applyExplode();
    }
  });
});

window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || document.querySelector("#tour-directory[open]")) return;
  if (insideView()) {
    const menu = $<HTMLDetailsElement>("cockpit-view-controls");
    if (menu.open) {
      menu.open = false;
      menu.querySelector("summary")?.focus({ preventScroll: true });
    } else openInteriorView(cabinView() ? "seats" : "cockpit");
  } else if (state.interiorView) openInteriorView(null);
  else if (state.selected) select(state.selected);
});
for (const button of interiorViewButtons) {
  button.addEventListener("click", event => {
    const wasInside = insideView();
    openInteriorView(interiorViewFor(button.dataset.interiorView));
    if (!insideView() && event.detail === 0) {
      if (mobileLayout.matches) $("mobile-options").focus({ preventScroll: true });
      else if (wasInside) button.focus({ preventScroll: true });
    }
  });
}
$("explode").addEventListener("input", (e) => {
  if (state.interiorView) openInteriorView(null);
  const wasAssembled = state.explode < 0.12;
  state.explode = parseFloat((e.target as HTMLInputElement).value);
  if (wasAssembled !== (state.explode < 0.12)) applySelection();
  else applyExplode();
  requestCameraFrame();
});

// Выбор типа и поколения либо двигателя (у 757 — RB211 / PW2037).
const pickAircraft = (id: string) => {
  if (state.aircraftId === id || !AIRCRAFT[id]) return;
  if (leverDrag) leverDrag.discarded = true;
  state.aircraftId = id;
  state.evolution = null;
  state.layoutId = presetFor(id)?.defaultLayoutId ?? AIRCRAFT[id].cabinLayout?.id ?? "";
  state.flightCostError = null;
  state.scenarioId = null;
  state.values = defaults(definitionFor(state.aircraftId));
  if (state.selected) select(state.selected);
  syncHeader();
  renderScenarios();
  schedule();
};
const syncPickers = bindAircraftPickers(() => state.aircraftId, pickAircraft,
  (id) => usesTu214V1(id) && !state.evolution
    ? { label: FLIGHTCOST_TU214_V1.label, variantLabel: "FlightCost v1 · 61,83 т" } : undefined);
// Конфигурация салона общая для 3D, масс и FlightCost.
$("cabin-layout").addEventListener("change", (event) => {
  if (state.evolution) return;
  state.layoutId = (event.target as HTMLSelectElement).value;
  state.flightCostError = null;
  state.scenarioId = null;
  syncHeader();
  renderScenarios();
  schedule();
});

function renderFlightCostRoute(): void {
  const visible = !accepted.evolution && !!routeModelFor(accepted.aircraftId) && !accepted.flightCostError;
  $("fc-route").hidden = !visible;
  if (!visible || !result) return;
  const percent = Number(($("fc-load") as HTMLInputElement).value);
  const pax = Math.floor(result.ev.seats * percent / 100 + 0.5 + 1e-9);
  const distance = Number(launchParams.get("routeNm"));
  const route = flightCostRouteAtLoad(result, {
    pax, distanceNm: isFlightCostEmbed && distance > 0 && Number.isFinite(distance) ? distance : FRA_BCN_NM,
  });
  const output = $("fc-route-result");
  const reason = Object.values(route.limits).join(". ");
  output.textContent = percent + "% · " + pax + " пасс. · " + (reason || (
    nf(route.tripKg, 1) + " кг с рулением · " + nf(route.blockMin, 2) + " мин блок-время"));
  output.dataset.fuelKg = String(route.tripKg);
  output.dataset.blockMin = String(route.blockMin);
}
$("fc-load").addEventListener("input", renderFlightCostRoute);

if (!cardPreview) {
  let exported: { calculation: typeof result; snapshot: ReportSnapshotV1 } | undefined;
  setupReportExport(async () => {
    finishPendingCalculation();
    if (await redesignCompletion === "error") throw new Error("Перепроектирование завершилось ошибкой.");
    if (exported?.calculation === result) return exported.snapshot;
    const { aircraftId, layoutId, values, mode, scenarioId, evolution } = accepted;
    const stock = evolution ? AIRCRAFT[aircraftId] : definitionFor(aircraftId);
    const layout = layoutFor(aircraftId, layoutId);
    const scenario = SCENARIOS.find((s) => s.id === scenarioId);
    const snapshot = createReportSnapshot({
      id: Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, "0")).join(""),
      createdAt: new Date().toISOString(),
      modelVersion: __OAC_MODEL_REVISION__,
      aircraftId,
      aircraftLabel: aircraftLabel(aircraftId),
      configuration: layout ? withCabinLayout(stock, layout) : stock,
      mode,
      values,
      scenario: evolution ? { id: evolution.stageId, title: evolution.label } : scenario && { id: scenario.id, title: scenario.title },
      missionFeasibility: result.evolution && result.evolutionControlFeasible !== undefined
        ? { base: result.evolutionControlFeasible, variant: result.evolution.feasible }
        : undefined,
      calculation: result,
    });
    exported = { calculation: result, snapshot };
    return snapshot;
  });
}

function currentFlightCostDesign() {
  finishPendingCalculation();
  const { aircraftId, layoutId, mode, values, flightCostError } = accepted;
  if (state.busy || flightCostError || !presetFor(aircraftId) || (accepted.evolution && mode === "redesign")) return null;
  const d = result.ev.definition;
  const fuelDensity = contextFor(d).fuelDensityKgL;
  return flightCostDesign(d, result.ev.oewKg, values, mode, aircraftId, layoutId, fuelDensity);
}
$("fc-copy").addEventListener("click", async () => {
  const design = currentFlightCostDesign();
  if (!design) return;
  try {
    await navigator.clipboard.writeText(JSON.stringify(design, null, 2));
    $("fc-status").textContent = "Конфигурация JSON скопирована";
  } catch {
    $("fc-status").textContent = "Буфер обмена недоступен; откройте конструктор в отдельной вкладке";
  }
});
let pendingRequest: string | null = null;
$("fc-send").hidden = !isFlightCostEmbed;
$("fc-send").addEventListener("click", () => {
  const design = currentFlightCostDesign();
  if (!design || !isFlightCostEmbed) return;
  pendingRequest = crypto.randomUUID();
  window.parent.postMessage({ protocol: FC_PROTOCOL, version: FC_VERSION, type: "DESIGN_EXPORT", requestId: pendingRequest, design,
    routeLoad: !accepted.evolution && routeModelFor(accepted.aircraftId) ? Number(($("fc-load") as HTMLInputElement).value) : undefined }, flightCostOrigin);
  $("fc-status").textContent = "Конфигурация отправлена FlightCost; ожидаем подтверждения сохранения";
});
window.addEventListener("message", (event: MessageEvent) => {
  if (!isFlightCostEmbed || event.origin !== flightCostOrigin || event.source !== window.parent) return;
  const msg = event.data as { protocol?: string; version?: number; type?: string; requestId?: string; saved?: boolean; error?: string } | null;
  if (!msg || msg.protocol !== FC_PROTOCOL || msg.version !== FC_VERSION || msg.type !== "DESIGN_ACK" || msg.requestId !== pendingRequest) return;
  pendingRequest = null;
  $("fc-status").textContent = msg.saved ? "Сохранено в workspace FlightCost" : (msg.error || "FlightCost получил конфигурацию, но ещё не сохранил её");
});

for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mode]")) {
  b.addEventListener("click", () => {
    const mode = b.dataset.mode as Mode;
    if (state.mode === mode) return;
    state.mode = mode;
    syncHeader();
    schedule();
  });
}
$("reset").addEventListener("click", () => applyScenario(null));
{
  const box = $("levers");
  const rowOf = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>(".lever[data-row]")?.dataset.row ?? null;
  let dragging = false;
  box.addEventListener("pointerover", (e) => setFocusCtrl(rowOf(e)));
  box.addEventListener("pointerdown", () => (dragging = true));
  for (const event of ["pointerup", "pointercancel"] as const) window.addEventListener(event, () => {
    if (!dragging) return;
    dragging = false;
    if (!box.matches(":hover")) setFocusCtrl(null);
  });
  box.addEventListener("pointerleave", () => {
    if (!dragging) setFocusCtrl(null);
  });
  box.addEventListener("focusin", (e) => setFocusCtrl(rowOf(e)));
  box.addEventListener("focusout", () => setFocusCtrl(null));
}
function renderPhases(): void {
  const box = $("phases");
  box.innerHTML = (Object.keys(PHASES) as Phase[])
    .map((p) => `<button role="radio" data-phase="${p}" aria-checked="${p === state.phase}">${PHASES[p].label}</button>`)
    .join("");
  for (const b of box.querySelectorAll<HTMLButtonElement>("button"))
    b.addEventListener("click", () => {
      state.phase = b.dataset.phase as Phase;
      env.setPhase(state.phase);
      renderPhases();
      requestCameraFrame();
    });
}
renderPhases();
($("spin") as HTMLInputElement).checked = !reduceMotion;
state.spin = !reduceMotion;
$("spin").addEventListener("change", (e) => (state.spin = (e.target as HTMLInputElement).checked));
try {
  state.livery = localStorage.getItem("oac-livery");
} catch {
  /* без сохранения */
}
if (cardPreview) state.livery = "blue";
if (componentView && componentView!=="fleet") state.livery = "airbus-f-wnew";

function paintId(aircraftId: string): string {
  return selectedLiveryId(aircraftId, state.livery, document.documentElement.dataset.theme === "light");
}

function renderLiveries(): void {
  const box = $<HTMLSelectElement>("livery");
  const { aircraftId } = state;
  const options = [...liveriesFor(aircraftId).map(livery => [livery.id, livery.label]), [NO_LIVERY, "Без окраски"]];
  if (box.options.length !== options.length || options.some(([id], index) => box.options[index].value !== id)) {
    box.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
  }
  box.value = paintId(aircraftId);
}
$<HTMLSelectElement>("livery").addEventListener("change", (e) => {
  const id = (e.target as HTMLSelectElement).value;
  state.livery = liveryById(id, state.aircraftId)?.artwork ? null : id;
  try {
    if (state.livery === null) localStorage.removeItem("oac-livery");
    else localStorage.setItem("oac-livery", state.livery);
  } catch {
    /* без сохранения */
  }
  applyNaturalColors();
});
renderLiveries();

function showEvolutionStage(stage: EvolutionStage, mission: EvolutionMission, edit: boolean,
  scenario?: { stageId: string; label: string; parts: string[]; mode: Mode; values: Values }): void {
  const id = stage.aircraftId;
  if (!id || !AIRCRAFT[id] || stage.kind !== "catalog") return;
  if (leverDrag) leverDrag.discarded = true;
  leverKeyboard = null;
  if (state.selected) select(null);
  else if (mobileLayout.matches) {
    closeMobileConstraints();
    $("mobile-results-panel").hidden = true;
    $("mobile-settings-panel").hidden = true;
  }
  state.aircraftId = id;
  state.layoutId = stage.configuration?.layoutId ?? presetFor(id)?.defaultLayoutId ?? AIRCRAFT[id].cabinLayout?.id ?? "";
  state.flightCostError = null;
  state.scenarioId = null;
  state.mode = scenario?.mode ?? "fixed";
  state.evolution = {
    stageId: scenario?.stageId ?? stage.id, label: scenario?.label ?? stage.label, mission: { ...mission },
    parts: scenario?.parts ?? stage.parts ?? [], scenario: !!scenario,
  };
  state.values = { ...defaults(AIRCRAFT[id]), ...scenario?.values };
  state.drawerOpen = edit;
  mobileAllLevers = edit && mobileLayout.matches;
  if (edit) {
    const first = controlsFor(AIRCRAFT[id]).find((control) => Object.hasOwn(scenario?.values ?? {}, control.id));
    state.drawerTab = first?.group ?? "";
    location.hash = "";
  }
  syncHeader();
  renderScenarios();
  renderLevers();
  if (mobileLayout.matches) syncMobileActions();
  schedule();
  requestCameraFrame();
}

if (!cardPreview) evolutionPanel = mountEvolutionPanel({
  modelRevision: __OAC_MODEL_REVISION__,
  previewStage: (stage, mission, parts) => showEvolutionStage(parts ? { ...stage, parts } : stage, mission, false),
  openStage: (stage, mission) => showEvolutionStage(stage, mission, true),
  openScenario: (stage, mission, values, metadata) => showEvolutionStage(stage, mission, true, { ...metadata, values }),
  onMissionChange: (mission, lineId) => {
    if (!state.evolution || typeOf(state.aircraftId) !== lineId) return;
    state.evolution = { ...state.evolution, mission: { ...mission } };
    renderScenarios();
    schedule();
  },
  compare: compareEvolution,
});

// ——— Разделы ———
function route(): void {
  const h = location.hash;
  const method = h.startsWith("#method") || h.startsWith("#m-") || h.startsWith("#src-");
  const evolving = !cardPreview && h === "#evolution";
  if ((method || evolving) && insideView()) openInteriorView(null);
  document.body.classList.toggle("method-mode", method);
  $("method").hidden = !method;
  const activeSection = method ? "nav-method" : evolving ? "nav-evolution" : "nav-model";
  for (const id of ["nav-model", "nav-evolution", "nav-method"]) {
    if (id === activeSection) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
  if (evolutionPanel?.isOpen() !== evolving) {
    evolutionPanel?.setOpen(evolving);
    applySelection();
    requestCameraFrame();
  }
  if (method) {
    finishPendingCalculation();
    renderCurrentMethod(true);
    if (waitingForRedesignFrame) {
      waitingForRedesignFrame = false;
      updateRedesignStatus("idle");
    }
  } else resize();
}

function renderCurrentMethod(resetScroll = false): void {
  const method = $("method");
  const { aircraftId, layoutId, mode, values } = accepted;
  const key = JSON.stringify([aircraftId, layoutId, mode, values, accepted.evolution?.mission]);
  if (method.dataset.for !== key) {
    method.innerHTML = renderMethod(result.ev, `${aircraftLabel(aircraftId)}${result.levers.length || mode === "redesign" ? " с рычагами" : ""}`);
    method.dataset.ready = "1";
    method.dataset.for = key;
  }
  const hash = location.hash;
  const target = hash.length > 1 && hash !== "#method" ? document.getElementById(hash.slice(1)) : null;
  if (target) target.scrollIntoView({ block: "start" });
  else if (resetScroll) method.scrollTop = 0;
}
window.addEventListener("hashchange", route);

const themeBtn = $("theme-toggle");
themeBtn.addEventListener("click", () => {
  const html = document.documentElement;
  const next = html.dataset.theme === "dark" ? "light" : "dark";
  html.dataset.theme = next;
  themeBtn.textContent = next === "dark" ? "Светлая тема" : "Тёмная тема";
  try {
    localStorage.setItem("oac-theme", next);
  } catch {
    /* хранилище недоступно — тема просто не запомнится */
  }
  applyTheme();
});

function applyTheme(): void {
  scene.background = new THREE.Color(css("--bg"));
  env.setTheme(document.documentElement.dataset.theme !== "light");
  renderLiveries();
  if (result) buildScene(true);
}

function resize(): void {
  if (componentView) return;
  interiorDirty = true;
  const { clientWidth: w, clientHeight: h } = viewport;
  if (w <= 0 || h <= 0) return;
  renderer.setSize(w, h);
  labelRenderer.setSize(w, h);
  camera.aspect = w / h;
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
  requestCameraFrame();
}
window.addEventListener("resize", resize);
// Перенос строк шапки, смена вкладки и открытие панели меняют сцену без window.resize.
if (!cardPreview) new ResizeObserver(resize).observe(viewport);
const panelObserver = new ResizeObserver(requestCameraFrame);
panelObserver.observe($("metrics"));
panelObserver.observe($("drawer"));
const mobilePanelObserver = new ResizeObserver(() => {
  if (mobilePose && (!$('mobile-results-panel').hidden || !$('mobile-settings-panel').hidden)) requestCameraFrame();
});
mobilePanelObserver.observe($("mobile-results-panel"));
mobilePanelObserver.observe($("mobile-settings-panel"));

try {
  const saved = cardPreview ? "dark" : localStorage.getItem("oac-theme");
  if (saved === "light" || saved === "dark") {
    document.documentElement.dataset.theme = saved;
    themeBtn.textContent = saved === "dark" ? "Светлая тема" : "Тёмная тема";
  }
} catch {
  /* без сохранённой темы */
}
resize();
scene.background = new THREE.Color(css("--bg"));
if (cardPreview) {
  env.group.visible = false;
  scene.background = null;
} else env.setTheme(document.documentElement.dataset.theme !== "light");
syncHeader();
renderScenarios();
run();
route();
const launchView = reviewView === "cockpit" && launchParams.get("camera") === "pilot" && availableCaptainView()
  ? "pilot" : interiorViewFor(reviewView);
const launchZone = launchParams.get("zone");
const reviewZone = launchZone === "all" || launchZone === "front" || launchZone === "mid" || launchZone === "aft" ? launchZone : undefined;
const reviewPart = launchParams.get("part");
const spoilerReview = reviewView === "spoilers" && hasGroundSpoilers(reviewPart);
if (launchView) {
  openInteriorView(launchView, reviewZone);
} else if (isLocalReview && (reviewPart === "engines" || reviewPart === "nacelles" || reviewPart === "pylons" || cabinPart(reviewPart) || mechanismFor(reviewPart)||editorDoor)) {
  const extension = launchParams.get("extension");
  const mechanism = editorDoor?"doors":spoilerReview ? "spoilers" : mechanismFor(reviewPart);
  if (mechanism && extension !== null && /^(?:100|[1-9]?\d)$/.test(extension)) {
    inspectionTravel[mechanism] = Number(extension) / 100;
  }
  select(reviewPart === "pylons" ? "nacelles" : reviewPart, 0, undefined, editorDoor?DOORS_TAB:spoilerReview ? SPOILERS_TAB : undefined);
  if (cabinPart(reviewPart) && reviewZone) {
    $<HTMLSelectElement>("cabin-zone").value = reviewZone;
    renderLevers();
    aimInside();
    requestCameraFrame();
  }
  if (reviewPart === "gear.main" && launchParams.get("view") === "underside") {
    const body = scene.getObjectByName("fuselage");
    frameLowerBeacon = body?.children.find((o): o is THREE.Mesh =>
      o instanceof THREE.Mesh && o.geometry.name === "lower-beacon-lens");
    camera.position.copy(controls.target).addScaledVector(
      new THREE.Vector3(-.37, -1, .64 * (selectedSide || 1)).normalize(), 12);
    camera.lookAt(controls.target);
    controls.update();
  }
  if (reviewPart === "pylons") {
    state.drawerTab = MOUNTS_TAB;
    if (launchParams.get("view") === "side") {
      const direction = new THREE.Vector3(0, 0, selectedSide || 1);
      camera.position.copy(controls.target).addScaledVector(direction, 12);
      camera.lookAt(controls.target);
      controls.update();
    }
    renderLevers();
    applySelection();
    requestCameraFrame();
  }
  if (reviewPart === "engines") {
    state.drawerTab = ABOUT_TAB;
    renderLevers();
  }
}

// Для отладки и скриншотов.
(window as unknown as Record<string, unknown>).__oac = { camera, controls, state, applyScenario, schedule, timing, env, setFocusCtrl, select, scene };

// Роторы: вал ВД вращается примерно втрое быстрее вала НД (условное соотношение для наглядности).
const SPIN: Record<Spool, number> = { lp: 1.1, ip: 2.1, hp: 3.3 };
let lightClock = 0;
/**
 * Огни по фазе полёта: аэронавигационные и маяки горят всегда (маяки мигают ~1 Гц), белые проблесковые —
 * двойная вспышка раз в 1,2 с вне стоянки, посадочные фары — на взлёте и посадке.
 */
function animateLights(dt: number): void {
  if (!model) return;
  lightClock += dt;
  const t = lightClock;
  const beacon = t % 1 < 0.12 ? 2.2 : 0.15;
  const ph = t % 1.2;
  const strobeOn = state.phase !== "parked" && (ph < 0.05 || (ph > 0.12 && ph < 0.17));
  const landingOn = state.phase === "takeoff" || state.phase === "landing";
  const level: Record<string, number> = {
    "nav-red": 1.2,
    "nav-green": 1.2,
    beacon,
    strobe: strobeOn ? 3 : 0.1,
    landing: landingOn ? 2.5 : 0.05,
  };
  for (const id of ["fuselage", "wing.box"]) {
    const p = model.parts.get(id);
    if (!p) continue;
    for (const o of p.group.children) {
      const tone = o.userData.tone as string | null;
      if (tone && tone in level && o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).emissiveIntensity = reduceMotion ? 1 : level[tone];
    }
  }
}
function recordRenderedUpdate(): void {
  if (timing.renderedUpdate === timing.updates) return;
  timing.frameAt = performance.now();
  timing.renderedUpdate = timing.updates;
  if (timing.updates === 1) performance.mark("oac:first-aircraft-frame");
  if (waitingForRedesignFrame) {
    waitingForRedesignFrame = false;
    updateRedesignStatus("idle");
  }
}

if (componentView && model) {
  env.setTheme(false);
  env.update(15,false);
  pose();
  if (componentView==="fleet") {
    env.group.visible=false;
    inspectFleet(model,renderer,scene,camera,controls,sun,(gear,flaps,spoilers)=>pose({gear,flaps},0,spoilers));
  } else if (doorView) {
    env.group.visible=false;
    inspectDoors(doorView,model,renderer,scene,camera,controls,sun);
  } else if (apuView) {
    env.group.visible=false;
    inspectApu(apuView,model,renderer,scene,camera,controls,sun);
  } else if (tailView) {
    env.group.visible=false;
    inspectTail(tailView,model,renderer,scene,camera,controls,sun);
  } else if (wingView) {
    env.group.visible=false;
    inspectWing(wingView,model,renderer,scene,camera,controls,sun,
      (flaps,spoilers)=>pose({gear:1,flaps},0,spoilers));
  } else if (mainGearView) {
    env.group.visible=false;
    inspectMainGear(mainGearView,model,renderer,scene,camera,controls,sun,
      gear => pose({gear,flaps:0},0));
  } else if (noseGearView) {
    env.group.visible=false;
    inspectNoseGear(noseGearView,model,renderer,scene,camera,controls,sun,
      gear => pose({gear,flaps:0},0));
  } else if (leapView) inspectLeap(leapView,model,renderer,scene,camera,controls,sun,reduceMotion);
} else if (cardPreview) {
  // The card is a still scene. Draw only when the viewport or the orbit changes.
  const draw = () => {
    renderer.render(scene, camera);
    recordRenderedUpdate();
  };
  const fit = () => {
    if (!viewport.clientWidth || !viewport.clientHeight) return;
    resize();
    frameCamera();
    controls.update();
    draw();
  };
  new ResizeObserver(fit).observe(viewport);
  controls.addEventListener("change", draw);
  fit();
  if (!launchError && window.parent !== window) {
    window.parent.postMessage({ type: "aircraft-preview-ready", aircraft: initialId, layout: initialLayoutId }, flightCostOrigin);
  }
} else {
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (document.body.classList.contains("method-mode")) return;
    env.update(dt, state.spin && !reduceMotion);
    stepCamera(dt);
    pose();
    animateLights(dt);
    const lesson=touring && state.selected==="engines";
    if (model && (lesson ? !tourPaused : !reduceMotion && state.spin)) {
      const dtEngine=lesson?dt*tourSpeed:dt;
      if (engineFlow?.group.visible) engineFlow.advance(dtEngine);
      const eng = model.parts.get("engines");
      if (eng)
        for (const o of eng.group.children) {
          const sp = o.userData.spin as "lp" | "hp" | null;
          if (sp) {
            const reverse = model.engineFlow.layout.style === "leap1a";
            o.rotation.x += SPIN[sp] * dtEngine * (reverse ? -1 : 1);
          }
        }
    }
    controls.update();
    if (interiorPass) {
      const blend = THREE.MathUtils.smoothstep(env.current.drop, 28, 135);
      const refresh = interiorDirty || blend < 1 || cruiseBlend.value !== blend;
      cruiseBlend.value = blend;
      const skyDt = state.spin && !reduceMotion ? dt * blend : 0;
      interiorPass.render(renderer, scene, camera, cabinView(), refresh, skyDt);
      interiorDirty = false;
    } else renderer.render(scene, camera);
    if(touring)locator.render(renderer,camera,model,!!state.selected);
    labelRenderer.render(scene, camera);
    recordRenderedUpdate();
    declutter(performance.now());
  });
}

import "./tour.css";
import {partGuide} from "./partGuide.ts";
import {aeroSpanM} from "../src/definition.ts";
import { enginePageAt } from "./enginePages.ts";
import {tourGroups,tourPageAt} from "./tourPages.ts";
import {engineLessons,partLessons,type Lesson} from "./partLessons.ts";
import { PartLocator } from "./partLocator.ts";
const locator=new PartLocator();

let touring = false;
let tourSpeed = 1;
let tourPaused = reduceMotion;
let tourStep = 0;
const tourDirection = new THREE.Vector3();
const tourHead = document.createElement("header");
const tourFoot = document.createElement("section");
tourHead.id = "tour-head";
tourFoot.id = "tour-foot";
document.body.append(tourHead,tourFoot);

const tourList = document.createElement("nav");
tourList.id="tour-list";
tourList.setAttribute("aria-label","Агрегаты самолёта");
const partPicker=document.createElement("select");
partPicker.setAttribute("aria-label","Все агрегаты");
partPicker.add(new Option("Все агрегаты",""));
partPicker.add(new Option("Каталог и описания","directory"));
partPicker.onchange=()=>{
  const id=partPicker.value;
  partPicker.value="";
  if(id==="directory")openDirectory();
  else if(id)tourPart(id);
};
tourList.append(partPicker);
for(const [group,items] of tourGroups){
  const heading=document.createElement("h2");
  heading.textContent=group;
  tourList.append(heading);
  const options=document.createElement("optgroup");
  options.label=group;
  for(const [id,title] of items){
    const button=document.createElement("button");
    button.textContent=title;
    button.dataset.part=id;
    const preview=()=>{
      if(touring && model && state.selected!==id)locator.show(model,id,!!state.selected);
    };
    button.onpointerenter=e=>{if(e.pointerType!=="touch")preview()};
    button.onpointerleave=button.onblur=()=>locator.clear();
    button.onfocus=()=>{if(button.matches(":focus-visible"))preview()};
    button.onclick=()=>tourPart(id);
    tourList.append(button);
    options.append(new Option(title,id));
  }
  partPicker.append(options);
}
const directory=$<HTMLDialogElement>("tour-directory");
const directoryButton=document.createElement("button");
directoryButton.id="directory-open";
directoryButton.textContent="Каталог и описания";
directoryButton.setAttribute("aria-haspopup","dialog");
function openDirectory(){
  const current=presetFor(state.aircraftId)?.icao;
  const container=$("directory-aircraft");
  container.innerHTML=current?`<details class="aircraft-info" open>${renderAircraftDetails(current)}</details>`:"";
  directory.showModal();
  directory.scrollTop=0;
}
directoryButton.onclick=openDirectory;
tourList.append(directoryButton);
document.body.append(tourList);
window.addEventListener("blur",()=>locator.clear());
tourList.addEventListener("pointercancel",()=>locator.clear());

const listToggle=document.createElement("button");
listToggle.id="tour-toggle";
listToggle.setAttribute("aria-controls",tourList.id);
listToggle.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M9 4v16M17 9l-3 3 3 3"/></svg>';
function syncListToggle(){
  const expanded=!document.body.classList.contains("parts-closed");
  listToggle.setAttribute("aria-expanded",String(expanded));
  listToggle.title=expanded?"Свернуть список агрегатов":"Показать список агрегатов";
  listToggle.setAttribute("aria-label",listToggle.title);
}
listToggle.onclick=()=>{
  clearModelHover();
  locator.clear();
  document.body.classList.toggle("parts-closed");
  syncListToggle();
  revealPart();
};
syncListToggle();

function revealPart(current=tourList.querySelector<HTMLElement>('[aria-pressed="true"]')){
  if(!current || !tourList.clientWidth)return;
  if(partPicker.offsetWidth){
    const x=current.getBoundingClientRect().left-partPicker.getBoundingClientRect().right;
    if(x<0 || current.getBoundingClientRect().right>tourList.getBoundingClientRect().right)
      tourList.scrollLeft+=x-4;
  } else current.scrollIntoView({block:"nearest"});
}


const tourTheme=document.createElement("button");
tourTheme.id="tour-theme";
function syncTourTheme(){
  const dark=document.documentElement.dataset.theme==="dark";
  tourTheme.title=dark?"Светлая тема":"Тёмная тема";
  tourTheme.setAttribute("aria-label",tourTheme.title);
  tourTheme.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">'+
    (dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M21 14A9 9 0 0 1 10 3a8 8 0 0 0 11 11Z"/>')+'</svg>';
}
function attachTourControls(){
  tourHead.firstElementChild!.prepend(listToggle);
  tourHead.firstElementChild!.append(tourTheme);
  syncTourTheme();
}
tourTheme.onclick=()=>{
  const previous=model;
  resetTourMaterials();
  locator.clear();
  themeBtn.click();
  syncTourTheme();
  if(previous && model && state.selected){
    locator.transferPose(previous,model);
    refreshLessonTint?.();
  }
};
let refreshLessonTint:(()=>void)|undefined;

function goEditor(id?: string) {
  clearModelHover();
  locator.clear();
  resetTourMaterials();
  touring = false;
  document.body.classList.remove("tour");
  $("metrics").append(engineFlowKey);
  if (state.selected !== (id ?? null)) select(id ?? null);
  if(id) {state.drawerOpen=true; renderLevers();}
  resize();
}

function tourHome() {
  clearModelHover();
  locator.clear();
  refreshLessonTint=undefined;
  resetTourMaterials();
  if (location.hash) {history.replaceState(null,"",location.pathname+location.search);route();}
  if(touring && state.selected) {
    camera.position.copy(controls.target).addScaledVector(tourDirection,30);
    controls.update();
  }
  tourList.querySelectorAll<HTMLButtonElement>("button[data-part]").forEach(b=>b.removeAttribute("aria-pressed"));
  touring = true;
  document.body.classList.add("tour");
  select(null);
  tourHead.innerHTML = `<div class="tour-brand"><b>Aircraft Designer</b>
    <select aria-label="Самолёт и двигатель" id="tour-aircraft"></select></div>
    <nav><button aria-pressed="true" id="explore">Изучить</button><button id="edit-plane">Изменить</button><button id="see-results">Результаты</button></nav>`;
  attachTourControls();
  tourList.scrollLeft=0;
  const picker=$<HTMLSelectElement>("tour-aircraft");
  for(const [id,d] of Object.entries(AIRCRAFT)) picker.add(new Option(aircraftLabel(id)+" · "+d.engine.name,id));
  picker.value=state.aircraftId;
  picker.onchange=()=>pickAircraft(picker.value);
  $("explore").onclick=()=>requestCameraFrame();
  $("edit-plane").onclick=()=>{goEditor();if(mobileLayout.matches)$("mobile-levers").click()};
  $("see-results").onclick=()=>{goEditor();if(mobileLayout.matches)$("mobile-results").click();else setRightTab("pr")};
  tourFoot.innerHTML=`<div class="tour-hint">Вращайте самолёт и выбирайте детали на модели</div>
    <div class="tour-choices">
    <button id="tour-motor"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="4"/>${Array.from({length:14},(_,i)=>'<path transform="rotate('+i*360/14+' 24 24)" d="M24 20Q25 12 31 7"/>').join("")}</svg>Как работает двигатель</button>
    <button id="tour-gear"><svg viewBox="0 0 48 48"><path d="M9 5H39M21 5V21H27V5M24 21V36M12 5L21 18M16 36H32"/><rect x="9" y="27" width="8" height="17" rx="3"/><rect x="31" y="27" width="8" height="17" rx="3"/></svg>Уборка шасси</button>
    <button id="tour-wing"><svg viewBox="0 0 48 48"><path d="M5 23Q2 7 39 22L29 24Q7 28 5 23ZM31 27L39 26L45 35Z M26 31Q27 38 36 40"/></svg>Выпуск закрылков</button></div>`;
  $("tour-motor").onclick=()=>tourPart("engines");
  $("tour-gear").onclick=()=>tourPart("gear.main");
  $("tour-wing").onclick=()=>tourPart("wing.highLift");
  resize();
}

function tourPart(id:string) {
  clearModelHover();
  locator.clear();
  if(state.selected===id)return;
  refreshLessonTint=undefined;
  resetTourMaterials();
  if(!state.selected){
    if(model)locator.capture(model);
    tourDirection.copy(camera.position).sub(controls.target).normalize();
  }
  else {
    camera.position.copy(controls.target).addScaledVector(tourDirection,30);
    controls.update();
    aim=null;
    cameraFrameReady=false;
  }
  tourFoot.scrollTop=0;
  const interior:Partial<Record<string,InteriorView>>={instruments:"cockpit",furnishings:"seats",operatorItems:"galley"};
  const view=interior[id];
  if(view)openInteriorView(view);
  else select(id,0,undefined,id==="fuselage"?DOORS_TAB:undefined);
  const engine=id==="engines";
  const mechanism=inspectedMechanism();
  const partName=tourList.querySelector(`[data-part="${id}"]`)?.textContent;
  tourList.querySelectorAll<HTMLButtonElement>("button[data-part]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.part===id)));
  tourHead.innerHTML=`<div class="tour-brand"><button id="tour-back">← Весь самолёт</button><b>${engine?result.ev.definition.engine.name:aircraftLabel(state.aircraftId)}</b></div>
    <nav><button data-page="0">Как работает</button><button data-page="1">Устройство</button><button data-page="2">Характеристики</button><button id="tour-edit">Изменить</button></nav>`;
  attachTourControls();
  revealPart();
  $("tour-back").onclick=tourHome;
  $("tour-edit").onclick=()=>goEditor(id);
  if(engine){
    tourStep=0;
    for(const button of tourHead.querySelectorAll<HTMLButtonElement>("[data-page]"))button.onclick=()=>tourLesson(Number(button.dataset.page));
    tourLesson(0);
  } else if(mechanism){
    const opening=mechanism==="doors"||mechanism==="apu";
    const title=mechanism==="apu"?"ВСУ · "+$("travel-label").textContent:partName;
    const tail=isTailControl(mechanism);
    const [low,high]=tail?[tailReading(mechanism,tailDegrees(mechanism,0)),tailReading(mechanism,tailDegrees(mechanism,1))]:
      opening?["Закрыто","Открыто"]:["Убрано","Выпущено"];
    tourFoot.innerHTML=`<div class="tour-travel"><b>${title}</b><output id="travel-value"></output><input type="range" min="0" max="100" value="50" aria-label="${title}"><span>${low}</span><span>${high}</span></div>`;
    const range=tourFoot.querySelector("input")!;
    const move=()=>{
      setInspectionTravel(mechanism,range.valueAsNumber);
      $("travel-value").textContent=$("travel-position").textContent;
    };
    range.oninput=move;
    if(mechanism==="doors"){
      const doors=doorOptions.cloneNode(true) as HTMLSelectElement;
      doors.id="tour-doors";
      doors.value=doorOptions.value;
      doors.setAttribute("aria-label","Выбор двери");
      doors.onchange=()=>{doorOptions.value=doors.value;doorOptions.dispatchEvent(new Event("change"))};
      range.before(doors);
    }
  } else {
    tourFoot.innerHTML=`<div class="tour-overview"><b>${partName}</b></div>`;
  }
  if(!engine){
    showPartSteps(id);
    const lessonNodes=[...tourFoot.childNodes];
    const pages=tourHead.querySelectorAll<HTMLButtonElement>("[data-page]");
    pages[0].setAttribute("aria-pressed","true");
    for(const button of pages)button.onclick=()=>{
      if(!model || button.getAttribute("aria-pressed")==="true")return;
      const page=Number(button.dataset.page);
      for(const b of pages)b.setAttribute("aria-pressed",String(b===button));
      resetTourMaterials();
      if(page===0){
        tourFoot.replaceChildren(...lessonNodes);
        refreshLessonTint?.();
      }else{
        const mass=result.ev.masses.byId.get(id)!;
        tourFoot.replaceChildren(partGuide(id,partName??mass.label,page,result.ev.definition,model,mass));
      }
      tourFoot.scrollTop=0;
    };
  }
  resize();
}

function showLessonSteps(lessons:Lesson[],onStep:(index:number)=>void,initial=0){
  const steps=document.createElement("div");
  steps.className="tour-steps";
  const caption=document.createElement("div");
  caption.className="tour-caption";
  caption.innerHTML='<div aria-live="polite"><b></b><p></p></div><button id="tour-next"></button>';
  const next=caption.querySelector("button")!;
  const buttons=lessons.map(([title],index)=>{
    const button=document.createElement("button");
    button.innerHTML=`<small>0${index+1}</small>${title}`;
    button.onclick=()=>show(index);
    steps.append(button);
    return button;
  });
  tourFoot.append(steps,caption);
  function show(index:number){
    const [title,text]=lessons[index];
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(index===i)));
    caption.querySelector("b")!.textContent=title;
    caption.querySelector("p")!.textContent=text;
    next.textContent=index===lessons.length-1?"К началу →":"Далее →";
    next.onclick=()=>show((index+1)%lessons.length);
    const active=buttons[index];
    steps.scrollLeft=active.offsetLeft-steps.offsetLeft+(active.offsetWidth-steps.clientWidth)/2;
    onStep(index);
  }
  show(initial);
  tourFoot.scrollTop=0;
}

function illuminate(mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>){
  tourMaterials.set(mesh,mesh.material);
  mesh.material=mesh.material.clone();
  mesh.material.emissive.set("#bbeb54");
  mesh.material.emissiveIntensity=.36;
}

function showPartSteps(id:string){
  if(!model)return;
  const wing=result.ev.definition.wing;
  const lessons=partLessons(aeroSpanM(result.ev.definition),wing.areaM2,model.cabin.seatCount,model.cabin.rows.length)[id];
  const range=tourFoot.querySelector<HTMLInputElement>("input[type=range]");
  showLessonSteps(lessons,index=>{
    const [,,travel,highlight]=lessons[index];
    if(range && travel!==undefined){
      range.value=String(travel);
      range.dispatchEvent(new Event("input"));
    }
    refreshLessonTint=()=>highlightPart(highlight);
    refreshLessonTint();
  });
  function highlightPart(highlight?:string){
    resetTourMaterials();
    if(!highlight || !tourFoot.querySelector(".tour-steps"))return;
    model?.parts.get(id)?.group.traverse(o=>{
      if(!(o instanceof THREE.Mesh) || o.userData.isEdge || !o.material.emissive)return;
      const d=o.geometry.userData;
      if(d.hinge?.kind===highlight || d.apuZone===highlight || d.cabinRole===highlight ||
         d.cockpitRole===highlight || (highlight==="moving" && d.tailMount?.moving) ||
         (highlight==="controls" && ["sidesticks","yokes"].includes(d.cockpitRole))) illuminate(o);
    });
  }
}

const tourMaterials = new Map<THREE.Mesh,THREE.Material>();
function resetTourMaterials(){
  for(const [mesh,material] of tourMaterials){
    (mesh.material as THREE.Material).dispose();
    mesh.material=material;
  }
  tourMaterials.clear();
}
function tourLesson(page:number) {
  refreshLessonTint=page===0?()=>highlightEngine(tourStep):undefined;
  resetTourMaterials();
  for(const button of tourHead.querySelectorAll<HTMLButtonElement>("[data-page]"))button.setAttribute("aria-pressed",String(Number(button.dataset.page)===page));
  applySelection();
  function highlightEngine(index:number){
    resetTourMaterials();
    tourStep=index;
    model?.parts.get("engines")?.group.traverse(o=>{
      if(!(o instanceof THREE.Mesh) || o.userData.isEdge)return;
      const d=o.geometry.userData;
      const unit=d.engineUnit??d.ps90Stage;
      const highlight=[
        unit==="fan"||d.ps90Fan||d.tone==="fanBlade",
        ["lpc","ipc","hpc"].includes(unit)||/-compressor$/.test(o.geometry.name),
        unit==="chamber"||d.ps90Chamber||o.geometry.name.startsWith("combustor-"),
        ["lpt","ipt","hpt"].includes(unit)||o.geometry.name.includes("-turbine-"),
        unit==="nozzle"||d.ps90Exhaust==="back"
      ][tourStep];
      if(highlight && o.material.emissive){
        tourMaterials.set(o,o.material);
        o.material=o.material.clone();
        o.material.emissive.set("#bbeb54");
        o.material.emissiveIntensity=.46;
      }
    });
  }
  if(page){
    tourFoot.innerHTML=engineExplainer();
    const box=tourFoot.firstElementChild!;
    for(const el of [...box.children]) if(page===1?el.tagName==="DL":el.tagName!=="DL")el.remove();
    tourFoot.scrollTop=0;
    return;
  }
  const lessons=engineLessons(result.ev.definition.engine);
  tourFoot.innerHTML=`<div class="tour-play"><div id="tour-key"></div><button id="tour-pause"></button><button id="tour-speed"></button></div>`;
  $("tour-key").append(engineFlowKey);
  const play=$("tour-pause"),speed=$("tour-speed");
  const sync=()=>{play.textContent=tourPaused?"▶ Пуск":"Ⅱ Пауза";speed.textContent="×"+tourSpeed};
  sync();
  play.onclick=()=>{tourPaused=!tourPaused;sync()};
  speed.onclick=()=>{tourSpeed=tourSpeed===1?.5:tourSpeed===.5?.25:1;sync()};
  showLessonSteps(lessons,highlightEngine,tourStep);
}

if(!componentView && !cardPreview && !reviewPart && !launchView && !explicitConfig){
  const home=$("nav-model");
  home.textContent="← Изучить";
  home.onclick=event=>{event.preventDefault();tourHome()};
  if(!location.hash){
    tourHome();
    if(partPage)tourPart(partPage.id);
    else if(launchParams.get("tour")==="engine")tourPart("engines");
  }
  window.addEventListener("keydown",event=>{if(touring&&!directory.open&&event.key==="Escape"&&state.selected)tourHome()});
}
