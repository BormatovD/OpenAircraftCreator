import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { EnginePiece } from "./shapes.ts";

// CFM's LEAP-1A familiarization identifies the spinner and 18 blades. The swept
// silhouette, titanium leading-edge covers and painted spinner follow public
// LEAP-1A imagery. The loft stations are visual estimates, not CFM section data.
const sections = [
  // Radius, axial leading / trailing edge, azimuth at leading / trailing edge,
  // half thickness and camber. Lengths are fractions of fan radius.
  [.254, -.161, .152, -8, 11, .019, .025],
  [.405, -.137, .146, -11, 8, .016, .027],
  [.525, -.108, .141, -15, 5, .013, .028],
  [.670, -.089, .132, -20, 1, .010, .025],
  [.795, -.080, .115, -23, -2, .008, .021],
  [.910, -.077, .096, -22, -2, .006, .016],
  [.992, -.073, .079, -20, -1, .004, .011],
] as const;

const spinnerRadiusRatio = .25;
const spinnerNoseRoundness = .155;

function spinnerStation(fraction: number, length: number): number {
  const offset = Math.hypot(fraction, spinnerNoseRoundness) - spinnerNoseRoundness;
  const scale = Math.hypot(1, spinnerNoseRoundness) - spinnerNoseRoundness;
  return .10 * length * offset / scale;
}

function axialLathe(profile: ReadonlyArray<readonly [number, number]>): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), 96).rotateZ(-Math.PI / 2);
}

function bladeSurfaces(radius: number, fanStation: number): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const positions: number[] = [];
  const carbon: number[] = [];
  const titanium: number[] = [];
  const rowsBetweenSections = 3;
  const perimeter = 28;
  const edgePanels = 2;
  const lastRow = (sections.length - 1) * rowsBetweenSections;
  for (let row = 0; row <= lastRow; row++) {
    const section = Math.min(sections.length - 2, Math.floor(row / rowsBetweenSections));
    const fraction = row / rowsBetweenSections - section;
    // Cubic interpolation maintains a continuous sweep at the tip turn.
    const [span, lead, trail, leadDeg, trailDeg, thickness, camber] = sections[section].map((a, i) => {
      const b = sections[section + 1][i];
      const da = section ? .5 * (b - sections[section - 1][i]) : b - a;
      const db = section + 2 < sections.length ? .5 * (sections[section + 2][i] - a) : b - a;
      const t = fraction;
      return a + t * (da + t * (3*(b-a)-2*da-db + t*(2*(a-b)+da+db)));
    });
    const axialChord = trail - lead;
    const arcChord = span * THREE.MathUtils.degToRad(trailDeg - leadDeg);
    const chord = Math.hypot(axialChord, arcChord);
    for (let panel = 0; panel < perimeter; panel++) {
      const angle = 2 * Math.PI * panel / perimeter;
      const chordFraction = (1 - Math.cos(angle)) / 2;
      const camberOffset = camber * Math.sin(Math.PI * chordFraction);
      const thicknessOffset = thickness * Math.sin(angle) * (1 - .55 * chordFraction);
      const lift = camberOffset + thicknessOffset;
      const x = lead + axialChord * chordFraction - lift * arcChord / chord;
      const theta = THREE.MathUtils.degToRad(leadDeg) + (arcChord * chordFraction + lift * axialChord / chord) / span;
      positions.push(fanStation + radius * x, radius * span * Math.cos(theta), radius * span * Math.sin(theta));
    }
  }

  for (let row = 0; row < lastRow; row++) {
    for (let panel = 0; panel < perimeter; panel++) {
      const band = panel < edgePanels || panel >= perimeter - edgePanels ? titanium : carbon;
      const a = row * perimeter + panel;
      const b = row * perimeter + (panel + 1) % perimeter;
      band.push(a, b, a + perimeter, b, b + perimeter, a + perimeter);
    }
  }
  for (let panel = 1; panel < perimeter - 1; panel++) {
    const tip = lastRow * perimeter;
    carbon.push(0, panel + 1, panel, tip, tip + panel, tip + panel + 1);
  }

  // Calculate the shared normals before splitting the titanium and composite.
  // This keeps their finish boundary flush on the same curved blade surface.
  const blade = new THREE.BufferGeometry();
  blade.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  // Exclude the flat tip caps when computing the airfoil normals.
  blade.setIndex([...carbon.slice(0,-6*(perimeter-2)), ...titanium]);
  blade.computeVertexNormals();
  const normals = blade.getAttribute("normal");
  const surfaces = [carbon, titanium].map(indices => {
    const indicesByVertex = new Map<number, number>();
    const surfacePositions: number[] = [];
    const surfaceNormals: number[] = [];
    const coords: number[] = [];
    const newIndices = indices.map(vertex => {
      const existing = indicesByVertex.get(vertex);
      if (existing !== undefined) return existing;
      const index = indicesByVertex.size;
      indicesByVertex.set(vertex, index);
      coords.push((1 - Math.cos(2*Math.PI*(vertex % perimeter)/perimeter))/2,
        Math.floor(vertex/perimeter)/lastRow);
      surfacePositions.push(positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]);
      surfaceNormals.push(normals.getX(vertex), normals.getY(vertex), normals.getZ(vertex));
      return index;
    });
    const surface = new THREE.BufferGeometry();
    surface.setAttribute("position", new THREE.Float32BufferAttribute(surfacePositions, 3));
    surface.setAttribute("normal", new THREE.Float32BufferAttribute(surfaceNormals, 3));
    surface.setAttribute("uv", new THREE.Float32BufferAttribute(coords, 2));
    surface.setIndex(newIndices);
    return surface;
  });
  blade.dispose();
  return [surfaces[0], surfaces[1]];
}

function bladeRow(blade: THREE.BufferGeometry, count: number): THREE.BufferGeometry {
  const blades = Array.from({ length: count }, (_, i) => blade.clone().rotateX(2 * Math.PI * i / count));
  const row = mergeGeometries(blades)!;
  blades.forEach(geometry => geometry.dispose());
  blade.dispose();
  return row;
}

function spinnerSpiral(radius: number, length: number): THREE.BufferGeometry {
  // A single tapered, hooked stroke on the ogive. The stroke is built in front
  // projection, then placed on the curved surface with a small paint offset.
  const positions: number[] = [];
  const indices: number[] = [];
  const samples = 90;
  const spinnerRadius = spinnerRadiusRatio * radius;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const theta = Math.PI - 4.65 * (1 - t);
    const r = .030 + .353 * Math.pow(t, 1.18);
    const halfWidth = (.063 - .051 * t) * Math.pow(Math.sin(Math.PI * t), .48);
    for (const edge of [-1, 1]) {
      const frac = r + edge * halfWidth;
      positions.push(spinnerStation(frac, length) - .0014 * radius,
        spinnerRadius * frac * Math.cos(theta), spinnerRadius * frac * Math.sin(theta));
    }
    if (i < samples) {
      const start = 2 * i;
      indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
    }
  }
  const spiral = new THREE.BufferGeometry();
  spiral.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  spiral.setIndex(indices);
  spiral.computeVertexNormals();
  return spiral;
}

export function leap1aFan(radius: number, length: number, bladeCount: number): EnginePiece[] {
  const spinnerRadius = spinnerRadiusRatio * radius;
  const spinner = axialLathe(Array.from({ length: 41 }, (_, i) => {
    const fraction = i / 40;
    return [spinnerRadius * fraction, spinnerStation(fraction, length)] as const;
  }));
  const disk = axialLathe([
    [0, .10 * length], [spinnerRadius, .10 * length], [.258 * radius, .105 * length],
    [.270 * radius, .111 * length], [.273 * radius, .130 * length], [.274 * radius, .168 * length],
    [.263 * radius, .188 * length], [.223 * radius, .188 * length], [0, .174 * length],
  ]);
  const [carbon, edge] = bladeSurfaces(radius, .14 * length);

  const piece = (geometry: THREE.BufferGeometry, tone: EnginePiece["tone"], finish: string, offset: number): EnginePiece => {
    geometry.name = "leap1a-fan-" + finish;
    geometry.userData.leapFinish = finish;
    return { geometry, tone, spin: "lp", offset: new THREE.Vector3(offset, 0, 0) };
  };
  return [
    piece(spinner, "fanSpinner", "spinner", -1.6),
    piece(spinnerSpiral(radius, length), "fanSpinner", "spiral", -1.6),
    piece(disk, "detailDark", "disk", -1.2),
    piece(bladeRow(carbon, bladeCount), "fanBlade", "composite", -1.2),
    piece(bladeRow(edge, bladeCount), "detailSteel", "titanium", -1.2),
  ];
}
