import { TU214_ENTRY_X } from "./tu214Cabin.ts";
import * as THREE from "three";
import { cockpitWallPoint, facetedFlightDeckShell } from "./facetedFlightDeckShell.ts";
import { deckMeshes, deckSurface, type FlightDeck } from "./flightDeckMesh.ts";
import { cockpitHullFacets, type FuselageShape } from "./shapes.ts";
import { tu214CockpitSeat, tu214CrewStations } from "./tu214CrewStations.ts";
import { tu214EngineerStation } from "./tu214EngineerStation.ts";
import { tu214FlightInstruments } from "./tu214FlightInstruments.ts";

const FLOOR_Y = -.48;
const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function overheadPanel(): THREE.BufferGeometry[] {
  const geometry: THREE.BufferGeometry[] = [];
  const pitch = .088;
  const place = (part: THREE.BufferGeometry, x: number, z: number, drop: number, tone: string) => {
    part.rotateZ(pitch).translate(x, 1.264 + (x - 3.06) * Math.tan(pitch) - drop, z);
    part.userData.tone = tone;
    geometry.push(part);
  };
  const tile = (x: number, z: number, length: number, width: number, depth: number, drop: number, tone: string) =>
    place(new THREE.BoxGeometry(length, depth, width), x, z, drop, tone);

  tile(3.045, 0, 1.157, .804, .048, 0, "cockpitTuTrim");
  for (const x of [2.558, 2.712, 2.866, 3.02, 3.174, 3.328, 3.482]) {
    for (const z of [-.287, -.094, .094, .287]) {
      tile(x, z, .143, .170, .008, .028, "cockpitTuPanel");
      for (const dz of [-.051, 0, .051]) {
        tile(x - .034, z + dz, .025, .030, .006, .034, "cockpitTuGrip");
        tile(x - .036, z + dz, .013, .020, .004, .039, dz === 0 ? "cockpitGreen" : "cockpitAmber");
        tile(x + .012, z + dz, .014, .014, .018, .039, "cockpitTuGrip");
        tile(x + .013, z + dz, .009, .011, .005, .051, "cockpitTuCream");
        tile(x + .038, z + dz, .003, .021, .002, .035, "cockpitMark");
      }
    }
  }
  for (const z of [-.262, -.126, .126, .262]) {
    place(new THREE.CylinderGeometry(.021, .026, .022, 12), 2.64, z, .047, "cockpitTuGrip");
  }
  for (const z of [-.048, .048]) tile(3.306, z, .035, .026, .018, .047, "cockpitRed");
  return geometry;
}

/** Recessed port and starboard switch banks below the sliding side windows. */
function pilotSideConsoles(fuselage: FuselageShape): THREE.BufferGeometry[] {
  const geometry: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const surface = (x: number, inset: number, rise = 0) =>
      cockpitWallPoint(fuselage, x, .194 - .248 * (x - 2.42) + rise, side, inset);
    const tile = (x: number, inset: number, length: number, width: number, rise: number, tone: string) =>
      deckSurface([
        surface(x - length / 2, inset - width / 2, rise), surface(x + length / 2, inset - width / 2, rise),
        surface(x + length / 2, inset + width / 2, rise), surface(x - length / 2, inset + width / 2, rise),
      ], tone);
    const fore = 2.41, aft = side < 0 ? 3.04 : 3.45;
    const front = surface(fore, .292), rear = surface(aft, .358);
    geometry.push(deckSurface([surface(fore, .075), surface(aft, .076), rear, front], "cockpitTuPanel"));
    geometry.push(deckSurface([front, rear, cockpitWallPoint(fuselage, aft, FLOOR_Y, side, .226),
      cockpitWallPoint(fuselage, fore, FLOOR_Y, side, .19)], "cockpitTuTrim"));

    for (const x of [2.56, 2.83, 3.147]) {
      if (x + .109 > aft) continue;
      geometry.push(tile(x, .186, .218, .156, .007, "cockpitTuTrim"));
      for (const [j, inset] of [.143, .182, .221].entries()) {
        geometry.push(tile(x - .045, inset, .022, .028, .009, j === 0 ? "cockpitAmber" : "cockpitTuGrip"));
        geometry.push(tile(x - .006, inset, .003, .022, .010, "cockpitMark"));
        const knob = new THREE.CylinderGeometry(.011, .014, .015, 10)
          .rotateZ(-.243).translate(...surface(x + .044, inset, .018).toArray());
        knob.userData.tone = "cockpitTuGrip";
        geometry.push(knob);
      }
    }
  }
  return geometry;
}

export function tu214FlightDeck(fuselage: FuselageShape): FlightDeck {
  const { frames, liner, floor } = facetedFlightDeckShell(fuselage, {
    floorY: FLOOR_Y, aftX: TU214_ENTRY_X, aftTopY: 1.381, aftSillY: .445,
    centerCoaming: [1.961, .420], outboardCoaming: [2.26, .374, 1.086],
    frame: "cockpitTuLiner", trim: "cockpitTuGrip", wall: "cockpitTuPanel", floor: "cockpitTuFloor",
  });
  const [base, top] = cockpitHullFacets(fuselage)[0].polygon;
  frames.push(deckSurface([
    point(base[0] + .061, base[1], -.089), point(top[0] + .066, top[1], -.047),
    point(top[0] + .066, top[1], .047), point(base[0] + .061, base[1], .089),
  ], "cockpitTuGrip"));

  const { seats, yokes, pedestal } = tu214CrewStations();
  return {
    captainView: { eye: point(3.42, .785, .715), direction: point(-1, -.407, -.294) },
    geometry: [
      ...deckMeshes("panel", tu214FlightInstruments()),
      ...deckMeshes("seats", seats),
      ...deckMeshes("yokes", yokes),
      ...deckMeshes("pedestal", [...pedestal, ...pilotSideConsoles(fuselage)]),
      ...deckMeshes("engineer", tu214EngineerStation().map(g => g.translate(-.44, 0, .03))),
      ...deckMeshes("engineerSeat", tu214CockpitSeat(0, 0).map(g => g.rotateY(-Math.PI / 2).translate(3.71, 0, -.045))),
      ...deckMeshes("floor", floor),
      ...deckMeshes("windowFrame", frames),
      ...deckMeshes("liner", [...liner, ...overheadPanel()]),
    ],
  };
}
