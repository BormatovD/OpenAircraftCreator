import * as THREE from "three";
import type { AircraftDefinition } from "../../src/definition.ts";
import type { ShapeSet } from "./shapeSet.ts";
import { fuselageHalfWidthAt, fuselageSection, type FuselageShape } from "./shapes.ts";

type Station = (u: number) => number;
export interface FleetTailProfile {
  le: Station;
  te: Station;
  hinge: Station;
  thicknessCrown?: Station;
  sectionChord?: Station;
  at: (u: number, x: number, halfThickness?: number) => THREE.Vector3;
  thickness: number;
  first: number;
  last: number;
  stations: number[];
  trim?: THREE.Vector3;
}

const { lerp, degToRad, clamp } = THREE.MathUtils;
const lineAt = (line: { slope: number; x0: number }, station: number) => line.x0 + line.slope * station;
const straight = (start: number, end: number, a: number, b: number) =>
  (u: number) => lerp(start, end, (u - a) / (b - a));

export function horizontalTailProfile(def: AircraftDefinition, shapes: ShapeSet, f: FuselageShape, side: 1 | -1): FleetTailProfile {
  const shape = shapes.htail;
  const { spanM, areaM2, thicknessPct } = def.htail;
  const span = spanM / 2;
  const dihedral = degToRad(shape.dihedralDeg);
  const x = shape.le.x0 + f.lengthM - shapes.baseLengthM;
  const rootReference = shape.te.x0 - shape.le.x0;
  const tipReference = lineAt(shape.te, shape.tipZ) - lineAt(shape.le, shape.tipZ);
  const chordScale = areaM2 / (span * (rootReference + tipReference));
  // Boeing 737 Classic ACAP 2.2.3 distinguishes the 32.18 m body from
  // the 33.40 m overall envelope. Fit the aft tip, keeping the root on
  // the tail cone and preserving the stabilizer area and local chords.
  const sweep=def.id==="b737-300" ? (f.lengthM+1.22-x-tipReference*chordScale)/span : shape.le.slope;
  const le = (u: number) => x + sweep * span * u;
  const te = (u: number) => le(u) + lerp(rootReference, tipReference, u) * chordScale;
  const root = fuselageSection(f, x + rootReference * chordScale / 2).cy + .10;
  const at = (u: number, stationX: number, h = 0) => new THREE.Vector3(
    stationX, root + span * u * Math.tan(dihedral) + h * Math.cos(dihedral),
    side * (span * u - h * Math.sin(dihedral)),
  );

  // Chordwise locations are fitted to the generic control layout. Keep the
  // elevator inboard end beyond the adjacent fuselage skin.
  const hinge = (u: number) => lerp(le(u), te(u), .67);
  let first = .15;
  for (; first < .55; first += .01) {
    const z = Math.abs(at(first, 0).z);
    const y = at(first, 0).y;
    const width = Math.max(...[hinge(first), lerp(hinge(first), te(first), .5), te(first)]
      .map(station => fuselageHalfWidthAt(f, station, y)));
    if (z > width + .20) break;
  }
  return {
    le, te, hinge, at, first, last: .97, thickness: thicknessPct / 100, stations: [],
    trim: new THREE.Vector3(x + rootReference * chordScale * .46, root, 0),
  };
}

export function verticalTailProfile(def: AircraftDefinition, shapes: ShapeSet, f: FuselageShape) {
  const shape = shapes.vtail, table = shape.table;
  const dx = f.lengthM - shapes.baseLengthM;
  const teLine = (y: number) => lineAt(shape.te, y);
  const leLine = (y: number) => lineAt(shape.le, y);
  const tabAt = (values: number[], y: number) => {
    const index = table.y.findIndex(station => station >= y);
    if (index === 0) return values[0];
    if (index < 0) return values[values.length - 1];
    return lerp(values[index - 1], values[index], (y - table.y[index - 1]) / (table.y[index] - table.y[index - 1]));
  };
  const lowerLead = tabAt(table.le, shape.leY0);
  const lowerSweep = (tabAt(table.le, shape.leY0 + .10) - lowerLead) / .10;
  const leRaw = (y: number) => y < shape.leY0 ? lowerLead + (y - shape.leY0) * lowerSweep : tabAt(table.le, y);
  const teRaw = (y: number) => y < table.y[0] ? table.te[0] + shape.te.slope * (y - table.y[0]) : tabAt(table.te, y);
  const hullTop = (x: number) => {
    const { cy, hh } = fuselageSection(f, x);
    return cy + hh;
  };
  let root = 3;
  for (let x = shape.filletX + .5; x <= teRaw(1.7); x += .25) {
    root = Math.min(root, hullTop(x + dx) - .05);
  }
  const spanScale = def.vtail.spanM / shape.refSpanM;
  const chordScale = def.vtail.areaM2 / (shape.refAreaM2 * spanScale);
  const height = shape.tipY - root;
  const yOf = (u: number) => root + u * height;
  const le = (u: number) => leRaw(root) + dx + (leRaw(yOf(u)) - leRaw(root)) * spanScale;
  const te = (u: number) => le(u) + (teRaw(yOf(u)) - leRaw(yOf(u))) * chordScale;
  const sectionChord = (u: number) => (teLine(yOf(u)) - leLine(yOf(u))) * chordScale;
  const thicknessCrown = (u: number) => le(u) + (leLine(yOf(u)) - leRaw(yOf(u))) * chordScale + .30 * sectionChord(u);
  const at = (u: number, stationX: number, h = 0) => new THREE.Vector3(stationX, root + height * spanScale * u, -h);
  const hingeReference = (u: number) => {
    const y = yOf(u);
    const hinge = lerp(leLine(y), teLine(y), .68);
    return le(u) + clamp((hinge - leRaw(y)) / (teRaw(y) - leRaw(y)), .40, .80) * (te(u) - le(u));
  };
  const first = clamp((hullTop(te(.10) - .35) + .25 - root) / (height * spanScale), .06, .42);
  // Avoid the tip cap and keep the hinge ahead of the rounded trailing edge.
  const last = shapes.id === "b757" ? .90 : .94;
  const hinge = straight(hingeReference(first), hingeReference(last), first, last);
  const profile: FleetTailProfile = {
    le, te, hinge, at, first, last, thicknessCrown, sectionChord, thickness: def.vtail.thicknessPct / 100,
    stations: table.y.map(y => (y - root) / height),
  };
  const finXY = (u: number, v: number): [number, number] => [lerp(leRaw(yOf(u)), teRaw(yOf(u)), v), yOf(u)];
  return { profile, finXY };
}
