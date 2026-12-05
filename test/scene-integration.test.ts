import assert from "node:assert/strict";
import { test } from "node:test";
import { A320CEO } from "../src/aircraft/a320.ts";
import { A319CEO, A321CEO, A321NEO } from "../src/aircraft/a320family.ts";
import { B737_300 } from "../src/aircraft/b737.ts";
import { B737_8 } from "../src/aircraft/b737max.ts";
import { B737_800 } from "../src/aircraft/b737ng.ts";
import { TU214_PS90A } from "../src/aircraft/tu214.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { acX, modelX, fuselagePlugs } from "../web/scene/shapes.ts";
import { cabinOpenings, cabinWindows, cargoOpenings } from "../web/scene/features.ts";
import { B757_RB211, B757_PW2037 } from "../src/aircraft/b757.ts";
import { aircraftGeometryKey, buildAircraft } from "../web/scene/aircraft.ts";
import { a320FlightDeck } from "../web/scene/a320FlightDeck.ts";
import { b737FlightDeck } from "../web/scene/b737FlightDeck.ts";
import { b737MaxFlightDisplays } from "../web/scene/b737MaxFlightDisplays.ts";
import { b757FlightDeck } from "../web/scene/b757FlightDeck.ts";
import { b757FlightInstruments } from "../web/scene/b757FlightInstruments.ts";
import { tu214FlightDeck } from "../web/scene/tu214FlightDeck.ts";
import { tu214FlightInstruments } from "../web/scene/tu214FlightInstruments.ts";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { LIVERIES, NO_LIVERY, liveriesFor, liveryById, selectedLiveryId } from "../web/scene/livery.ts";
import type { FlightDeck } from "../web/scene/flightDeckMesh.ts";
import * as THREE from "three";

const near = (a: number, b: number, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≠ ${b}`);

function checkPilotSightLines({ captainView: { eye: captainEye }, geometry }: FlightDeck,
  subjects: { target: number[]; role: string; tone: string }[]) {
  assert.ok(captainEye.z > 0);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const meshes = geometry.map(part => new THREE.Mesh(part, material));
  const windshield = { target: [0, captainEye.y, captainEye.z], role: "liner", tone: "cockpitGlass" };
  try {
    for (const { target, role, tone } of [windshield, ...subjects]) {
      const direction = new THREE.Vector3().fromArray(target).sub(captainEye).normalize();
      const hit = new THREE.Raycaster(captainEye, direction).intersectObjects(meshes)[0]?.object;
      assert.ok(hit instanceof THREE.Mesh, `Ожидался ${role}`);
      assert.equal(hit.geometry.userData.cockpitRole, role);
      assert.equal(hit.geometry.userData.tone, tone);
    }
  } finally {
    for (const part of geometry) part.dispose();
    material.dispose();
  }
}

test("A320ceo: левый пилот видит остекление, дисплей, сайдстик и рычаги тяги", () => {
  useShapes(A320CEO);
  checkPilotSightLines(a320FlightDeck(A320CEO.fuselage), [
    { target: [2.24, .077, .934], role: "panel", tone: "cockpitDisplay" },
    { target: [2.70, .20, 1.19], role: "sidesticks", tone: "cockpitRed" },
    { target: [2.83, .093, .058], role: "pedestal", tone: "cockpitGrip" },
  ]);
});

test("Boeing 737-300: из кресла видны круглые приборы, штурвал и рычаги тяги", () => {
  useShapes(B737_300);
  const deck = b737FlightDeck(B737_300.fuselage, "classic");
  assert.ok(deck.geometry.some(part =>
    part.userData.cockpitRole === "panel" && part.userData.tone === "cockpitDialFace"));
  checkPilotSightLines(deck, [
    { target: [2.11757, .115, .757], role: "panel", tone: "cockpitDisplay" },
    { target: [2.08531, .115, .614], role: "panel", tone: "cockpitDisplay" },
    { target: [2.11280, -.021, .614], role: "panel", tone: "cockpitDisplay" },
    { target: [2.06921, .125, .130], role: "panel", tone: "cockpitDisplay" },
    { target: [2.07967, .115, -.590], role: "panel", tone: "cockpitDisplay" },
    { target: [2.455, .08, .60], role: "yokes", tone: "cockpitMark" },
    { target: [2.60, .092, .052], role: "pedestal", tone: "cockpitMark" },
  ]);
});

test("Boeing 737-800: с места левого пилота видны дисплеи, штурвал и рычаги тяги", () => {
  useShapes(B737_800);
  checkPilotSightLines(b737FlightDeck(B737_800.fuselage), [
    { target: [2.08, .085, .718], role: "panel", tone: "cockpitDisplay" },
    { target: [2.151, .089, .820], role: "panel", tone: "cockpitDisplay" },
    { target: [2.151, .089, -.820], role: "panel", tone: "cockpitDisplay" },
    { target: [2.08, .085, .441], role: "panel", tone: "cockpitDisplay" },
    { target: [2.455, .08, .60], role: "yokes", tone: "cockpitMark" },
    { target: [2.60, .092, .052], role: "pedestal", tone: "cockpitMark" },
    { target: [2.48, 1.00, 0], role: "liner", tone: "cockpitGrey" },
  ]);
});

test("Boeing 737 MAX 8: четыре широких дисплея в одном ряду видны из кресла", () => {
  useShapes(B737_8);
  const faces = b737MaxFlightDisplays();
  const screens = faces.filter(part => part.userData.cockpitDisplay);
  assert.equal(screens.length, 4);
  const targets = screens.map(part => {
    const position = part.getAttribute("position");
    // The four corners of the active display area precede the drawn symbols.
    const lower = new THREE.Vector3().fromBufferAttribute(position, 0);
    const upper = new THREE.Vector3().fromBufferAttribute(position, 2);
    assert.ok(lower.z - upper.z > 1.3 * (upper.y - lower.y));
    const center = lower.clone().lerp(upper, .5);
    near(center.y, .095, .002);
    return { target: center.toArray(), role: "panel", tone: "cockpitDisplay" };
  });
  for (const part of faces) part.dispose();
  checkPilotSightLines(b737FlightDeck(B737_8.fuselage, "max"), [
    ...targets,
    { target: [2.455, .08, .60], role: "yokes", tone: "cockpitMark" },
    { target: [2.60, .092, .052], role: "pedestal", tone: "cockpitMark" },
  ]);
});

test("Boeing 757-200: из кресла видны три пары экранов, стрелочные приборы и штурвал", () => {
  const panel = b757FlightInstruments();
  const screens = panel.filter(piece => piece.userData.cockpitDisplay);
  assert.equal(screens.length, 6);
  const targets = screens.map(piece => {
    piece.computeBoundingBox();
    return { target: piece.boundingBox!.getCenter(new THREE.Vector3()).toArray(), role: "panel", tone: "cockpitDisplay" };
  });
  for (const piece of panel) piece.dispose();
  for (const def of [B757_RB211, B757_PW2037]) {
    useShapes(def);
    const deck = b757FlightDeck(def.fuselage);
    assert.ok(deck.geometry.some(part =>
      part.userData.cockpitRole === "panel" && part.userData.tone === "cockpitDialFace"));
    checkPilotSightLines(deck, [
      ...targets,
      { target: [2.35013, -.208, .908], role: "panel", tone: "cockpitDisplay" },
      { target: [2.83, -.156, .665], role: "yokes", tone: "cockpitMark" },
      { target: [2.639, -.262, .043], role: "pedestal", tone: "cockpit757Beige" },
    ]);
  }
});

test("Ту-214: шесть основных экранов и отдельное рабочее место бортинженера", () => {
  useShapes(TU214_PS90A);
  const deck = tu214FlightDeck(TU214_PS90A.fuselage);
  const panel = tu214FlightInstruments();
  const screens = panel.filter(piece => piece.userData.cockpitDisplay);
  assert.equal(screens.length, 6);
  const targets = screens.map(piece => {
    piece.computeBoundingBox();
    return { target: piece.boundingBox!.getCenter(new THREE.Vector3()).toArray(), role: "panel", tone: "cockpitDisplay" };
  });
  for (const piece of panel) piece.dispose();
  assert.ok(deck.geometry.some(part => part.userData.cockpitRole === "engineerSeat"));
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  try {
    const view = new THREE.Vector3(4.29, .87, .82);
    const direction = new THREE.Vector3(4.248, .475, -1.33).sub(view).normalize();
    const meshes = deck.geometry.map(part => new THREE.Mesh(part, material));
    const monitor = new THREE.Raycaster(view, direction).intersectObjects(meshes)[0]?.object;
    assert.ok(monitor instanceof THREE.Mesh);
    assert.equal(monitor.geometry.userData.cockpitRole, "engineer");
    assert.equal(monitor.geometry.userData.tone, "cockpitDisplay");
  } finally {
    material.dispose();
  }
  checkPilotSightLines(deck, [
    ...targets,
    { target: [2.974, .169, .931], role: "yokes", tone: "cockpitTuGrip" },
    { target: [2.938, -.114, .042], role: "pedestal", tone: "cockpitTuGrip" },
  ]);
});

test("Каждая модификация имеет заводскую окраску с фото и сохраняет ручные варианты", () => {
  const registrationsByPaintId = new Map<string, string>();
  for (const id of Object.keys(AIRCRAFT)) {
    const [factory, ...manual] = liveriesFor(id);
    assert.ok(factory.artwork, id);
    assert.ok(factory.artwork.photos.every(photo => new URL(photo).protocol === "https:"), id);
    assert.ok(factory.artwork.registration, id);
    assert.equal(registrationsByPaintId.get(factory.id) ?? factory.artwork.registration, factory.artwork.registration);
    registrationsByPaintId.set(factory.id, factory.artwork.registration);
    assert.deepEqual(manual, LIVERIES);
    for (const light of [false, true]) {
      assert.equal(selectedLiveryId(id, null, light), factory.id, id);
      for (const choice of [...manual.map(livery => livery.id), NO_LIVERY]) {
        assert.equal(selectedLiveryId(id, choice, light), choice, id);
      }
    }
  }
  assert.equal(selectedLiveryId("tu214-ps90a", null, false), "tu214-uac");
  assert.equal(liveryById("tu214-uac", "b757-200-rb"), null);
  assert.equal(selectedLiveryId("b757-200-rb", "tu214-uac", false), liveriesFor("b757-200-rb")[0].id);
});

test("Переиспользование салона и жгутов при изменении проекта сохраняет геометрию", () => {
  const baseline = buildAircraft(A320CEO);
  const geometries = (model: typeof baseline, part: string) => model.parts.get(part)!.group.children
    .filter((child): child is THREE.Mesh => child instanceof THREE.Mesh).map(mesh => mesh.geometry);
  const span = { ...A320CEO, wing: { ...A320CEO.wing, spanM: A320CEO.wing.spanM + 1.1 } };
  assert.notEqual(aircraftGeometryKey(A320CEO), aircraftGeometryKey(span));
  assert.equal(aircraftGeometryKey(A320CEO), aircraftGeometryKey({ ...A320CEO,
    wing: { ...A320CEO.wing, thicknessRootPct: 14, airfoil: { kind: "supercritical", kornKappa: 0.95 } },
    engine: { ...A320CEO.engine, cycle: { ...A320CEO.engine.cycle, t4K: 1700 } } }));

  const redesigned = buildAircraft(span, { previous: baseline });
  const fresh = buildAircraft(span, { harnessShare: 0.75 });
  const originalHarness = geometries(redesigned, "electrical.harness");
  const originalWing = geometries(redesigned, "wing.box");
  assert.ok(redesigned.updateHarness(0.75));
  assert.ok(!redesigned.updateHarness(0.75));
  assert.deepEqual(geometries(redesigned, "wing.box"), originalWing);
  assert.equal(geometries(redesigned, "furnishings")[0], geometries(baseline, "furnishings")[0]);
  for (const [index, geometry] of geometries(redesigned, "electrical.harness").entries()) {
    assert.notEqual(geometry, originalHarness[index]);
    assert.deepEqual(geometry.attributes, geometries(fresh, "electrical.harness")[index].attributes);
  }
});

test("A321: передняя вставка 4,27 м и задняя 2,67 м сохраняют нос, крыло и хвост", () => {
  useShapes(A321CEO);
  const L = A321CEO.fuselage.lengthM;
  near(fuselagePlugs(L).forwardM, 4.27);
  near(fuselagePlugs(L).aftM, 2.67);
  near(modelX(L, 5.07), 5.07);
  near(modelX(L, 17.71), 21.98);
  near(modelX(L, 37.57), 44.51);
  for (const x of [0, 5, 12, 18, 28, 36]) near(acX(L, modelX(L, x)), x);
  // При следующем выборе исходного A320 не остаётся передняя вставка A321.
  useShapes(A320CEO);
  near(modelX(37.57, 17.71), 17.71);
});

test("A319: сокращение фюзеляжа монотонно и не создаёт развёрнутых участков", () => {
  useShapes(A319CEO);
  const L = A319CEO.fuselage.lengthM;
  let previous = -Infinity;
  for (let x = 0; x <= 37.57; x += 0.025) {
    const mapped = modelX(L, x);
    assert.ok(mapped >= previous - 1e-10);
    previous = mapped;
  }
  for (const x of [0, 5, 12, 18, 28, 36]) near(acX(L, modelX(L, x)), x);
  near(modelX(L, 37.57), L);
});

test("A321 ceo/neo: четыре собственных проёма не растягиваются повторно и не перекрываются окнами", () => {
  for (const def of [A321CEO, A321NEO]) {
    useShapes(def);
    const openings = cabinOpenings(def);
    assert.equal(openings.length, 4);
    assert.ok(openings.every((d) => d.y1 - d.y0 > 1.8));
    for (const [i, center] of [5.02, 13.84, 24.79, 36.58].entries())
      near((openings[i].x0 + openings[i].x1) / 2, center, 0.12);
    near((cargoOpenings(def)[0].x0 + cargoOpenings(def)[0].x1) / 2, 8.16, 0.05);
    const windows = cabinWindows(def);
    assert.ok(windows.length > 40);
    for (const w of windows) assert.ok(openings.every((d) => w.x1 <= d.x0 - 0.08 || w.x0 >= d.x1 + 0.08));
  }
});

test("A321: дополнительное удлинение переносит проёмы, сохраняя ширину дверей", () => {
  useShapes(A321CEO);
  const before = cabinOpenings(A321CEO);
  const stretched = { ...A321CEO, fuselage: { ...A321CEO.fuselage, lengthM: A321CEO.fuselage.lengthM + 2 } };
  useShapes(stretched);
  const after = cabinOpenings(stretched);
  for (const [i, offset] of [0, 1, 1, 2].entries()) {
    near(after[i].x0 - before[i].x0, offset);
    near(after[i].x1 - after[i].x0, before[i].x1 - before[i].x0);
  }
});

test("757: реальные собранные меши имеют восемь точек касания основных шин и общий габарит из ACAP", () => {
  for (const def of [B757_RB211, B757_PW2037]) {
    const model = buildAircraft(def);
    model.root.updateMatrixWorld(true);
    assert.ok(!model.parts.has("wingtips"), "у исходного 757 не должно быть fence A320");
    model.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        for (const v of o.geometry.getAttribute("position").array) assert.ok(Number.isFinite(v), o.userData.partId);
      }
    });
    const box = new THREE.Box3().setFromObject(model.root);
    near(box.max.x, 47.32, 0.03);
    assert.ok(box.max.y - model.groundY >= 13.49 && box.max.y - model.groundY <= 13.74);
    const contacts = new Set<string>();
    const p = new THREE.Vector3();
    model.parts.get("gear.main")!.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const positions = o.geometry.getAttribute("position");
      for (let i = 0; i < positions.count; i++) {
        p.fromBufferAttribute(positions, i).applyMatrix4(o.matrixWorld);
        if (Math.abs(p.y - model.groundY) < 1e-5) contacts.add(`${p.x.toFixed(3)},${p.z.toFixed(3)}`);
      }
    });
    assert.equal(contacts.size, 8, [...contacts].join("; "));
    const axleX = [...new Set([...contacts].map((q) => +q.split(",")[0]))].sort((a, b) => a - b);
    assert.equal(axleX.length, 2);
    near(axleX[1] - axleX[0], 1.143, 0.002);
    near((axleX[1] + axleX[0]) / 2 - 5.89, 18.29, 0.002);
    model.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
});

test("757: первый проём зависит от борта, установка гондолы — от выбранного двигателя", () => {
  const rb = useShapes(B757_RB211);
  near(rb.nacelle.inletX, 16.84);
  const left = cabinOpenings(B757_RB211, -1)[0];
  const right = cabinOpenings(B757_RB211, 1)[0];
  near((left.x0 + left.x1) / 2, 5.05);
  near((right.x0 + right.x1) / 2, 4.78);
  assert.ok(left.x1 - left.x0 > right.x1 - right.x0);
  const pw = useShapes(B757_PW2037);
  near(pw.nacelle.inletX, 16.61);
  near(B757_RB211.engine.nacelleWidthM, 2.46);
  near(B757_PW2037.engine.nacelleWidthM, 2.69);
});
