import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { GearProfile } from "./gearBay.ts";

type Point = THREE.Vector3;
type Geometry = THREE.BufferGeometry;
type Rod = (a: Point, b: Point, radius: number, segments?: number) => Geometry;
type Station = (fraction: number) => Point;
const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const atOffset = (p: Point, x: number, y: number, z: number) => p.clone().add(vector(x, y, z));

export function gearCasting(center: Point, x: number, y: number, z: number, fillet: number) {
  return new RoundedBoxGeometry(x, y, z, 1, fillet).translate(center.x, center.y, center.z);
}

function pipe(points: Point[], radius: number) {
  const path = new THREE.CatmullRomCurve3(points, false, "centripetal");
  return new THREE.TubeGeometry(path, points.length * 4, radius, 6, false);
}

// Preserve the project's assembled tyre footprint. The placement of service
// fittings and the routing between them are visual estimates.
export function fleetStrutDetails(profile: GearProfile, p: Station, gauge: number, nose: boolean, inside: number, rod: Rod) {
  const axial = nose ? .107 : .142;
  const collar = nose ? .130 : .158;
  const g = gauge;
  const tightWingWell = profile === "b737" && !nose;
  const middleCollar = tightWingWell ? .45 : .30;
  const chamber = (a: number, b: number, r: number) => {
    const offset = tightWingWell ? -inside * Math.max(0, r - axial) * g : 0;
    return rod(atOffset(p(a), 0, 0, offset), atOffset(p(b), 0, 0, offset), r * g, 20);
  };
  const structure = [
    chamber(.06, .105, collar), chamber(middleCollar, middleCollar + .032, axial * 1.07),
    chamber(nose ? .49 : .57, nose ? .53 : .61, collar),
    gearCasting(atOffset(p(.12), -.064 * g, 0, 0), .20 * g, .14 * g, .15 * g, .025 * g),
  ];
  const chrome = [
    chamber(nose ? .73 : .88, nose ? .75 : .90, nose ? .080 : .108),
    chamber(nose ? .78 : .92, nose ? .80 : .94, nose ? .081 : .107),
  ];
  const mounts: Geometry[] = [], pipes: Geometry[] = [];
  const count = profile === "b737" && nose ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const z = inside * (.037 + i * .023) * g;
    const x = (nose ? .101 : .128) * g;
    const a = atOffset(p(.14 + i * .022), -x * .56, 0, z);
    const b = atOffset(p(.27), -x, 0, z);
    const c = atOffset(p(.49), -x, 0, z);
    const d = atOffset(p(.62 + i * .022), -x * .66, 0, z);
    const e = atOffset(p(.65 + i * .022), -x * .43, 0, z * .86);
    pipes.push(pipe([a, b, c, d, e], .007 * g));
    const at = atOffset(p(.385), -x, 0, z);
    mounts.push(
      rod(atOffset(a, .024 * g, 0, 0), a, .015 * g, 6),
      rod(atOffset(e, .030 * g, 0, 0), e, .014 * g, 6),
      gearCasting(at, .022 * g, .036 * g, .020 * g, .005 * g),
    );
  }
  if (nose) {
    // Paired steering cylinders sit on the rotating lower collar, above the fork.
    for (const sign of [-1, 1]) {
      const a = atOffset(p(.56), -.055 * g, 0, sign * .080 * g);
      const b = atOffset(p(.66), -.018 * g, 0, sign * .098 * g);
      const c = atOffset(p(.74), .018 * g, 0, sign * .083 * g);
      structure.push(rod(a, b, .026 * g, 14), gearCasting(a, .064 * g, .049 * g, .055 * g, .011 * g));
      chrome.push(rod(b, c, .014 * g, 12));
    }
  }
  return { structure, chrome, mounts, pipes };
}

export function fleetBogieDetails(profile: GearProfile, front: number, rear: number, y: number, gauge: number, rod: Rod) {
  const g = gauge;
  const beam: Geometry[] = [
    gearCasting(vector(0, y, 0), (rear - front) * .78, g * .154, g * .209, .025 * g),
    gearCasting(vector(0, y + .021 * g, 0), (rear - front) * .50, g * .185, g * .222, .023 * g),
  ];
  for (const x of [front, rear]) {
    const center = vector(x, y - .052 * g, 0);
    beam.push(gearCasting(center, .224 * g, .192 * g, .228 * g, .035 * g));
    for (const side of [-1, 1]) {
      const start = vector(x, y - .052 * g, side * .105 * g);
      beam.push(rod(start, atOffset(start, 0, 0, side * .031 * g), .067 * g, 14));
    }
  }
  const lines = [-1, 1].flatMap(side => [0, 1].map(i => {
    const z = side * (.092 + .023 * i) * g;
    const rise = (profile === "b757" ? .089 : .077) * g;
    return pipe([
      vector(front, y - .026 * g, z), vector(.77 * front, y + rise, z),
      vector(0, y + rise, z), vector(.77 * rear, y + rise, z),
      vector(rear, y - .026 * g, z),
    ], .008 * g);
  }));
  return { beam, lines };
}

export function fleetBrakeDetails(radius: number, width: number, center: Point, face: -1 | 1, profile: GearProfile, rod: Rod) {
  const parts: Geometry[] = [];
  const count = profile === "tu214" ? 6 : 5;
  const annulus = (inner: number, outer: number, from: number, to: number) => {
    const a = -face * from * width, b = -face * to * width;
    const low = Math.min(a, b), high = Math.max(a, b);
    const points = [[inner, low], [outer, low], [outer, high], [inner, high], [inner, low]];
    return new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r * radius, z)), 32)
      .rotateX(Math.PI / 2).translate(center.x, center.y, center.z);
  };
  for (let i = 0; i < count; i++) {
    const z = .31 + .17 * i / (count - 1);
    parts.push(annulus(.245, i % 2 ? .443 : .458, z, z + .011));
  }
  parts.push(annulus(.15, .41, .47, .486));
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const stud = (r: number, z: number) => atOffset(center, r * radius * Math.cos(a), r * radius * Math.sin(a), face * z * width);
    parts.push(rod(stud(.357, -.445), stud(.357, -.485), .024 * radius, 6));
    parts.push(rod(stud(.388, -.315), stud(.388, -.467), .015 * radius, 8));
  }
  const a = atOffset(center, -.275 * radius, .271 * radius, -face * .44 * width);
  const b = atOffset(center, -.227 * radius, .292 * radius, -face * .45 * width);
  parts.push(rod(a, b, .028 * radius, 10));
  return parts;
}
