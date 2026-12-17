import assert from "node:assert/strict";
import { test } from "node:test";
import { applyDefinition, fuselageStretch } from "../src/levers.ts";
import type { AircraftDefinition } from "../src/definition.ts";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { cabinOpenings, cabinWindows, cargoOpenings } from "../web/scene/features.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { fuselageGeometry } from "../web/scene/shapes.ts";
import { fuselageTexture } from "../web/scene/textures.ts";

type Point = [number, number];
type Path = { paint: string; points: Point[] };

function texturePaths(def: AircraftDefinition): Path[] {
  const paths: Path[] = [];
  let points: Point[] = [];
  const g = {
    fillStyle: "", strokeStyle: "", fillRect() {}, closePath() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    beginPath() { points = []; },
    moveTo(x: number, y: number) { points.push([x, y]); },
    lineTo(x: number, y: number) { points.push([x, y]); },
    fill() { paths.push({ paint: this.fillStyle, points }); },
    stroke() { paths.push({ paint: this.strokeStyle, points }); },
  };
  const doc = Object.getOwnPropertyDescriptor(globalThis, "document");
  const canvas = { width: 0, height: 0, getContext: () => g };
  Object.defineProperty(globalThis, "document", {
    configurable: true, value: { createElement: () => canvas },
  });
  try {
    fuselageTexture(def).dispose();
  } finally {
    if (doc) Object.defineProperty(globalThis, "document", doc);
    else Reflect.deleteProperty(globalThis, "document");
  }
  return paths.map(({ paint, points }) => ({
    paint, points: points.map(([x, y]) => [x * def.fuselage.lengthM / canvas.width, y / canvas.height]),
  }));
}

function surfaceHeight(def: AircraftDefinition) {
  const g = fuselageGeometry(def.fuselage);
  const position = g.getAttribute("position");
  const segR: number = g.userData.radialSegments;
  const row = segR + 1;
  const stations = Array.from({ length: position.count / row }, (_, i) => position.getX(i * row));
  g.dispose();
  return ([x, v]: Point) => {
    const rear = stations.findIndex(s => s >= x);
    assert.ok(rear > 0);
    const u = (x - stations[rear - 1]) / (stations[rear] - stations[rear - 1]);
    const radial = ((v % 1 + 1) % 1) * segR;
    const j = Math.floor(radial);
    const t = radial - j;
    const a = (rear - 1) * row + j;
    const b = a + row;
    // Interpolate the triangle indexed by fuselageGeometry at this UV.
    return u + t <= 1
      ? (1 - u - t) * position.getY(a) + u * position.getY(b) + t * position.getY(a + 1)
      : (1 - t) * position.getY(b) + (u + t - 1) * position.getY(b + 1) + (1 - u) * position.getY(a + 1);
  };
}

const seam = "rgba(20,30,40,0.6)";
const panel = "rgba(20,30,40,0.16)";
const windowPaint = "#1b2733";

function openingPaths(paths: Path[], { x0, x1 }: { x0: number; x1: number }, paint: string) {
  return paths.filter(path => path.paint === paint
    && Math.abs(Math.min(...path.points.map(([x]) => x)) - x0) < 1e-8
    && Math.abs(Math.max(...path.points.map(([x]) => x)) - x1) < 1e-8);
}

test("A320 doors and last windows retain their elevations on both sides when length changes", () => {
  for (const stretch of [-3, 0, 4]) {
    const def = applyDefinition(AIRCRAFT.a320neo, [fuselageStretch(stretch)]);
    useShapes(def);
    const paths = texturePaths(def);
    const yAt = surfaceHeight(def);
    const doors = cabinOpenings(def).filter(d => d.kind === "door");
    assert.equal(doors.length, 2);
    const exits = cabinOpenings(def).filter(d => d.kind === "exit");
    assert.equal(exits.length, 2);
    const exitWindows = [
      { kind: "window", x0: exits[0].x0 + 0.200, x1: exits[0].x0 + 0.386, y0: 0.507, y1: 0.847 },
      { kind: "window", x0: exits[1].x0 + 0.202, x1: exits[1].x0 + 0.388, y0: 0.506, y1: 0.846 },
    ];
    const windows = cabinWindows(def).slice(-3);
    for (const q of [...doors, ...windows, ...exitWindows]) {
      const match = openingPaths(paths, q, q.kind === "door" ? seam : windowPaint);
      assert.equal(match.length, 4);
      for (const { points } of match) {
        const label = `stretch ${stretch}, ${q.kind} at x=${q.x0.toFixed(2)}`;
        const heights = points.flatMap((p, i) => {
          const next = points[(i + 1) % points.length];
          assert.ok(Math.abs(next[0] - p[0]) <= 0.051, label);
          assert.ok(Math.abs(next[1] - p[1]) < 0.25, label);
          return [yAt(p), yAt([(p[0] + next[0]) / 2, (p[1] + next[1]) / 2])];
        });
        assert.ok(Math.abs(Math.min(...heights) - q.y0) < 0.008, label);
        assert.ok(Math.abs(Math.max(...heights) - q.y1) < 0.008, label);
      }
    }
    // AC 2-2-0: the lower forward edge of the aft door sweeps 83 mm aft.
    for (const { points } of openingPaths(paths, doors[1], seam)) {
      assert.ok(points.some(p => Math.abs(p[0] - doors[1].x0 - .083) < .001 && Math.abs(yAt(p) + .194) < .008));
    }
    const frontPortPath = openingPaths(paths, doors[0], seam)[0].points;
    assert.ok(frontPortPath.some(([, v]) => v < 0));
    assert.ok(frontPortPath.some(([, v]) => v > 0));
  }
});

test("A320 hatches stay on starboard and longitudinal seams stay clear of the crown and keel", () => {
  const def = AIRCRAFT.a320neo;
  useShapes(def);
  const paths = texturePaths(def);
  const yAt = surfaceHeight(def);
  const doors = cabinOpenings(def).filter(d => d.kind === "door");
  for (const hatch of cargoOpenings(def)) {
    const match = openingPaths(paths, hatch, seam);
    assert.equal(match.length, 2);
    const contour = match[0].points;
    assert.ok(contour.every(([, v]) => v > 0.25 && v < 0.75));
    const heights = contour.map(yAt);
    const top = Math.max(...heights), bottom = Math.min(...heights);
    assert.ok(Math.abs(top - bottom - (hatch.y1 - hatch.y0)) < 0.008);
    for (const door of doors) {
      if (hatch.x1 > door.x0 && hatch.x0 < door.x1) assert.ok(top < door.y0);
    }
  }
  const rings = paths.filter(path => path.paint === panel && path.points.length === 2);
  assert.ok(rings.length > 0 && rings.every(({ points }) => points[0][0] >= 4.2 - 1e-8));
  const lines = paths.filter(path => path.paint === panel && path.points.length > 2);
  assert.ok(lines.length >= 12);
  for (const { points } of lines) {
    const heights = points.map(yAt);
    const level = [1.55, 0.05, -1.25].find(y => Math.abs(heights[0] - y) < 0.012);
    assert.ok(level !== undefined);
    assert.ok(heights.every(y => Math.abs(y - level) < 0.012));
    assert.ok(points.every(([, v]) => Math.abs(((v % .5 + .5) % .5) - .25) > .015));
  }
});
