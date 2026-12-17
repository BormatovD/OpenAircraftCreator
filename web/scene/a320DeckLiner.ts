import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { facetWidth } from "./cockpitSurfaces.ts";
import { deckSurface } from "./flightDeckMesh.ts";
import { cockpitHullFacets, type FuselageShape } from "./shapes.ts";
import { a320Overhead } from "./a320Overhead.ts";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const floorY = -.52;
const aftX = 3.97;

function tag(geometry: THREE.BufferGeometry, tone: string) {
  geometry.userData.tone = tone;
  return geometry;
}

function box(x: number, y: number, z: number, length: number, height: number, width: number, radius: number, tone: string) {
  return tag(new RoundedBoxGeometry(length, height, width, 2, radius).translate(x, y, z), tone);
}

function tube(path: THREE.Vector3[], radius: number, tone: string) {
  const curve = new THREE.CatmullRomCurve3(path);
  return tag(new THREE.TubeGeometry(curve, Math.max(12, (path.length - 1) * 5), radius, 6), tone);
}

/** Inset the rubber seal in the pane plane and keep its radius at the corners. */
function paneOpening(outline: THREE.Vector3[], normal: THREE.Vector3, inset: number, radius: number) {
  const mid = outline.reduce((sum, p) => sum.add(p), v(0, 0, 0)).divideScalar(outline.length);
  const edges = outline.map((p, i) => {
    const direction = outline[(i + 1) % outline.length].clone().sub(p).normalize();
    const shift = normal.clone().cross(direction).normalize();
    if (shift.dot(mid.clone().sub(p)) < 0) shift.negate();
    return { point: p.clone().addScaledVector(shift, inset), direction };
  });
  const vertices = edges.map(({ point, direction }, i) => {
    const before = edges[(i + edges.length - 1) % edges.length];
    const denominator = direction.clone().cross(before.direction).dot(normal);
    const offset = before.point.clone().sub(point).cross(before.direction).dot(normal) / denominator;
    return point.clone().addScaledVector(direction, offset);
  });
  return vertices.map((p, i) => {
    const before = vertices[(i + vertices.length - 1) % vertices.length];
    const after = vertices[(i + 1) % vertices.length];
    const step = (q: THREE.Vector3) => p.clone().lerp(q, Math.min(.38, radius / p.distanceTo(q)));
    const curve = new THREE.QuadraticBezierCurve3(step(before), p, step(after));
    return curve.getPoints(3);
  });
}

export function a320DeckLiner(fuselage: FuselageShape) {
  const frames: THREE.BufferGeometry[] = [];
  const liner: THREE.BufferGeometry[] = [];
  const floor: THREE.BufferGeometry[] = [];
  const panes = cockpitHullFacets(fuselage);
  const p = (pane: typeof panes[number], x: number, y: number, sign: number) =>
    v(x, y, sign * facetWidth(pane, x, y));
  for (const sign of [-1, 1]) {
    const quad = (target: THREE.BufferGeometry[], tone: string, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) =>
      target.push(deckSurface(sign > 0 ? [a, b, c, d] : [d, c, b, a], tone));
    const foot = (point: THREE.Vector3) => v(point.x, floorY, point.z * .97);
    const roofShoulder = (point: THREE.Vector3) =>
      v(point.x + .028, point.y + .096, point.z * .84);
    const roofCrown = (point: THREE.Vector3) =>
      v(point.x + .066, Math.min(1.48, .9 + .32 * (point.x - 1.8)), 0);
    const wall = (a: THREE.Vector3, b: THREE.Vector3) => {
      const inside = (point: THREE.Vector3) => v(point.x + .027, point.y - .068, point.z * .946);
      const lower = (point: THREE.Vector3) => v(point.x + .018, -.193, point.z * .956);
      quad(liner, "cockpitHeadliner", a, b, inside(b), inside(a));
      quad(liner, "cockpitSlate", inside(a), inside(b), lower(b), lower(a));
      quad(liner, "cockpitTrim", lower(a), lower(b), foot(b), foot(a));
      quad(floor, "cockpitFloor", foot(a), foot(b), v(b.x, floorY, 0), v(a.x, floorY, 0));
    };
    const roof = (a: THREE.Vector3, b: THREE.Vector3) => {
      quad(liner, "cockpitHeadliner", a, b, roofShoulder(b), roofShoulder(a));
      quad(liner, "cockpitHeadliner", roofShoulder(a), roofShoulder(b), roofCrown(b), roofCrown(a));
    };

    for (const [i, pane] of panes.entries()) {
      const polygon = pane.polygon.slice();
      // Small lower corner is chamfered next to the central mullion.
      if (i === 0) polygon.splice(1, 0, [(.06 - pane.b * .488 - pane.c) / pane.a, .488]);
      const outline = polygon.map(([x, y]) => p(pane, x, y, sign));
      const inward = v(pane.a, pane.b, -sign).normalize();
      const innerRim = paneOpening(outline, inward, i === 0 ? .045 : .039, .030);
      const aperture = paneOpening(outline, inward, i === 0 ? .052 : .046, .024);
      const inside = (point: THREE.Vector3) => point.clone().addScaledVector(inward, .027);
      const recessed = (point: THREE.Vector3) => point.clone().addScaledVector(inward, .008);
      const band = i === 0 ? frames : liner;
      for (let j = 0; j < outline.length; j++) {
        const next = (j + 1) % outline.length;
        quad(band, "cockpitHeadliner", outline[j], outline[next], inside(innerRim[next][0]), inside(innerRim[j][3]));
        for (let k = 0; k < 3; k++) {
          quad(band, "cockpitHeadliner", outline[j], outline[j], inside(innerRim[j][k + 1]), inside(innerRim[j][k]));
        }
      }
      const rim = innerRim.flat().map(inside);
      const glass = aperture.flat().map(recessed);
      const middle = glass.reduce((sum, point) => sum.add(point), v(0, 0, 0)).divideScalar(glass.length);
      for (let j = 0; j < rim.length; j++) {
        const next = (j + 1) % rim.length;
        quad(band, "cockpitGrip", rim[j], rim[next], glass[next], glass[j]);
        quad(liner, "cockpitGlass", glass[j], glass[next], middle, middle);
      }
      const lower = i === 0 ? [outline[0], outline[4]]
        : i === 1 ? [outline[0], outline[4], outline[3]] : [outline[0], outline[5], outline[4]];
      for (let j = 1; j < lower.length; j++) wall(lower[j - 1], lower[j]);
      const upper = i === 0 ? outline.slice(2, 4) : i === 1 ? outline.slice(1, 3) : outline.slice(1, 4);
      for (let j = 1; j < upper.length; j++) roof(upper[j - 1], upper[j]);

      if (i === 0) {
        const [low, corner, high] = outline;
        const reflect = (point: THREE.Vector3) => v(point.x, point.y, 0);
        quad(frames, "cockpitHeadliner", low, corner, reflect(corner), reflect(low));
        quad(frames, "cockpitHeadliner", corner, high, reflect(high), reflect(corner));
        const coaming = v(2.16, .316, sign * 1.10);
        const ledge = v(1.93, .32, 0);
        quad(frames, "cockpitTrim", low, outline[4], coaming, ledge);
        quad(frames, "cockpitTrim", low, ledge, ledge, reflect(low));
        quad(liner, "cockpitTrim", foot(low), low, reflect(low), v(low.x, floorY, 0));
        quad(liner, "cockpitHeadliner", high, reflect(high), roofCrown(high), roofShoulder(high));
      }
      if (i === 2) {
        const aftSill = v(aftX, .33, sign * 1.65);
        const aftRoof = v(aftX, 1.12, sign * 1.27);
        const aftTop = v(aftX, 1.49, 0);
        quad(liner, "cockpitHeadliner", outline[4], outline[3], aftRoof, aftSill);
        quad(liner, "cockpitHeadliner", outline[3], roofShoulder(outline[3]), roofShoulder(aftRoof), aftRoof);
        quad(liner, "cockpitHeadliner", roofShoulder(outline[3]), roofCrown(outline[3]), aftTop, roofShoulder(aftRoof));
        wall(outline[4], aftSill);
        quad(liner, "cockpitHeadliner", aftTop, aftRoof, aftSill, v(aftX, .33, 0));
        quad(liner, "cockpitTrim", aftSill, foot(aftSill), v(aftX, floorY, 0), v(aftX, .33, 0));
        // Sliding window latch and handhold above the side shelf.
        liner.push(box(3.08, .407, sign * 1.527, .15, .043, .059, .013, "cockpitTrim"));
        liner.push(tube([v(3.03, .424, sign * 1.50), v(3.04, .425, sign * 1.468),
          v(3.145, .425, sign * 1.468), v(3.16, .424, sign * 1.50)], .010, "cockpitGrip"));
      }
    }
  }
  frames.push(box(1.664, .614, 0, .068, .045, .099, .010, "cockpitTrim"));
  for (const z of [-.032, 0, .032]) {
    frames.push(tag(new THREE.SphereGeometry(.010, 10, 7).translate(1.706, .617, z), z ? "cockpitMark" : "cockpitRed"));
  }
  return { frames, liner, floor };
}

export function a320DeckOverhead() {
  return a320Overhead();
}
