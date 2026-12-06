import { BufferGeometry, Float32BufferAttribute, MathUtils, Vector3 } from "three";
import type { BayOpening } from "./gearOpenings.ts";
import type { HighLiftHinge } from "./highLiftHinge.ts";
import { surfacePoint, type SurfaceShape } from "./shapes.ts";

// Airbus A320 Airport and Maintenance Planning, 2-2-0-991-004-A01, upper plan.
// Each pair gives distance aft of the nose and from the centerline in metres.
const panelOutlines = [
  [[17.7307, 4.9431], [17.7345, 6.3389], [18.3713, 6.3389], [18.3688, 4.9431]],
  [[17.9289, 7.0666], [18.5158, 8.7041], [19.1339, 8.4748], [18.5320, 6.8161]],
  [[18.5158, 8.7041], [19.1140, 10.3715], [19.7408, 10.1410], [19.1339, 8.4748]],
  [[19.1140, 10.3715], [19.6536, 11.8819], [20.2867, 11.6476], [19.7408, 10.1410]],
  [[19.6536, 11.8819], [20.1845, 13.3611], [20.8300, 13.1405], [20.2867, 11.6476]],
] as const;

const stowedSkinOffset = .010;
const panelThickness = .024;

type PlanPoint = { x: number; z: number };

/** Sample the A320 wing at a projected point, accounting for the lateral
 * displacement of the upper skin due to dihedral and airfoil thickness. */
function skinAt(wing: SurfaceShape, { x, z }: PlanPoint) {
  const side = wing.side ?? 1;
  const dihedral = MathUtils.degToRad(wing.dihedralDeg);
  const horizontalSpan = wing.semiSpanM * Math.cos(dihedral);
  const midY = wing.root.y + side * (z - wing.root.z) * Math.tan(dihedral);
  let u = side * (z - wing.root.z) / horizontalSpan;
  let v = 0;
  let top = new Vector3();
  for (let step = 0; step < 3; step++) {
    const leading = surfacePoint(wing, u, 0, true).x;
    const trailing = surfacePoint(wing, u, 1, true).x;
    v = (x - leading) / (trailing - leading);
    top = surfacePoint(wing, u, v, true);
    u += side * (z - top.z) / horizontalSpan;
  }
  return { v, y: top.y, midY };
}

function spoilerRecess(wing: SurfaceShape, outline: PlanPoint[], fixedChord: number, panel: BufferGeometry) {
  const side = wing.side ?? 1;
  const polygon: PlanPoint[] = [];
  // The simplified flap occupies part of the AC outline. Leave its hinge
  // clearance and keep the pocket entirely within the fixed wing skin.
  const distances = outline.map(p => fixedChord - .005 - skinAt(wing, p).v);
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    const a = outline[i], b = outline[j];
    const da = distances[i], db = distances[j];
    if (da >= 0) polygon.push(a);
    if (da * db < 0) {
      const t = da / (da - db);
      polygon.push({ x: MathUtils.lerp(a.x, b.x, t), z: MathUtils.lerp(a.z, b.z, t) });
    }
  }
  if (polygon.length < 3) return;

  const center = polygon.reduce((sum, p) => ({ x: sum.x + p.x / polygon.length, z: sum.z + p.z / polygon.length }), { x: 0, z: 0 });
  const stations = polygon.flatMap((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const segments = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .16);
    return Array.from({ length: segments }, (_, j) => ({
      x: MathUtils.lerp(a.x, b.x, j / segments), z: MathUtils.lerp(a.z, b.z, j / segments),
    }));
  });
  function section(p: PlanPoint) {
    const { y, midY } = skinAt(wing, p);
    // Let the rim overlap the tessellated skin, with the floor safely within
    // the local wing profile. The depth is illustrative.
    const depth = Math.min(.075, .7 * (y - midY));
    return { top: new Vector3(p.x, y + .0015, p.z), floor: new Vector3(p.x, y - depth, p.z) };
  }
  const rim = stations.map(section);
  const floor = section(center).floor;
  const positions: number[] = [];
  function triangle(a: Vector3, b: Vector3, c: Vector3) {
    const second = side === 1 ? b : c;
    const third = side === 1 ? c : b;
    positions.push(...a, ...second, ...third);
  }
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i], b = rim[(i + 1) % rim.length];
    triangle(floor, a.floor, b.floor);
    triangle(a.top, b.top, b.floor);
    triangle(a.top, b.floor, a.floor);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.name = `${panel.name}-recess`;
  geometry.userData.side = side;
  geometry.userData.spoilerRecess = panel.userData.spoilerNumber;
  geometry.userData.tone = "detailDark";

  const opening: BayOpening = {
    polygon,
    x0: Math.min(...polygon.map(p => p.x)), x1: Math.max(...polygon.map(p => p.x)),
    z0: Math.min(...polygon.map(p => p.z)), z1: Math.max(...polygon.map(p => p.z)),
    ceiling: (_x, y, z) => y - wing.root.y - side * (z - wing.root.z) * Math.tan(MathUtils.degToRad(wing.dihedralDeg)),
  };
  return { geometry, opening };
}

export function a320GroundSpoilers(wing: SurfaceShape,
  toSurface: (x: number, z: number) => readonly [u: number, v: number], fixedChord = .74): {
    panels: BufferGeometry[];
    recesses: BufferGeometry[];
    openings: BayOpening[];
  } {
  const side = wing.side ?? 1;
  const spanSegments = 12;
  const chordSegments = 6;
  const row = chordSegments + 1;
  const faceVertices = (spanSegments + 1) * row;
  const { lerp } = MathUtils;
  const recesses: BufferGeometry[] = [], openings: BayOpening[] = [];

  const panels = panelOutlines.map(([frontIn, frontOut, aftOut, aftIn], i) => {
    function panelUV(span: number, chord: number) {
      // The narrow end gaps keep successive panels visibly separate.
      const t = lerp(.01, .99, span);
      const x = lerp(lerp(frontIn[0], frontOut[0], t), lerp(aftIn[0], aftOut[0], t), chord);
      const z = lerp(lerp(frontIn[1], frontOut[1], t), lerp(aftIn[1], aftOut[1], t), chord);
      return toSurface(x, z);
    }

    const positions: number[] = [], uv: number[] = [], index: number[] = [];
    for (let face = 0; face < 2; face++) {
      for (let s = 0; s <= spanSegments; s++) {
        for (let c = 0; c <= chordSegments; c++) {
          const [u, v] = panelUV(s / spanSegments, c / chordSegments);
          const p = surfacePoint(wing, u, v, true);
          positions.push(p.x, p.y + stowedSkinOffset - face * panelThickness, p.z);
          uv.push(u, v);
        }
      }
    }

    function quad(a: number, b: number, c: number, d: number) {
      if (side === 1) index.push(a, b, c, a, c, d);
      else index.push(a, c, b, a, d, c);
    }
    function rim(a: number, b: number) {
      quad(a, a + faceVertices, b + faceVertices, b);
    }
    for (let s = 0; s < spanSegments; s++) {
      for (let c = 0; c < chordSegments; c++) {
        const a = s * row + c;
        const b = a + row;
        quad(a, b, b + 1, a + 1);
        quad(a + faceVertices, a + 1 + faceVertices, b + 1 + faceVertices, b + faceVertices);
      }
      rim(s * row, (s + 1) * row);
      rim((s + 1) * row + chordSegments, s * row + chordSegments);
    }
    for (let c = 0; c < chordSegments; c++) {
      rim(c + 1, c);
      rim(spanSegments * row + c, spanSegments * row + c + 1);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();

    const pivot = surfacePoint(wing, ...panelUV(0, 0), true);
    const axis = surfacePoint(wing, ...panelUV(1, 0), true).sub(pivot).normalize();
    const spoilerNumber = i + 1;
    geometry.name = `a320-ground-spoiler-${spoilerNumber}-${side === 1 ? "right" : "left"}`;
    geometry.userData.side = side;
    geometry.userData.spoilerNumber = spoilerNumber;
    // Airbus A319/A320/A321 Flight Deck and Systems Briefing for Pilots, §5.32.
    geometry.userData.hinge = {
      kind: "spoiler", pivot, axis, angle: side * MathUtils.degToRad(50), slide: new Vector3(),
    } satisfies HighLiftHinge;

    const outline = ([ [.035, .035], [.965, .035], [.965, .965], [.035, .965] ] as const).map(([s, c]) =>
      surfacePoint(wing, ...panelUV(s, c), true));
    const recess = spoilerRecess(wing, outline, fixedChord, geometry);
    if (recess) {
      recesses.push(recess.geometry);
      openings.push(recess.opening);
    }
    return geometry;
  });
  return { panels, recesses, openings };
}
