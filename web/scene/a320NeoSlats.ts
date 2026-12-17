import { BufferGeometry, Float32BufferAttribute, MathUtils, ShapeUtils, Vector2, Vector3 } from "three";
import { slatTravel, type HighLiftHinge } from "./highLiftHinge.ts";
import { surfacePoint, type SurfaceShape } from "./shapes.ts";

type Profile = readonly (readonly [chord: number, height: number])[];
type SlatHinge = HighLiftHinge & { neo: true };
type Seam = readonly [nose: number, aft: number];
const { clamp, lerp } = MathUtils;
const aftChord = .11;

// The wing surface at each section supplies the outer contour. The slat's
// concave rear face nests over the separate fixed D-nose when retracted.
const upperNose: Profile = [
  [0, .5], [.0003, 1], [.001, 1], [.0024, 1], [.0045, 1], [.0076, 1],
  [.012, 1], [.018, 1], [.027, 1], [.039, 1], [.054, 1], [.071, 1], [.09, 1],
];
const lowerNose: Profile = [
  [.066, 0], [.05, 0], [.036, 0], [.025, 0], [.016, 0], [.01, 0],
  [.006, 0], [.0035, 0], [.0017, 0], [.00062, 0], [.00018, 0],
];
const skin: Profile = [
  ...upperNose, [.1094, 1], [.1094, .979], [.099, .945], [.083, .922],
  [.069, .884], [.055, .819], [.045, .72], [.039, .613], [.036, .508],
  [.039, .401], [.046, .292], [.058, .174], [.069, .084], [.075, .025],
  [.078, 0], ...lowerNose,
];
const fixedNose: Profile = [
  [.043, .501], [.044, .576], [.048, .652], [.053, .725], [.061, .792],
  [.072, .85], [.084, .89], [.097, .925], [.1092, .966], [aftChord, 1], [aftChord, 0],
  [.087, 0], [.0785, 0], [.074, .085], [.065, .18], [.056, .28],
  [.049, .36], [.045, .435],
];
const fullNose: Profile = [...upperNose, [aftChord, 1], [aftChord, 0], [.083, 0], ...lowerNose];

function point(wing: SurfaceShape, u: number, v: number, h: number) {
  return surfacePoint(wing, u, v, false).lerp(surfacePoint(wing, u, v, true), h);
}

// Profiles include closed end ribs as well as the longitudinal skin. The
// ear-clipped caps retain the concave rear face instead of spanning the cove.
function closedLoft(rings: Vector3[][], capContours: Vector2[][], mirror: boolean, uv?: number[]) {
  const size = rings[0].length;
  const last = (rings.length - 1) * size;
  const indices: number[] = [];
  const triangle = (a: number, b: number, c: number) => {
    if (mirror) indices.push(a, c, b);
    else indices.push(a, b, c);
  };
  for (let base = 0; base < last; base += size) {
    for (let j = 0; j < size; j++) {
      const a = base + j;
      const b = base + (j + 1) % size;
      triangle(a, a + size, b);
      triangle(b, a + size, b + size);
    }
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(capContours[0], [])) triangle(c, b, a);
  for (const [a, b, c] of ShapeUtils.triangulateShape(capContours[1], [])) triangle(a + last, b + last, c + last);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(rings.flatMap(ring => ring.flatMap(p => [p.x, p.y, p.z])), 3));
  if (uv) g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function sectionGeometry(wing: SurfaceShape, from: Seam, to: Seam, section: Profile) {
  const segments = Math.max(3, Math.ceil((to[0] - from[0]) * wing.semiSpanM / .24));
  const uv: number[] = [];
  const rings = Array.from({ length: segments + 1 }, (_, row) => {
    const t = row / segments;
    return section.map(([v, h]) => {
      const sectionFraction = v / aftChord;
      const u = lerp(lerp(from[0], from[1], sectionFraction), lerp(to[0], to[1], sectionFraction), t);
      uv.push(u, v);
      return point(wing, u, v, h);
    });
  });
  const ends = [rings[0], rings[rings.length - 1]].map(ring => ring.map(p => new Vector2(p.x, p.y)));
  return closedLoft(rings, ends, wing.side === -1, uv);
}

// The track is an inverted-U section. Its centreline passes through the same
// fixed guide throughout deployment, using the inverse of the slat's pose.
const trackSection = [
  [-.5, .5], [.5, .5], [.5, -.5], [.24, -.5], [.24, .12], [-.24, .12], [-.24, -.5], [-.5, -.5],
] as const;

function trackGeometry(wing: SurfaceShape, u: number, hinge: SlatHinge) {
  const guide = point(wing, u, .047, .29);
  const span = new Vector3(0, -Math.sin(MathUtils.degToRad(wing.dihedralDeg)), Math.cos(MathUtils.degToRad(wing.dihedralDeg)));
  if (wing.side === -1) span.y *= -1;
  const size = point(wing, u, aftChord, .5).x - point(wing, u, 0, .5).x;
  const width = clamp(.095 * size, .025, .060);
  const height = clamp(.071 * size, .017, .048);
  const trackPoint = (t: number) => guide.clone().sub(hinge.pivot).sub(slatTravel(new Vector3(), hinge.slide, t))
    .applyAxisAngle(hinge.axis, -t * hinge.angle).add(hinge.pivot);
  const rings = Array.from({ length: 19 }, (_, j) => {
    // The run begins inside the slat rib and retains an engaged tail at full travel.
    const t = lerp(-.22, 1.06, j / 18);
    const center = trackPoint(t);
    const tangent = trackPoint(t + .01).sub(trackPoint(t - .01)).normalize();
    const up = span.clone().cross(tangent).normalize();
    const lateral = tangent.clone().cross(up).normalize();
    return trackSection.map(([z, y]) => center.clone().addScaledVector(lateral, z * width).addScaledVector(up, y * height));
  });
  const contour = trackSection.map(([z, y]) => new Vector2(z, y));
  return closedLoft(rings, [contour, contour], true);
}

function spanSeam(nose: number, aft: number, wingWidth: number, u: number): Seam {
  return [u, u + (aft - nose) / wingWidth];
}

export function a320NeoSlats(wing: SurfaceShape, uSide: number, uTip: number, engZ: number, wingWidth: number) {
  const fixed: BufferGeometry[] = [];
  const moving: BufferGeometry[] = [];
  const side = wing.side ?? 1;
  // Airbus AC A320 top view, traced in data/ac/a320-ac.json (neo_top lines
  // 45, 50–52, 67). The break follows the pylon, the panel stations scale
  // with the exposed wing, and the scarfed ends follow the drawn parting lines.
  const length = uTip - uSide;
  const pylon = clamp(engZ / wingWidth, uSide + .15 * length, uTip - .25 * length);
  const pylonIn = pylon - Math.min(.290 / wingWidth, .075 * length);
  const pylonOut = pylon + Math.min(.454 / wingWidth, .075 * length);
  const start = uSide + (pylonIn - uSide) * .084;
  const end = lerp(pylonOut, uTip, .991);
  const root = spanSeam(2.275, 2.259, wingWidth, start);
  const inboard = spanSeam(5.460, 5.242, wingWidth, pylonIn);
  const outboard = spanSeam(6.204, 6.202, wingWidth, pylonOut);
  const outerStations = [
    spanSeam(9.211, 9.022, wingWidth, lerp(pylonOut, end, .296)),
    spanSeam(11.767, 11.572, wingWidth, lerp(pylonOut, end, .547)),
    spanSeam(14.282, 14.106, wingWidth, lerp(pylonOut, end, .794)),
    spanSeam(16.376, 16.194, wingWidth, end),
  ];
  const tip = outerStations[3];

  function fixedPiece(name: string, from: Seam, to: Seam, section: Profile) {
    const g = sectionGeometry(wing, from, to, section);
    g.name = name;
    g.userData.side = side;
    g.userData.wingFinish = "skin";
    fixed.push(g);
  }
  fixedPiece("neo-slat-root-shroud", [uSide, uSide], root, fullNose);
  fixedPiece("neo-slat-inboard-fixed-nose", root, inboard, fixedNose);
  fixedPiece("neo-slat-pylon-shroud", inboard, outboard, fullNose);
  fixedPiece("neo-slat-outboard-fixed-nose", outboard, tip, fixedNose);
  fixedPiece("neo-slat-tip-shroud", tip, [uTip, uTip], fullNose);

  const limits: [Seam, Seam][] = [
    [root, inboard], [outboard, outerStations[0]], [outerStations[0], outerStations[1]],
    [outerStations[1], outerStations[2]], [outerStations[2], tip],
  ];
  const offset = new Vector3(-2.2, -.3, 0);
  let trackNumber = 0;
  for (const [i, [first, last]] of limits.entries()) {
    const seam = Math.min(.006 / wingWidth, (last[0] - first[0]) * .075);
    const from: Seam = [first[0] + seam, first[1] + seam];
    const to: Seam = [last[0] - seam, last[1] - seam];
    const middle = (from[0] + to[0]) / 2;
    const pivot = point(wing, from[1], aftChord, .55);
    const localChord = point(wing, middle, 1, .5).x - point(wing, middle, 0, .5).x;
    const hinge: SlatHinge = {
      kind: "slat",
      neo: true,
      pivot,
      axis: point(wing, to[1], aftChord, .55).sub(pivot).normalize(),
      angle: MathUtils.degToRad(side * 27),
      // Travel scales with the section and clears the fixed cove through the arc.
      slide: new Vector3(-.064 * localChord, -.043 * localChord, 0),
    };
    const panel = sectionGeometry(wing, from, to, skin);
    // Normalised seam coordinates follow the scarf of each individual panel.
    const uv = panel.getAttribute("uv");
    const panelUVs: number[] = [];
    for (let j = 0; j < uv.count; j++) {
      const t = uv.getY(j) / aftChord;
      const left = lerp(from[0], from[1], t);
      const right = lerp(to[0], to[1], t);
      panelUVs.push((uv.getX(j) - left) / (right - left), t);
    }
    panel.setAttribute("panelUV", new Float32BufferAttribute(panelUVs, 2));
    panel.name = "slat-" + (i + 1);
    panel.userData = { side, hinge, offset, wingFinish: "slat", slatNumber: i + 1 };
    moving.push(panel);

    // ATA 57/27: tracks 1 and 4 are passive. Tracks 2, 3 and 5–12 are driven.
    const tracks = i === 0 ? [.16, .37, .63, .85] : [.22, .76];
    for (const t of tracks) {
      const near = lerp(from[0], from[1], .047 / aftChord);
      const far = lerp(to[0], to[1], .047 / aftChord);
      const rail = trackGeometry(wing, lerp(near, far, t), hinge);
      rail.name = "neo-slat-track-" + ++trackNumber;
      rail.userData = { side, hinge, offset, wingFinish: "steel", trackNumber, driven: trackNumber !== 1 && trackNumber !== 4 };
      moving.push(rail);
    }
  }
  return { fixed, moving };
}
