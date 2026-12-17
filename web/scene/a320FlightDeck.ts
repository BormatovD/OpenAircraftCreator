import * as THREE from "three";
import { a320DeckLiner, a320DeckOverhead } from "./a320DeckLiner.ts";
import { a320NeoPanel } from "./a320NeoPanel.ts";
import { a320FlightDisplays } from "./a320FlightDisplays.ts";
import { a320FlightDeckStations } from "./a320FlightDeckStations.ts";
import { a320CenterPedestal } from "./a320CenterPedestal.ts";
import { fuselageHalfWidthAt, type FuselageShape } from "./shapes.ts";
import { deckSurface as surface, deckMeshes, type FlightDeck } from "./flightDeckMesh.ts";

const FLOOR_Y = -.52;
const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Recessed frames and interior lining for the cutaway. The outer nose keeps its own glazing. */
function flightDeckWindows(fuselage: FuselageShape) {
  const frames: THREE.BufferGeometry[] = [];
  const liner: THREE.BufferGeometry[] = [];
  const frontFrame = [point(1.43, .408, 0), point(1.95, .967, 0)];
  const roofAft = point(3.49, 1.24, 0);

  for (const side of [-1, 1]) {
    const edge = (x: number, y: number) => point(x, y, side * (fuselageHalfWidthAt(fuselage, x, y) - .07));
    const posts = [
      frontFrame,
      [edge(1.90, .391), edge(2.23, .924)],
      [edge(2.655, .297), edge(2.655, .913)],
      [edge(3.27, .297), edge(3.26, .879)],
      [edge(3.49, .297), edge(3.49, .96)],
    ];
    for (let pane = 0; pane < posts.length - 1; pane++) {
      const [lowerA, upperA] = posts[pane];
      const [lowerB, upperB] = posts[pane + 1];
      const outline = [lowerA, lowerB, upperB, upperA] as const;
      if (pane === 3) {
        liner.push(surface(outline, "cockpitSlate"));
      } else {
        const sample = (u: number, v: number) => lowerA.clone().lerp(lowerB, u)
          .lerp(upperA.clone().lerp(upperB, u), v);
        const aperture = [sample(.07, .11), sample(.94, .10), sample(.91, .88), sample(.075, .89)] as const;
        const rim = pane === 0 ? frames : liner;
        for (let i = 0; i < outline.length; i++) {
          const next = (i + 1) % outline.length;
          rim.push(surface([outline[i], outline[next], aperture[next], aperture[i]], "cockpitTrim"));
        }
        liner.push(surface(aperture, "cockpitGlass"));
      }

      const skirt = (p: THREE.Vector3) => point(p.x, FLOOR_Y, p.z);
      liner.push(surface([skirt(lowerA), skirt(lowerB), lowerB, lowerA], "cockpitSlate"));
      const ceiling = (p: THREE.Vector3) => point(p.x, p.y + .025, 0);
      const roofStart = pane === 0 ? point(upperA.x - .025, upperA.y, 0) : ceiling(upperA);
      const roofEnd = pane === posts.length - 2 ? roofAft : ceiling(upperB);
      liner.push(surface([upperA, upperB, roofEnd, roofStart], "cockpitHeadliner"));
    }
  }
  // The three-point eye datum on the central windscreen post is visible in the reference photos.
  const datum = new THREE.BoxGeometry(.045, .052, .111).translate(1.773, .675, 0);
  datum.userData.tone = "cockpitGrip";
  frames.push(datum);
  for (const z of [-.034, 0, .034]) {
    const dot = new THREE.SphereGeometry(.010, 8, 6).translate(1.801, .675, z);
    dot.userData.tone = z === 0 ? "cockpitRed" : "cockpitMark";
    frames.push(dot);
  }
  return { frames, liner };
}

export function a320FlightDeck(fuselage: FuselageShape, neo = false): FlightDeck {
  if (neo) {
    const { seats, sidesticks } = a320FlightDeckStations();
    const { frames, liner, floor } = a320DeckLiner(fuselage);
    return {
      captainView: { eye: point(3.28, .665, .73), direction: point(-1, -.26, -.20) },
      geometry: [
        ...deckMeshes("panel", a320NeoPanel()),
        ...deckMeshes("seats", seats),
        ...deckMeshes("sidesticks", sidesticks),
        ...deckMeshes("pedestal", a320CenterPedestal(true)),
        ...deckMeshes("floor", floor),
        ...deckMeshes("windowFrame", frames),
        ...deckMeshes("liner", [...liner, ...a320DeckOverhead()]),
      ],
    };
  }
  const { seats, sidesticks } = a320FlightDeckStations();
  const { frames, liner } = flightDeckWindows(fuselage);
  const frontFloor = fuselageHalfWidthAt(fuselage, 1.43, FLOOR_Y) - .095;
  const aftFloor = fuselageHalfWidthAt(fuselage, 3.49, FLOOR_Y) - .095;
  const floor = surface([
    point(1.43, FLOOR_Y, -frontFloor),
    point(3.49, FLOOR_Y, -aftFloor),
    point(3.49, FLOOR_Y, aftFloor),
    point(1.43, FLOOR_Y, frontFloor),
  ], "cockpitFloor");
  return {
    // In scene coordinates the port seat is on +Z when facing the nose (−X).
    captainView: { eye: point(3.28, .672, .73), direction: point(-1, -.44, -.18) },
    geometry: [
      ...deckMeshes("panel", a320FlightDisplays()),
      ...deckMeshes("seats", seats),
      ...deckMeshes("sidesticks", sidesticks),
      ...deckMeshes("pedestal", a320CenterPedestal()),
      ...deckMeshes("floor", [floor]),
      ...deckMeshes("windowFrame", frames),
      ...deckMeshes("liner", liner),
    ],
  };
}
