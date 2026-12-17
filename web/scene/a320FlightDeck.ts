import * as THREE from "three";
import { a320DeckLiner, a320DeckOverhead } from "./a320DeckLiner.ts";
import { a320NeoPanel } from "./a320NeoPanel.ts";
import { a320FlightDisplays } from "./a320FlightDisplays.ts";
import { a320FlightDeckStations } from "./a320FlightDeckStations.ts";
import { a320CenterPedestal } from "./a320CenterPedestal.ts";
import type { FuselageShape } from "./shapes.ts";
import { deckMeshes, type FlightDeck } from "./flightDeckMesh.ts";

const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function a320FlightDeck(fuselage: FuselageShape, neo = false, include251NOverhead = neo): FlightDeck {
  const { seats, sidesticks } = a320FlightDeckStations();
  const { frames, liner, floor } = a320DeckLiner(fuselage);
  return {
    // In scene coordinates the port seat is on +Z when facing the nose (−X).
    captainView: neo
      ? { eye: point(3.28, .665, .73), direction: point(-1, -.26, -.20) }
      : { eye: point(3.28, .672, .73), direction: point(-1, -.44, -.18) },
    geometry: [
      ...deckMeshes("panel", neo ? a320NeoPanel() : a320FlightDisplays()),
      ...deckMeshes("seats", seats),
      ...deckMeshes("sidesticks", sidesticks),
      ...deckMeshes("pedestal", a320CenterPedestal(neo)),
      ...deckMeshes("floor", floor),
      ...deckMeshes("windowFrame", frames),
      ...deckMeshes("liner", [...liner, ...(include251NOverhead ? a320DeckOverhead() : [])]),
    ],
  };
}
