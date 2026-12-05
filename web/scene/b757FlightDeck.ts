import * as THREE from "three";
import { b757CrewStations } from "./b757CrewStations.ts";
import { b757FlightInstruments } from "./b757FlightInstruments.ts";
import { cockpitWallPoint, facetedFlightDeckShell } from "./facetedFlightDeckShell.ts";
import { deckMeshes, deckSurface, type FlightDeck } from "./flightDeckMesh.ts";
import type { FuselageShape } from "./shapes.ts";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function overheadPanel(): THREE.BufferGeometry[] {
  const geometry: THREE.BufferGeometry[] = [];
  const pitch = .17;
  const place = (part: THREE.BufferGeometry, x: number, z: number, depth: number, tone: string) => {
    part.rotateZ(pitch).translate(x, .858 + (x - 2.71) * Math.tan(pitch) - depth, z);
    part.userData.tone = tone;
    geometry.push(part);
  };
  const box = (x: number, z: number, length: number, width: number, thickness: number, depth: number, tone: string) =>
    place(new THREE.BoxGeometry(length, thickness, width), x, z, depth, tone);

  box(2.77, 0, 1.019, .871, .043, 0, "cockpit757Trim");
  for (const x of [2.335, 2.462, 2.589, 2.716, 2.843]) {
    for (const z of [-.311, -.108, .108, .311]) {
      box(x, z, .118, .185, .006, .025, "cockpit757Panel");
      for (const offset of [-.054, 0, .054]) {
        box(x - .026, z + offset, .025, .023, .008, .030, "cockpit757Grip");
        box(x - .024, z + offset, .010, .015, .003, .035, "cockpitAmber");
        box(x + .018, z + offset, .011, .013, .023, .036, "cockpit757Beige");
      }
    }
  }
  for (const z of [-.26, -.113, .113, .26]) {
    place(new THREE.CylinderGeometry(.022, .018, .019, 12), 2.78, z, .043, "cockpit757Beige");
  }
  for (const z of [-.046, .046]) box(2.44, z, .038, .028, .016, .038, "cockpitRed");

  // Rear rows of circuit breakers are recessed above the crew rather than under the forward windshield.
  for (const center of [-.268, 0, .268]) {
    box(3.095, center, .319, .244, .006, .026, "cockpit757Grip");
    for (const x of [2.974, 3.029, 3.084, 3.139, 3.194, 3.224]) {
      for (const offset of [-.072, -.036, 0, .036, .072]) {
        place(new THREE.CylinderGeometry(.006, .007, .009, 7), x, center + offset, .034, "cockpit757Trim");
      }
    }
  }
  return geometry;
}

function sideConsoles(fuselage: FuselageShape): THREE.BufferGeometry[] {
  const geometry: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const p = (x: number, y: number, inset: number) => cockpitWallPoint(fuselage, x, y, side, inset);
    const [a, b, c, d] = [p(2.35, -.142, .071), p(3.42, -.162, .086),
      p(3.43, -.166, .251), p(2.45, -.145, .214)];
    geometry.push(deckSurface([a, b, c, d], "cockpit757Beige"));
    geometry.push(deckSurface([d, c, c.clone().add(v(0, -.125, side * .035)),
      d.clone().add(v(0, -.108, side * .034))], "cockpit757Trim"));

    const base = p(2.595, -.124, .161);
    const mount = new THREE.CylinderGeometry(.038, .045, .012, 16).translate(...base.toArray());
    mount.userData.tone = "cockpit757Trim";
    const points = [v(-.025, 0, 0), v(-.058, .026, -.018 * side), v(-.028, .059, -.043 * side),
      v(.023, .069, -.051 * side), v(.065, .035, -.051 * side), v(.032, .018, -.051 * side)];
    const grip = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(point => point.add(base))),
      18, .012, 8, false);
    grip.userData.tone = "cockpit757Grip";
    geometry.push(mount, grip);
  }
  return geometry;
}

export function b757FlightDeck(fuselage: FuselageShape): FlightDeck {
  const { frames, liner, floor } = facetedFlightDeckShell(fuselage, {
    floorY: -.72, aftX: 3.78, aftTopY: .89, aftSillY: .17,
    centerCoaming: [1.812, .035], outboardCoaming: [2.079, .032, 1.086],
    frame: "cockpit757Beige", trim: "cockpit757Grip", wall: "cockpit757Panel", floor: "cockpit757Floor",
  });
  const { seats, yokes, pedestal } = b757CrewStations();
  return {
    captainView: { eye: v(3.30, .405, .665), direction: v(-1, -.335, -.340) },
    geometry: [
      ...deckMeshes("panel", b757FlightInstruments()),
      ...deckMeshes("seats", seats),
      ...deckMeshes("yokes", yokes),
      ...deckMeshes("pedestal", pedestal),
      ...deckMeshes("floor", floor),
      ...deckMeshes("windowFrame", frames),
      ...deckMeshes("liner", [...liner, ...sideConsoles(fuselage), ...overheadPanel()]),
    ],
  };
}
