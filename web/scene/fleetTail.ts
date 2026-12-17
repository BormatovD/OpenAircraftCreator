import * as THREE from "three";
import type { AircraftDefinition } from "../../src/definition.ts";
import { tailHardware } from "./a320TailHardware.ts";
import type { TailDrive, TailJoint, TailMount } from "./a320TailMotion.ts";
import { horizontalTailProfile, verticalTailProfile, type FleetTailProfile } from "./fleetTailProfiles.ts";
import type { ShapeSet } from "./shapeSet.ts";
import { nacaHalfThickness, type FuselageShape } from "./shapes.ts";

type Side = -1 | 0 | 1;
type Station = (u: number) => number;
type Point = { x: number; h: number };
const { lerp, clamp, smoothstep } = THREE.MathUtils;

function tailPanel(side: Side, profile: FleetTailProfile) {
  const { at, le, te, hinge, first, last } = profile;
  const fin = side === 0;
  const control = fin ? "rudder" : "elevator";
  const prefix = fin ? "fin-" : "ths-";
  const pivot = at(first, hinge(first));
  const span = at(last, hinge(last)).sub(pivot);
  const sweep = span.length() / Math.hypot(span.y, span.z);
  const joint: TailJoint = {
    control, pivot, axis: span.normalize().multiplyScalar(side || 1), trim: profile.trim,
  };
  const geometry: THREE.BufferGeometry[] = [];
  const attach = (g: THREE.BufferGeometry, name: string, moving = false, finish?: string, drive?: TailDrive) => {
    const tailMount: TailMount = { joint, moving, drive };
    g.name = prefix + name;
    g.userData = { side, tailMount, wingFinish: finish };
    if (moving || drive?.rod) g.userData.offset = new THREE.Vector3(.82, 0, 0);
    geometry.push(g);
    return g;
  };
  const thickness = (u: number, x: number) => {
    const chord = te(u) - le(u);
    if (chord < .0001) return 0;
    const t = clamp((x - le(u)) / chord, 0, 1);
    const crown = profile.thicknessCrown ? clamp((profile.thicknessCrown(u) - le(u)) / chord, .12, .60) : .30;
    const relative = t < crown ? .30 * t / crown : .30 + .70 * (t - crown) / (1 - crown);
    const absoluteChord = Math.min(chord, profile.sectionChord?.(u) ?? chord);
    return nacaHalfThickness(relative, profile.thickness * (1 - .10 * u)) * absoluteChord;
  };
  const radius = (u: number) => thickness(u, hinge(u)) * .90;
  const spar = (u: number) => hinge(u) - Math.min((hinge(u) - le(u)) * .58, (te(u) - hinge(u)) * .62);
  const lip = (u: number) => hinge(u) - .38 * radius(u) * sweep - .005;
  const noseEnd = (u: number) => lerp(le(u), te(u), .13);
  const rows = (a: number, b: number, count: number) => [
    ...Array.from({ length: count + 1 }, (_, i) => lerp(a, b, i / count)),
    ...profile.stations.filter(u => u > a && u < b),
  ].sort((a, b) => a - b).filter((u, i, all) => i === 0 || u - all[i - 1] > 1e-7);

  function mesh(stations: number[], columns: number, face: number, point: (u: number, t: number) => Point, stationAt = (u: number) => u) {
    const position: number[] = [], uv: number[] = [], index: number[] = [];
    for (const station of stations) {
      const u = stationAt(station);
      for (let j = 0; j <= columns; j++) {
        const { x, h } = point(station, j / columns);
        const p = at(u, x, h);
        const chord = te(u) - le(u);
        const chordFraction = chord < .0001 ? .5 : clamp((x - le(u)) / chord, 0, 1);
        position.push(p.x, p.y, p.z);
        uv.push(u, fin ? (face > 0 ? 0 : .5) + .5 * chordFraction : chordFraction);
      }
    }
    const stride = columns + 1;
    for (let i = 0; i < stations.length - 1; i++) {
      for (let j = 0; j < columns; j++) {
        const a = i * stride + j, b = a + stride;
        if (face * (side || 1) > 0) index.push(a, b, a + 1, a + 1, b, b + 1);
        else index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }

  const cut = rows(first, last, 38);
  // A swept hinge moves the control corner slightly in span as it turns.
  // Leave a narrow gap to the fixed trailing-edge inserts at both ends.
  const gap = .015;
  const ends = [rows(0, first - gap, 10), rows(last + gap, 1, 12)];
  const all = [...ends[0], ...cut, ...ends[1]];
  const sparFraction = (u: number) => (spar(u) - le(u)) / (te(u) - le(u));
  const firstFraction = sparFraction(first), lastFraction = sparFraction(last);
  const inner = (u: number) => u < first ? lerp(le(u), te(u), firstFraction)
    : u > last ? lerp(le(u), te(u), lastFraction) : spar(u);
  const controlHeight = (u: number, x: number, t: number) =>
    lerp(radius(u), thickness(u, x), smoothstep(t, 0, .24));
  const skin = (stations: number[], left: Station, right: Station, face: number, cols: number, raised = 0) =>
    mesh(stations, cols, face, (u, t) => {
      const x = lerp(left(u), right(u), t);
      return { x, h: face * (thickness(u, x) + raised) };
    });

  for (const face of [1, -1]) {
    attach(skin(all, le, noseEnd, face, 12), "leading-edge", false, fin ? undefined : "steel");
    attach(skin(all, noseEnd, inner, face, 16), "box");
    for (const stations of ends) attach(skin(stations, inner, te, face, 24), "box-end-skin");
    attach(skin(cut, spar, lip, face, 10), "shroud").userData.cover = face;
    attach(skin(cut, u => lip(u) - .009, lip, face, 1, .001), "seal", false, "seal").userData.cover = face;
    attach(mesh(cut, 18, face, (u, t) => {
      const x = lerp(hinge(u), te(u), t);
      return { x, h: face * controlHeight(u, x, t) };
    }), control, true);
    attach(mesh(cut, 12, face, (u, t) => {
      const a = Math.PI / 2 * (1 - t);
      return { x: hinge(u) - sweep * radius(u) * Math.sin(a), h: face * radius(u) * Math.cos(a) };
    }), "bullnose", true, "rail").userData.cover = face;
    attach(skin(cut, spar, u => spar(u) + .006, face, 1, .001),
      "shroud-seams", false, "rail").userData.cover = face;
  }
  const wall = (stations: number[], line: Station, depth: Station, face: number) =>
    mesh(stations, 1, face, (u, t) => ({ x: line(u), h: (2 * t - 1) * depth(u) }));
  attach(wall(cut, spar, u => thickness(u, spar(u)), -1), "rear-spar", false, "bracket");
  attach(wall(cut, te, u => thickness(u, te(u)), -1), "trailing-edge", true);
  for (const stations of ends) attach(wall(stations, te, u => thickness(u, te(u)), -1), "fixed-trailing-edge");
  const cap = (station: number, face: number, left: number, right: number, depth: (x: number, t: number) => number) =>
    mesh([0, 1], 24, face, (s, t) => {
      const x = lerp(left, right, t);
      return { x, h: (2 * s - 1) * depth(x, t) };
    }, () => station);
  for (const [station, face] of [[0, 1], [1, -1]]) {
    attach(cap(station, face, le(station), te(station), x => thickness(station, x)), "tip-cap");
  }
  for (const [station, face] of [[first, 1], [last, -1]]) {
    const fixedStation = station - face * gap;
    attach(cap(fixedStation, -face, inner(fixedStation), te(fixedStation), x => thickness(fixedStation, x)), "fixed-cut-end");
    attach(cap(station, face, hinge(station), te(station), (x, t) => controlHeight(station, x, t)),
      "control-end", true, "rail");
    attach(cap(station, face, hinge(station) - sweep * radius(station), hinge(station), (x, t) =>
      radius(station) * Math.sqrt(1 - (1 - t) ** 2)), "nose-end", true, "rail");
  }

  // Shared mechanical representation. Counts and stations for these types
  // are illustrative because the contour sets do not include hardware.
  tailHardware({ fin, first, tip: last, at, hinge, edge: te, spar, radius, joint, attach });
  return geometry;
}

export function fleetTail(def: AircraftDefinition, shapes: ShapeSet, fuselage: FuselageShape) {
  const { profile, finXY } = verticalTailProfile(def, shapes, fuselage);
  return {
    horizontal: ([1, -1] as const).flatMap(side => tailPanel(side, horizontalTailProfile(def, shapes, fuselage, side))),
    vertical: tailPanel(0, profile),
    finXY,
  };
}
