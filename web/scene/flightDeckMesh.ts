import * as THREE from "three";
import { compactDetails } from "./systemDetails.ts";

type Surface = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
type DeckRole = "panel" | "seats" | "sidesticks" | "yokes" | "pedestal" | "engineer" | "engineerSeat"
  | "floor" | "windowFrame" | "liner";

export interface CaptainView {
  eye: THREE.Vector3;
  direction: THREE.Vector3;
}

export interface FlightDeck {
  captainView: CaptainView;
  geometry: THREE.BufferGeometry[];
}

export function deckSurface(corners: Surface, tone: string): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners.flatMap(p => p.toArray()), 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  geometry.userData.tone = tone;
  return geometry;
}

export function deckMeshes(role: DeckRole, geometry: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const merged = compactDetails(geometry, true);
  for (const piece of merged) piece.userData.cockpitRole = role;
  return merged;
}
