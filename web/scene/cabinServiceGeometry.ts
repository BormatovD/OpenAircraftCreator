import type { BufferGeometry } from "three";
import type { DetailTone } from "./systemDetails.ts";

/** Coordinates are local to the module, with Z increasing away from the aisle. */
export interface CabinServicePiece {
  geometry: BufferGeometry;
  tone: DetailTone;
  feature?: string;
}
