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
  const blockZ = inside * (nose ? .094 : .113) * g;
  const block = atOffset(p(nose ? .437 : .508), .088 * g, 0, blockZ);
  structure.push(gearCasting(block, .089 * g, .116 * g, .066 * g, .011 * g));
  for (const sign of [-1, 1]) {
    const port = atOffset(block, sign * .023 * g, -.044 * g, inside * .031 * g);
    const union = atOffset(port, 0, .058 * g, 0);
    const shoulder = atOffset(union, -.051 * g, .012 * g, 0);
    const supply = atOffset(p(nose ? .30 : .35), -.076 * g, 0, blockZ);
    mounts.push(rod(port, union, .011 * g, 6), rod(union, atOffset(union, 0, .015 * g, 0), .008 * g, 10));
    pipes.push(pipe([port, shoulder, atOffset(supply, .029 * g, -.020 * g, 0), supply], .0065 * g));
  }
  if (nose) {
    // Paired steering cylinders sit on the rotating lower collar, above the fork.
    for (const sign of [-1, 1]) {
      const a = atOffset(p(.56), -.055 * g, 0, sign * .080 * g);
      const b = atOffset(p(.66), -.018 * g, 0, sign * .098 * g);
      const c = atOffset(p(.74), .018 * g, 0, sign * .083 * g);
      const cap = a.clone().lerp(b, .17);
      const gland = a.clone().lerp(b, .88);
      structure.push(rod(a, b, .026 * g, 14), gearCasting(a, .064 * g, .049 * g, .055 * g, .011 * g));
      chrome.push(rod(b, c, .014 * g, 12), rod(a, cap, .031 * g, 14), rod(gland, b, .029 * g, 14));
      mounts.push(rod(c, atOffset(c, 0, 0, sign * .027 * g), .023 * g, 10));
      const feed = atOffset(a, -.024 * g, 0, sign * .019 * g);
      pipes.push(pipe([atOffset(p(.48), -.076 * g, 0, sign * .107 * g),
        atOffset(feed, -.026 * g, .063 * g, sign * .017 * g), feed], .008 * g));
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

export function gearBarrel(stations: readonly [Point, number][]) {
  const x = stations[0][0].x, z = stations[0][0].z;
  // Include the axle-aligned end faces in the same turned profile.
  const profile = stations.map(([p, r]) => new THREE.Vector2(r, p.y)).reverse();
  profile.unshift(new THREE.Vector2(0, profile[0].y));
  profile.push(new THREE.Vector2(0, profile[profile.length - 1].y));
  return new THREE.LatheGeometry(profile, 40).translate(x, 0, z);
}

/** Forged, tapered link web with an open centre and reinforced ears.
 * The width stays within the former link envelope near moving skins. */
export function gearLink(a: Point, b: Point, width: number, depth: number) {
  const along = b.clone().sub(a);
  const length = along.length();
  along.divideScalar(length);
  const normal = new THREE.Vector3().crossVectors(along, vector(0, 0, 1));
  if (normal.lengthSq() < 1e-6) normal.crossVectors(along, vector(1, 0, 0));
  normal.normalize();
  const through = new THREE.Vector3().crossVectors(along, normal);
  const w = width;
  const shape = new THREE.Shape();
  shape.moveTo(0, w);
  shape.lineTo(length * .18, w * .78);
  shape.lineTo(length * .68, w * .61);
  shape.lineTo(length, w * .82);
  shape.quadraticCurveTo(length + w, 0, length, -w * .82);
  shape.lineTo(length * .68, -w * .61);
  shape.lineTo(length * .18, -w * .78);
  shape.lineTo(0, -w);
  shape.quadraticCurveTo(-w, 0, 0, w);
  shape.closePath();

  const webOpening = new THREE.Path();
  webOpening.moveTo(length * .22, w * .37);
  webOpening.lineTo(length * .69, w * .29);
  webOpening.quadraticCurveTo(length * .76, 0, length * .69, -w * .29);
  webOpening.lineTo(length * .22, -w * .37);
  webOpening.quadraticCurveTo(length * .15, 0, length * .22, w * .37);
  webOpening.closePath();
  shape.holes.push(webOpening);

  const local = new THREE.Matrix4().makeBasis(along, normal, through).setPosition(a);
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: w * .09, bevelThickness: depth * .13,
    bevelSegments: 2, curveSegments: 8,
  }).translate(0, 0, -depth / 2).applyMatrix4(local);
}

export function fleetOleoDetails(p: Station, gauge: number, nose: boolean) {
  const g = gauge;
  const r = (nose ? .071 : .098) * g;
  const begin = nose ? .565 : .665, end = nose ? .827 : .977;
  const transition = nose ? .768 : .904;
  const barrel = gearBarrel([
    [p(begin), r * .93], [p(begin + .019), r], [p(transition - .015), r],
    [p(transition), r * .91], [p(end - .016), r * .91], [p(end), r * .78],
  ]);
  const groove = gearBarrel([
    [p(begin + .013), r * 1.01], [p(begin + .018), r * 1.045],
    [p(begin + .023), r * 1.047], [p(begin + .026), r * 1.01],
  ]);
  const stop = gearBarrel([
    [p(transition), r * .91], [p(transition + .006), r * .99],
    [p(transition + .019), r * .99], [p(transition + .024), r * .91],
  ]);
  return { barrel, groove, stop };
}
