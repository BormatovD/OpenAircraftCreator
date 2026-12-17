import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AircraftDefinition } from "../../src/definition.ts";
import { drawingSide, cabinOpenings, cabinPanes } from "./features.ts";
import type { PassengerCabinLayout, PassengerCabinSpec } from "./passengerCabin.ts";
import { type Feature } from "./shapeSet.ts";
import { fuselageHalfWidthAt, fuselageSection } from "./shapes.ts";
import type { CabinPrint } from "./neoCabinPrint.ts";
import type { DetailTone } from "./systemDetails.ts";

type Side = -1 | 1;
type Point = [x: number, y: number, z: number];
type Section = [y: number, z: number];
type Role = "liner" | "panes" | "ceiling" | "overheadBins" | "serviceStrip" | "lighting" | "cabinTrim";
type BuildPiece = (geometry: THREE.BufferGeometry, role: Role, tone: DetailTone, side?: Side | 0) => void;
const SIDES = [-1, 1] as const;
const PORT_CORNERS = 40;
const PANEL_EDGE = Array.from({ length: PORT_CORNERS / 4 + 1 }, (_, i) =>
  Math.tan((i * 2 * Math.PI) / PORT_CORNERS - Math.PI / 4));
const lerp = THREE.MathUtils.lerp;

// Matched contours let the lining turn into a smooth, physical window recess.
function outline(x: number, y: number, rx: number, ry: number, roundness: number,
  depth: (x: number, y: number) => number): Point[] {
  return Array.from({ length: PORT_CORNERS }, (_, i) => {
    const angle = 2 * Math.PI * i / PORT_CORNERS;
    const c = Math.cos(angle), s = Math.sin(angle);
    const squareRadius = 1 / Math.max(Math.abs(c), Math.abs(s));
    const cornerRadius = 1 / (c ** 4 + s ** 4) ** .25;
    const r = lerp(squareRadius, cornerRadius, roundness);
    const px = x + rx * r * c, py = y + ry * r * s;
    return [px, py, depth(px, py)];
  });
}

function mesh(points: Point[], indices: number[], reverse = false): THREE.BufferGeometry {
  if (reverse) for (let i = 0; i < indices.length; i += 3) {
    [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(points.flatMap(([x, y, z]) => [x, y + z * .15]), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function rings(contours: Point[][], side: Side): THREE.BufferGeometry {
  const indices: number[] = [];
  const n = contours[0].length;
  for (let ring = 1; ring < contours.length; ring++) for (let j = 0; j < n; j++) {
    const a = (ring - 1) * n + j, b = (ring - 1) * n + (j + 1) % n;
    indices.push(a, b, a + n, b, b + n, a + n);
  }
  return mesh(contours.flat(), indices, side === 1);
}

function loft(stations: number[], samples: number, point: (x: number, k: number) => Point,
  reverse = false): THREE.BufferGeometry {
  const points = stations.flatMap(x => Array.from({ length: samples }, (_, k) => point(x, k)));
  const indices: number[] = [];
  for (let i = 1; i < stations.length; i++) for (let j = 1; j < samples; j++) {
    const a = (i - 1) * samples + j - 1, b = a + samples;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return mesh(points, indices, reverse);
}

function stations(x0: number, x1: number, maximumStep = .24): number[] {
  const count = Math.max(1, Math.ceil((x1 - x0) / maximumStep));
  return Array.from({ length: count + 1 }, (_, i) => lerp(x0, x1, i / count));
}

function moulding(x: number, y: number, z: number, segments: number, radius: number): THREE.BufferGeometry {
  const rounded = new RoundedBoxGeometry(x, y, z, segments, radius);
  const indexed = mergeVertices(rounded);
  rounded.dispose();
  return indexed;
}

function profileCap(points: Point[], positiveX: boolean): THREE.BufferGeometry {
  const section = points.map(([, y, z]) => new THREE.Vector2(y, z));
  return mesh(points, THREE.ShapeUtils.triangulateShape(section, []).flat(), !positiveX);
}

export function buildCabinLiner(def: AircraftDefinition, spec: PassengerCabinSpec,
  layout: PassengerCabinLayout, add: BuildPiece, print: CabinPrint): void {
  const f = def.fuselage, floor = spec.floorY, start = spec.floorStartX, end = spec.floorEndX;
  const reference = def.id === "a320neo";
  const panesBySide = SIDES.map(side => cabinPanes(def, side)
    .filter(port => port.x0 > start + .16 && port.x1 < end - .16));
  const ports = panesBySide.flat();
  const lower = Math.min(floor + .84, ...ports.map(port => port.y0 - .082));
  const upper = Math.max(floor + 1.59, ...ports.map(port => port.y1 + .082));
  const shoulder = Math.max(floor + 1.79, upper + .095);
  const skinCache = new Map<number, Map<number, number>>();
  const skin = (x: number, y: number) => {
    let heights = skinCache.get(x);
    if (!heights) { heights = new Map(); skinCache.set(x, heights); }
    let width = heights.get(y);
    if (width === undefined) { width = fuselageHalfWidthAt(f, x, y); heights.set(y, width); }
    return width;
  };
  const sidewall = (x: number, y: number) => skin(x, y) - .051 - .086 * THREE.MathUtils.smoothstep(y, floor + .64, floor + 1.20);
  const cross = (x: number, y: number, z: number, side: Side): Point => {
    const section = fuselageSection(f, x);
    y = Math.min(y, section.cy + section.hh - .052);
    return [x, y, side * Math.max(0, Math.min(z, skin(x, y) - .051))];
  };
  const wallContour = (side: Side, axial: number[], heights: number[]) =>
    loft(axial, heights.length, (x, k) => cross(x, heights[k], sidewall(x, heights[k]), side), side === 1);
  const heightFractions = PANEL_EDGE.map(edge => (edge + 1) / 2);
  const heightsBelowPorts = stations(floor - .004, lower, .07);
  const heightsAtPorts = heightFractions.map(t => lerp(lower, upper, t));
  const heightsAbovePorts = stations(upper, shoulder, .044);
  const roof: Section[] = [
    [floor + 2.25, 0], [floor + 2.243, .29], [floor + 2.225, .53],
    [floor + 2.193, .72], [floor + 2.154, .84], [floor + 2.108, .93],
    [floor + 2.055, 1.01], [floor + 1.993, 1.13], [floor + 1.90, 1.23], [shoulder, Infinity],
  ];
  // In the vestibules the side of the ceiling rises above the header.
  // Keep the sidewall continuous into the reveal, including its swept aft edge.
  const entriesBySide = SIDES.map(side => cabinOpenings(def, drawingSide(side)).filter(d => d.kind === "door"));
  const roofScale = reference ? 1 : f.widthM / 3.95;
  const ceiling = (x: number, k: number, side: Side): Point => {
    const [y, nominalZ] = roof[k];
    const z = nominalZ * roofScale;
    const entries = entriesBySide[side === 1 ? 1 : 0];
    if (k >= 3 && k <= 8) for (const d of entries) {
      const t = 1 - THREE.MathUtils.smoothstep(Math.max(d.x0 - x, x - d.x1), .07, .33);
      if (!t) continue;
      const top = d.y1 + .046;
      const level = k < 6 ? Math.max(y, top + .008 * (6 - k)) : lerp(top, shoulder, (k - 6) / 3);
      const blend = lerp(y, level, t);
      const edge = k < 6 ? Math.min(z, sidewall(x, blend) - .025) : sidewall(x, blend);
      return cross(x, blend, lerp(z, edge, t), side);
    }
    return cross(x, y, k === roof.length - 1 ? sidewall(x, y) : z, side);
  };

  for (const side of SIDES) {
    const windows = panesBySide[side === 1 ? 1 : 0];
    const entries = entriesBySide[side === 1 ? 1 : 0];
    const wallStations: number[] = [start];
    const fillBand = (a: number, b: number) => {
      if (b - a < 1e-6) return;
      const axial = stations(a, b);
      add(wallContour(side, axial, heightsAtPorts), "liner", "detailPanel");
      wallStations.push(...axial.slice(1));
    };
    let x = start;
    for (const [i, port] of windows.entries()) {
      const center = (port.x0 + port.x1) / 2;
      const previous = windows[i - 1], next = windows[i + 1];
      const a = Math.max(start, center - .34, previous ? (previous.x1 + port.x0) / 2 : start);
      const b = Math.min(end, center + .34, next ? (port.x1 + next.x0) / 2 : end);
      fillBand(x, a);
      installPort(port, a, b, side);
      wallStations.push(...heightFractions.slice(1).map(t => lerp(a, b, t)));
      x = b;
    }
    fillBand(x, end);
    add(wallContour(side, wallStations, heightsBelowPorts), "liner", "detailPanel");
    add(wallContour(side, wallStations, heightsAbovePorts), "liner", "detailPanel");
    for (const d of entries) for (const x of [d.x0 - .07, d.x1 + .07]) {
      if (x > start && x < end && !wallStations.includes(x)) wallStations.push(x);
    }
    wallStations.sort((a, b) => a - b);

    add(loft(wallStations, roof.length, (x, k) => ceiling(x, k, side), side === -1), "ceiling", "detailPanel");
    // Sink the lens into a shallow curved cove along the inside edge of the bin.
    const cove = (x: number, fraction: number, inset: number): Point => {
      const p = ceiling(x, 2, side), q = ceiling(x, 3, side);
      return [x, lerp(p[1], q[1], fraction) - inset, lerp(p[2], q[2], fraction)];
    };
    const coveEdges = [[.25, 0], [.36, .014], [.46, .017], [.84, .017], [.93, .009], [1, 0]] as const;
    add(loft(wallStations, coveEdges.length, (x, k) => {
      const [fraction, inset] = coveEdges[k];
      return cove(x, fraction, inset);
    }, side === -1), "ceiling", "detailPanel");
    add(loft(wallStations, 2, (x, k) => cove(x, k ? .83 : .47, .018), side === -1), "lighting", "detailElectrical");
    add(loft(wallStations, 2, (x, k) => {
      const y = floor + (k === 0 ? .022 : .065);
      return cross(x, y, sidewall(x, y) - .004, side);
    }, side === 1), "liner", "detailSteel");
    for (let x = start + 1.88; x < end - .09; x += 1.88) {
      add(loft([x - .002, x + .002], 5, (station, k) => {
        const p = ceiling(station, k, side);
        p[1] -= .002;
        return p;
      }, side === -1), "ceiling", "detailSteel");
    }
  }

  function installPort(port: Feature, a: number, b: number, side: Side) {
    const center = (port.x0 + port.x1) / 2, height = (port.y0 + port.y1) / 2;
    const halfWidth = (port.x1 - port.x0) / 2, halfHeight = (port.y1 - port.y0) / 2;
    const surface = (x: number, y: number) => side * sidewall(x, y);
    const mouth = (x: number, y: number) => side * (sidewall(x, y) - .012);
    const lens = (x: number, y: number) => side * (skin(x, y) - .052);
    const tile = outline((a + b) / 2, (lower + upper) / 2, (b - a) / 2, (upper - lower) / 2, 0, surface);
    const surround = outline(center, height, halfWidth + .092, halfHeight + .075, .82, surface);
    const lip = outline(center, height, halfWidth + .070, halfHeight + .060, .96, mouth);
    const cove = outline(center, height, halfWidth + .044, halfHeight + .038, 1, (x, y) =>
      lerp(mouth(x, y), lens(x, y), .40));
    const aperture = outline(center, height, halfWidth + .004, halfHeight + .003, 1, lens);
    const seal = outline(center, height, halfWidth - .002, halfHeight - .003, 1, lens);
    add(rings([tile, surround, lip, cove, aperture], side), "liner", "detailPanel");
    add(rings([aperture, seal], side), "cabinTrim", "detailSteel");
    const shadeGrip = moulding(.075, .013, .018, 2, .005);
    shadeGrip.translate(center, height + halfHeight + .012, lens(center, height + halfHeight) - side * .024);
    add(shadeGrip, "liner", "detailSteel");
    const centerPoint: Point = [center, height, lens(center, height) + side * .001];
    const triangles = seal.flatMap((_, i) => [seal.length, i, (i + 1) % seal.length]);
    add(mesh([...seal, centerPoint], triangles, side === 1), "panes", "detailAir");
  }

  // Close the vestibules with bulkheads and flush doors.
  for (const [x, facing] of [[start + .025, 1], [end - .025, -1]] as const) {
    print.sign(x + facing * .01, floor, facing);
    const half = roof.map((_, k) => ceiling(x, k, 1));
    // Extend the edge slightly behind the curved lining so no sliver of sky
    // is visible between the vestibule and the upholstered sidewalls.
    for (const y of stations(floor - .004, shoulder, .045).reverse()) {
      half.push(cross(x, y, Infinity, 1));
    }
    const negative = half.slice(1).reverse().map(([px, y, z]): Point => [px, y, -z]);
    const cap = [...half, ...negative];
    add(profileCap(cap, facing === 1), "liner", "detailPanel");
    const column = moulding(.031, 1.93, .69, 2, .012);
    column.translate(x + facing * .018, floor + .985, 0);
    add(column, "cabinTrim", "detailSteel");
    const door = moulding(.033, 1.89, .653, 2, .013);
    door.translate(x + facing * .029, floor + .985, 0);
    add(door, "liner", "detailPanel");
    const handle = moulding(.025, .04, .125, 2, .01);
    handle.translate(x + facing * .055, floor + 1.02, .19);
    add(handle, "cabinTrim", "detailDark");
  }

  if (!spec.overheadBin || !layout.rows.length) return;
  const binSpec = spec.overheadBin;
  // Preserve the reference moulding on the A320neo. Fit the cross-section and
  // its fixtures to the other layouts' bin envelope.
  const binZ = (z: number) => reference ? z : lerp(binSpec.innerZ, binSpec.outerZ, (z - .73) / .745);
  const binY = (y: number) => floor + (reference ? y : binSpec.bottomY - floor
    + (y - 1.585) / .602 * (binSpec.topY - binSpec.bottomY));
  const rowStart = layout.rows[0].x0, rowEnd = layout.rows.at(-1)!.x1;
  const exclusions = [...layout.doorZones, ...layout.modules].sort((a, b) => a.x0 - b.x0);
  for (const side of SIDES) {
    for (let x = rowStart; x < rowEnd - .20;) {
      const blocked = exclusions.find(({ x0, x1 }) => x1 > x + 1e-6 && x0 < Math.min(rowEnd, x + 1.27));
      const finish = Math.min(rowEnd, x + 1.27, blocked?.x0 ?? Infinity);
      if (finish - x > .20) installBin(x + .009, finish - .009, side);
      x = blocked ? blocked.x1 : finish;
    }
  }

  function installBin(a: number, b: number, side: Side) {
    for (const [i,row] of layout.rows.entries()) {
      const station = row.x0 + .30;
      if (station >= a && station <= b && b - a > .32 && i < 44)
        print.row(lerp(a, b, THREE.MathUtils.clamp((station-a)/(b-a), .15, .85)), side, i, binY(1.803), binY(1.76), binZ(.749), binZ(.765));
    }
    const bin: Section[] = [
      [2.187, .99], [2.166, .89], [2.117, .81], [2.042, .756], [1.945, .73],
      [1.847, .737], [1.752, .772], [1.677, .843], [1.624, .925], [1.599, 1.028],
      [1.585, 1.157], [1.593, 1.285], [1.614, 1.405], [1.67, 1.475], [1.74, 1.45],
      [1.94, 1.26], [2.11, 1.09], [2.187, .99],
    ];
    const rounded = Math.min(.075, (b - a) / 4);
    const axial = [a, a + rounded * .34, ...stations(a + rounded, b - rounded), b - rounded * .34, b];
    const body = (x: number, k: number): Point => {
      const [y, z] = bin[k];
      const t = THREE.MathUtils.smoothstep(Math.min(x - a, b - x), 0, rounded);
      return cross(x, binY(lerp(1.91, y, .94 + .06 * t)), binZ(lerp(1.03, z, .94 + .06 * t)), side);
    };
    add(loft(axial, bin.length, body, side === -1), "overheadBins", "detailPanel");
    for (const x of [a, b]) {
      add(profileCap(bin.slice(1).map((_, k) => body(x, k)), x === b), "overheadBins", "detailPanel");
    }
    const x = (a + b) / 2;
    const latch = moulding(.132, .044, .017, 2, .007);
    latch.rotateX(-side * .23).translate(x, binY(1.897), side * binZ(.728));
    add(latch, "overheadBins", "detailDark");
    const release = moulding(.099, .016, .009, 1, .003);
    release.translate(x, binY(1.902), side * binZ(.717));
    add(release, "overheadBins", "detailPanel");

    // Under-bin passenger-service units with gaspers, reading lights and grille.
    const unitWidth = Math.min(b - a - .04, .375);
    const unit = moulding(unitWidth, .039, .245, 2, .018);
    unit.translate(x, binY(1.580), side * binZ(1.252));
    add(unit, "serviceStrip", "detailPanel");
    for (const dx of [-.25, 0, .25]) {
      const air = new THREE.CylinderGeometry(.026, .021, .014, 12);
      air.translate(x + dx * unitWidth, binY(1.559), side * binZ(1.18));
      add(air, "serviceStrip", "detailDark");
      const lens = new THREE.CylinderGeometry(.015, .016, .008, 12);
      lens.translate(x + dx * unitWidth, binY(1.558), side * binZ(1.25));
      add(lens, "lighting", "detailElectrical");
    }
    for (let slot = -2; slot <= 2; slot++) {
      const grille = new THREE.BoxGeometry(Math.min(.075, unitWidth * .4), .004, .0035);
      grille.translate(x, binY(1.559), side * binZ(1.326 + slot * .010));
      add(grille, "serviceStrip", "detailDark");
    }
  }
}
