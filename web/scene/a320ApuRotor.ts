import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type Finish = "steel" | "alloy" | "dark" | "hot" | "brass" | "ceramic" | "iron";
type Meridian = ReadonlyArray<readonly [x: number, radius: number]>;
type FoilSection = readonly [radius: number, leading: number, trailing: number,
  leadingArc: number, trailingArc: number, halfThickness: number, camber: number];

const turn = 2 * Math.PI;

function combine(parts: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return geometry;
}

// Closed meridian, in clockwise order in the (x, radius) plane. The section
// is left open towards -Z, with actual solid faces at both cut edges.
function shell(profile: Meridian, section = false, segments = section ? 36 : 52) {
  const points = profile.map(([x, r]) => new THREE.Vector2(r, x));
  const geometry = new THREE.LatheGeometry([...points, points[0]], segments,
    section ? -Math.PI / 2 : 0, section ? Math.PI : turn).rotateZ(-Math.PI / 2);
  geometry.deleteAttribute("uv");
  // Match the normals at the duplicated start and end of the meridian loop.
  const normals = geometry.getAttribute("normal");
  const normal = new THREE.Vector3();
  const endNormal = new THREE.Vector3();
  for (let sector = 0; sector <= segments; sector++) {
    const start = sector * (profile.length + 1);
    const end = start + profile.length;
    normal.fromBufferAttribute(normals, start).add(endNormal.fromBufferAttribute(normals, end)).normalize();
    normals.setXYZ(start, normal.x, normal.y, normal.z);
    normals.setXYZ(end, normal.x, normal.y, normal.z);
  }
  if (!section) return geometry;

  const meridian = profile.map(([x, r]) => new THREE.Vector2(x, r));
  const triangles = THREE.ShapeUtils.triangulateShape(meridian, []);
  const position: number[] = [];
  const cutNormals: number[] = [];
  const indices: number[] = [];
  for (const sign of [1, -1]) {
    const offset = position.length / 3;
    for (const [x, r] of profile) {
      position.push(x, sign * r, 0);
      cutNormals.push(0, 0, -1);
    }
    for (const [a, b, c] of triangles) {
      const [ax, ar] = profile[a];
      const [bx, br] = profile[b];
      const [cx, cr] = profile[c];
      const cross = (bx - ax) * (cr - ar) - (br - ar) * (cx - ax);
      indices.push(offset + a, offset + (sign * cross < 0 ? b : c), offset + (sign * cross < 0 ? c : b));
    }
  }
  const cuts = new THREE.BufferGeometry();
  cuts.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  cuts.setAttribute("normal", new THREE.Float32BufferAttribute(cutNormals, 3));
  cuts.setIndex(indices);
  return combine([geometry, cuts]);
}

function ring(x0: number, x1: number, inner: number, outer: number, section = false) {
  const bevel = Math.min(.0016, (outer - inner) / 4, (x1 - x0) / 4);
  return shell([[x0, inner], [x0, outer - bevel], [x0 + bevel, outer], [x1 - bevel, outer],
    [x1, outer - bevel], [x1, inner]], section);
}

// A closed airfoil with a rounded leading edge and finer trailing edge. The
// root and tip faces have their own vertices to retain the blade edge.
function foil(sections: readonly FoilSection[], perimeter = 16) {
  const position: number[] = [];
  const indices: number[] = [];
  for (const [r, lead, trail, leadArc, trailArc, thickness, camber] of sections) {
    const dx = trail - lead;
    const da = trailArc - leadArc;
    const chord = Math.hypot(dx, da);
    for (let point = 0; point < perimeter; point++) {
      const angle = turn * point / perimeter;
      const u = (1 - Math.cos(angle)) / 2;
      const rise = camber * Math.sin(Math.PI * u) + thickness * Math.sin(angle) * Math.sqrt(1 - u);
      const x = lead + u * dx - rise * da / chord;
      const azimuth = (leadArc + u * da + rise * dx / chord) / r;
      position.push(x, r * Math.cos(azimuth), r * Math.sin(azimuth));
    }
  }
  const last = sections.length - 1;
  const trailing = perimeter / 2;
  const trailingCopies = position.length / 3;
  for (let row = 0; row <= last; row++) {
    const offset = (row * perimeter + trailing) * 3;
    position.push(...position.slice(offset, offset + 3));
  }
  for (let row = 0; row < last; row++) {
    for (let point = 0; point < perimeter; point++) {
      const a = point === trailing ? trailingCopies + row : row * perimeter + point;
      const b = row * perimeter + (point + 1) % perimeter;
      const c = point === trailing ? a + 1 : a + perimeter;
      indices.push(a, b, c, b, b + perimeter, c);
    }
  }
  for (const row of [0, last]) {
    const cap = position.length / 3;
    position.push(...position.slice(3 * row * perimeter, 3 * (row + 1) * perimeter));
    const projected = Array.from({ length: perimeter }, (_, i) => {
      const index = 3 * (cap + i);
      return new THREE.Vector2(position[index], Math.atan2(position[index + 2], position[index + 1]));
    });
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(projected, [])) {
      const pa = projected[a], pb = projected[b], pc = projected[c];
      const cross = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x);
      const correct = row === 0 ? cross > 0 : cross < 0;
      indices.push(cap + a, cap + (correct ? b : c), cap + (correct ? c : b));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function bladeRow(blade: THREE.BufferGeometry, count: number, span = turn, phase = 0) {
  const row = combine(Array.from({ length: count }, (_, i) => blade.clone().rotateX(phase + i * span / count)));
  blade.dispose();
  return row;
}

function impeller(inlet: number, direction: 1 | -1, radius: number, depth: number, bladeCount: number) {
  const root = .046;
  const rim = (u: number) => root + u * (radius - root);
  const face = (u: number) => inlet + direction * depth * Math.sin(u * Math.PI / 2) ** 1.45;
  const eye = (u: number) => .024 - .002 * Math.sin(Math.PI * u);
  const faceStations = Array.from({ length: 19 }, (_, i) => i / 18);
  const discProfile: [number, number][] = [
    [inlet, .030], ...faceStations.map((u): [number, number] => [face(u), rim(u)]),
    [face(1) + direction * .006, radius], [face(1) + direction * .009, radius - .002],
    [face(1) + direction * .011, radius - .025], [face(.5) + direction * .039, .077],
    [face(.5) + direction * .039, .035], [face(.5) + direction * .039, .030],
  ];
  const disk = shell(direction > 0 ? discProfile : discProfile.reverse());

  const impellerFoil = (start: number) => foil(Array.from({ length: 8 }, (_, i): FoilSection => {
    const u = start + (1 - start) * i / 7;
    const r = rim(u) - .0005 * i / 7;
    const sweep = r * direction * (-.27 * u - .27 * u * u);
    const leading = face(u) - direction * eye(u);
    const trailing = face(u) + direction * .0016;
    return [r, leading, trailing, sweep, sweep + direction * (.007 + .006 * u),
      .0024 - .0014 * u, direction * .0035];
  }));
  const blades = combine([
    bladeRow(impellerFoil(0), bladeCount),
    bladeRow(impellerFoil(.5), bladeCount, turn, Math.PI / bladeCount),
  ]);

  const shroudInner: [number, number][] = Array.from({ length: 12 }, (_, i) => {
    const u = .36 + .64 * i / 11;
    return [face(u) - direction * (eye(u) + .0028), rim(u) + .0013];
  });
  const shroudOuter = shroudInner.map(([x, r]): [number, number] => [x - direction * .004, r + .0015]).reverse();
  const shroudProfile = [...shroudInner, ...shroudOuter];
  const shroud = shell(direction > 0 ? shroudProfile.reverse() : shroudProfile, true);

  const discharge = (offset: number) => face(1) + direction * offset;
  const diffuser = combine([[-.028, -.024], [.003, .008]].map(([a, b]) => {
    const walls = [discharge(a), discharge(b)];
    return ring(Math.min(...walls), Math.max(...walls), radius + .001, .228, true);
  }));
  const diffuserVanes = bladeRow(foil([
    [radius + .002, discharge(-.026), discharge(.004), -.008, .005, .002, .002],
    [.219, discharge(-.026), discharge(.004), -.002, .009, .0017, .002],
    [.227, discharge(-.026), discharge(.004), .003, .012, .0012, .002],
  ], 14), 14, Math.PI, .11);
  return { disk, blades, shroud, diffuser, diffuserVanes };
}

function turbineBlades(start: number, root: number, tip: number, chord: number, phase: number, count: number) {
  const blade = foil(Array.from({ length: 5 }, (_, i): FoilSection => {
    const u = i / 4;
    return [root + u * (tip - root), start + .006 * u * u, start + chord - .004 * u,
      -.008 - .007 * u, .016 - .009 * u, .0034 - .002 * u, .0045 - .002 * u];
  }));
  return bladeRow(blade, count, turn, phase);
}

function nozzleGuideVanes(start: number, root: number, tip: number, chord: number, count: number) {
  const vanes = foil(Array.from({ length: 5 }, (_, i): FoilSection => {
    const u = i / 4;
    return [root + u * (tip - root), start - .004 * u, start + chord + .001 * u,
      .010 + .002 * u, -.010 - .007 * u, .0031 - .0013 * u, -.004];
  }));
  return bladeRow(vanes, count, Math.PI, .13);
}

// Honeywell CLEEN Phase I report, Figure 2 of the 131-9[A] test appendix.
// This educational cutaway follows the published layout. The axial stations,
// running clearances and airfoil sections are visual estimates in metres.
export function a320ApuRotor(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const add = (name: string, finish: Finish, geometry: THREE.BufferGeometry, rotates = false) => {
    geometry.name = name;
    geometry.userData.apuFinish = finish;
    if (rotates) geometry.userData.apuRotor = true;
    parts.push(geometry);
  };

  add("APU single spool shaft", "steel", shell([
    [.455, .008], [.455, .026], [.458, .029], [.545, .029], [.549, .032], [.580, .032],
    [.584, .036], [.664, .036], [.671, .032], [.805, .032], [.811, .030], [.970, .030],
    [.979, .033], [1.124, .033], [1.129, .038], [1.402, .038], [1.411, .032], [1.481, .032], [1.481, .008],
  ]), true);
  add("Drive coupling grooves", "iron", combine(Array.from({ length: 12 }, (_, i) => {
    const geometry = new THREE.BoxGeometry(.035, .004, .008).translate(.489, .029, 0).rotateX(i * turn / 12);
    geometry.deleteAttribute("uv");
    return geometry;
  })), true);
  add("Spool bearing inner races", "steel", combine([
    ring(.517, .544, .028, .038), ring(1.116, 1.142, .032, .046),
  ]), true);
  add("Spool bearing outer races", "iron", combine([
    ring(.516, .545, .044, .059, true), ring(1.115, 1.143, .052, .068, true),
  ]));
  add("Bearing seal cartridges", "brass", combine([
    ring(.516, .522, .0387, .050, true), ring(.539, .545, .0387, .050, true),
    ring(1.115, 1.121, .0467, .059, true), ring(1.137, 1.143, .0467, .059, true),
  ]));

  const load = impeller(.713, -1, .204, .079, 12);
  const power = impeller(1.017, 1, .204, .069, 13);
  add("Load compressor impeller disc", "alloy", load.disk, true);
  add("Load compressor impeller blades and splitters", "steel", load.blades, true);
  add("Load compressor shroud and diffuser walls", "dark", combine([load.shroud, load.diffuser]));
  add("Load compressor diffuser vanes", "alloy", load.diffuserVanes);
  add("Load compressor inlet guide vanes", "steel", bladeRow(foil([
    [.048, .768, .743, .008, -.005, .0020, .0029],
    [.066, .767, .742, .007, -.006, .0020, .0029],
    [.091, .765, .740, .006, -.007, .0018, .0028],
    [.114, .762, .737, .004, -.008, .0015, .0028],
    [.137, .759, .734, .002, -.009, .0014, .0027],
  ]), 16));
  add("Load compressor guide vane support rings", "alloy", combine([
    ring(.737, .770, .038, .049), ring(.730, .764, .135, .145, true),
  ]));

  add("Power compressor impeller disc", "alloy", power.disk, true);
  add("Power compressor impeller blades and splitters", "steel", power.blades, true);
  add("Power compressor shroud and diffuser walls", "dark", combine([power.shroud, power.diffuser]));
  add("Power compressor diffuser vanes", "alloy", power.diffuserVanes);

  // The aft dome feeds the outer liner, which sends the flow forward before
  // the head-end turn into the first turbine nozzle on the inner diameter.
  add("Power compressor discharge transition", "dark", shell([
    [1.087, .225], [1.096, .225], [1.104, .224], [1.129, .223], [1.172, .223],
    [1.345, .223], [1.378, .221], [1.398, .219], [1.413, .213], [1.420, .206],
    [1.419, .202], [1.412, .209], [1.398, .215], [1.377, .217], [1.344, .219],
    [1.172, .219], [1.129, .219], [1.103, .220], [1.095, .221], [1.087, .221],
  ], true));
  add("Combustor annular outer liner", "hot", shell([
    [1.135, .165], [1.135, .180], [1.145, .198], [1.161, .208], [1.183, .211],
    [1.233, .211], [1.239, .214], [1.275, .214], [1.281, .213], [1.322, .213],
    [1.365, .210], [1.389, .206], [1.408, .198], [1.419, .186], [1.423, .177],
    [1.423, .163], [1.419, .163], [1.418, .177], [1.413, .188], [1.403, .196],
    [1.388, .201], [1.364, .206], [1.321, .209], [1.185, .207], [1.162, .204],
    [1.148, .195], [1.139, .179], [1.139, .165],
  ], true));
  add("Combustor inner return liner", "hot", shell([
    [1.143, .145], [1.146, .155], [1.155, .162], [1.172, .166], [1.194, .169],
    [1.228, .171], [1.294, .171], [1.355, .169], [1.414, .165], [1.428, .162],
    [1.441, .157], [1.453, .151], [1.457, .144], [1.451, .144], [1.442, .152],
    [1.426, .157], [1.409, .160], [1.352, .165], [1.294, .167], [1.227, .167],
    [1.193, .165], [1.173, .162], [1.157, .158], [1.149, .151], [1.147, .145],
  ], true));
  add("Combustor liner mounting bands", "iron", combine([
    ring(1.178, 1.185, .2105, .217, true), ring(1.277, 1.283, .2125, .219, true),
    ring(1.363, 1.370, .2075, .216, true), ring(1.416, 1.424, .179, .187, true),
  ]));

  add("First turbine nozzle guide vanes", "ceramic", nozzleGuideVanes(1.180, .078, .1485, .034, 12));
  add("Second turbine nozzle guide vanes", "ceramic", nozzleGuideVanes(1.281, .090, .1555, .035, 13));
  add("Turbine nozzle platforms and blade shrouds", "hot", combine([
    ring(1.174, 1.218, .075, .080, true), ring(1.177, 1.271, .147, .154, true),
    ring(1.277, 1.321, .086, .092, true), ring(1.277, 1.391, .154, .161, true),
  ]));
  add("First turbine wheel disc", "iron", shell([
    [1.214, .035], [1.214, .055], [1.221, .078], [1.220, .088], [1.222, .090],
    [1.264, .090], [1.269, .084], [1.267, .063], [1.277, .047], [1.277, .035],
  ]), true);
  add("First turbine wheel blades", "hot", turbineBlades(1.222, .089, .145, .042, 0, 31), true);
  add("Second turbine wheel disc", "iron", shell([
    [1.292, .035], [1.292, .050], [1.322, .070], [1.327, .096], [1.330, .101],
    [1.376, .101], [1.381, .093], [1.378, .068], [1.387, .050], [1.387, .035],
  ]), true);
  add("Second turbine wheel blades", "hot", turbineBlades(1.329, .100, .152, .047, .05, 35), true);
  add("Exhaust centrebody", "hot", shell([
    [1.382, .036], [1.382, .061], [1.387, .068], [1.406, .066], [1.435, .059],
    [1.464, .047], [1.484, .033], [1.498, .019], [1.505, .011], [1.505, .007],
    [1.494, .007], [1.476, .025], [1.449, .043], [1.421, .050], [1.391, .052], [1.391, .036],
  ]), true);
  return parts;
}
