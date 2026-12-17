import * as THREE from "three";
import { fuselageHalfWidthAt, type FuselageShape } from "./shapes.ts";

type HoldKind = "forward" | "aft" | "bulk";
type AddPart = (parts: THREE.BufferGeometry[], finish: string, role: string) => void;
type Point = [number, number, number];

function box(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  const part = new THREE.BoxGeometry(dx, dy, dz).translate(x, y, z);
  part.clearGroups();
  return part;
}

function patch(a: Point, b: Point, c: Point, d: Point, reverse = false) {
  const part = new THREE.BufferGeometry();
  part.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
  part.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  part.setIndex(reverse ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
  part.computeVertexNormals();
  return part;
}

function flatPatch(x0: number, x1: number, y: number, z0: number, z1: number, downward = false) {
  return patch([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], downward);
}

export function holdInterior(f: FuselageShape, kind: HoldKind, cx: number, width: number,
  y0: number, y1: number, add: AddPart, containerSystem = true, inwardHatch = false) {
  const bulk = kind === "bulk";
  const floor = Math.min(y0, y1) + .022;
  const ceiling = containerSystem ? -.585 : y1 + .035;
  // End this local cutaway before the electrical bay and the wing fairing.
  const radius = bulk ? 1.15 : 1.337;
  const xStart = cx - radius;
  const xEnd = cx + radius;
  const bays = bulk ? 4 : 6;

  // Chamfered lower walls follow the underfloor envelope. Keep a service void behind the lining.
  const h = ceiling - floor;
  const heights = [floor, floor + .20 * h, floor + .48 * h, ceiling];
  const setbacks = [.188, .095, .139, .154];
  const side = (x: number, level: number) => fuselageHalfWidthAt(f, x, heights[level]) - setbacks[level];
  const wallPoint = (x: number, level: number, inset = 0): Point =>
    [x, heights[level], side(x, level) - inset];

  const ceilingPanels: THREE.BufferGeometry[] = [];
  const sidePanels: THREE.BufferGeometry[] = [];
  const lowerPanels: THREE.BufferGeometry[] = [];
  const joins: THREE.BufferGeometry[] = [];
  const deck: THREE.BufferGeometry[] = [];
  const floorJoints: THREE.BufferGeometry[] = [];

  for (let i = 0; i < bays; i++) {
    const xa = xStart + (xEnd - xStart) * i / bays;
    const xb = xStart + (xEnd - xStart) * (i + 1) / bays;
    const topA = side(xa, 3), topB = side(xb, 3);
    const bottomA = side(xa, 0), bottomB = side(xb, 0);
    // The inward-opening hatch stows in the upper shoulder recess.
    const cutout=inwardHatch&&xb>cx-width/2-.07&&xa<cx+width/2+.07;
    const edgeA=cutout?Math.max(-topA,.18):-topA,edgeB=cutout?Math.max(-topB,.18):-topB;
    ceilingPanels.push(patch([xa, ceiling, edgeA], [xa, ceiling, topA],
      [xb, ceiling, topB], [xb, ceiling, edgeB], true));
    deck.push(patch([xa, floor, -bottomA], [xa, floor, bottomA],
      [xb, floor, bottomB], [xb, floor, -bottomB]));

    for (let level = 0; level < heights.length - 1; level++) {
      const panels = level === 0 ? lowerPanels : sidePanels;
      panels.push(patch(wallPoint(xa, level), wallPoint(xb, level), wallPoint(xb, level + 1),
        wallPoint(xa, level + 1), true));
      if (i > 0) joins.push(patch(wallPoint(xa - .006, level, .002),
        wallPoint(xa + .006, level, .002), wallPoint(xa + .006, level + 1, .002),
        wallPoint(xa - .006, level + 1, .002), true));
    }
    const edge = Math.min(bottomA, bottomB) - .026;
    floorJoints.push(flatPatch(xa + .009, xa + .015, floor + .001, -edge, edge));
    if (i > 0 && !cutout) joins.push(flatPatch(xa - .004, xa + .004, ceiling - .001, -topA + .018, topA - .018, true));
  }
  // Return the lining along the right side to both jambs.
  for (const sign of [-1, 1]) {
    const outer = cx + sign * radius, inner = cx + sign * (width / 2 + .008);
    const near = (x: number, k: number): Point => [x, heights[k], -side(x, k)];
    for (let k = 0; k < heights.length - 1; k++) {
      const wall = k === 0 ? lowerPanels : sidePanels;
      wall.push(patch(near(outer,k), near(inner,k), near(inner,k+1), near(outer,k+1), sign > 0));
      joins.push(patch(near(inner,k), near(inner,k+1),
        [inner, heights[k+1], -fuselageHalfWidthAt(f,inner,heights[k+1])+.02],
        [inner, heights[k], -fuselageHalfWidthAt(f,inner,heights[k])+.02]));
    }
  }
  add(ceilingPanels, "ivory", "hold-ceiling");
  add(sidePanels, "ivory", "hold-lining");
  add(lowerPanels, "warm", "hold-kick-panels");
  add(deck, "warm", "hold-floor");
  add(joins, "trim", "hold-panel-joints");
  add(floorJoints, "trim", "hold-floor-joints");

  for (const [i, x] of [xStart, xEnd].entries()) {
    const lining: THREE.BufferGeometry[] = [];
    for (let level = 0; level < heights.length - 1; level++) {
      const lower = heights[level], upper = heights[level + 1];
      const z0 = side(x, level), z1 = side(x, level + 1);
      lining.push(patch([x, lower, -z0], [x, upper, -z1], [x, upper, z1], [x, lower, z0], i === 1));
    }
    add(lining, "warm", "hold-end-lining");
    const half = side(x, 0) - .015;
    add([box(x + (i === 0 ? .010 : -.010), floor + .055, 0, .020, .095, 2 * half)], "trim", "hold-end-scuff-strip");
  }

  const lamps: THREE.BufferGeometry[] = [];
  const lampRims: THREE.BufferGeometry[] = [];
  for (const x of [cx - radius * .55, cx + radius * .55]) {
    lampRims.push(box(x, ceiling - .013, .42, .42, .026, .095));
    lamps.push(box(x, ceiling - .027, .42, .367, .009, .067));
  }
  add(lampRims, "trim", "hold-light-housings");
  add(lamps, "ivory", "hold-light-diffusers");

  if (bulk || !containerSystem) {
    const sockets: THREE.BufferGeometry[] = [];
    const plates: THREE.BufferGeometry[] = [];
    for (const offset of [-.78, -.39, 0, .39, .78]) {
      const x = cx + offset;
      const z = side(x, 0) - .075;
      for (const s of [-1, 1]) {
        plates.push(box(x, floor + .004, s * z, .077, .008, .053));
        sockets.push(box(x, floor + .009, s * z, .040, .003, .026));
      }
    }
    add(plates, "steel", "bulk-tie-down-plates");
    add(sockets, "shadow", "bulk-tie-down-sockets");
    return;
  }

  // Optional lower deck CLS. Airbus Safety First, “A320 Family cargo Containers/pallets movement”,
  // fig. 1: transverse ball mat at the entrance, longitudinal roller tracks and XZ restraints.
  const matWidth = Math.min(width * .86, 1.52);
  const matStart = cx - matWidth / 2;
  const matEnd = cx + matWidth / 2;
  const matHalf = Math.min(side(matStart, 0), side(matEnd, 0)) - .084;
  const shine: THREE.BufferGeometry[] = [];
  const recesses: THREE.BufferGeometry[] = [];
  const hardware: THREE.BufferGeometry[] = [];
  const stops: THREE.BufferGeometry[] = [];
  const driveRollers: THREE.BufferGeometry[] = [];

  for (let i = 0; i < 6; i++) {
    const z = -matHalf + (2 * matHalf / 6) * (i + .5);
    hardware.push(box(cx, floor + .006, z, matWidth, .012, 2 * matHalf / 6 - .009));
    for (let j = 0; j < 8; j++) {
      const x = matStart + matWidth * (j + .5) / 8;
      if ((j === 3 || j === 4) && i === 2) continue;
      recesses.push(new THREE.CircleGeometry(.025, 8).rotateX(-Math.PI / 2).translate(x, floor + .013, z));
      shine.push(new THREE.SphereGeometry(.016, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2)
        .translate(x, floor + .013, z));
    }
  }
  const driveZ = -matHalf / 6;
  recesses.push(box(cx, floor + .013, driveZ, .204, .017, .146));
  hardware.push(box(cx, floor + .011, driveZ, .251, .012, .194));
  const crossDrive = new THREE.CylinderGeometry(.036, .036, .143, 14)
    .rotateZ(Math.PI / 2).translate(cx, floor - .007, driveZ);
  crossDrive.clearGroups();
  driveRollers.push(crossDrive);

  for (const [xa, xb] of [[xStart + .04, matStart], [matEnd, xEnd - .04]]) {
    for (const z of [-.27, .27]) {
      recesses.push(box((xa + xb) / 2, floor + .008, z, xb - xa, .016, .107));
      for (const s of [-1, 1]) {
        hardware.push(box((xa + xb) / 2, floor + .016, z + s * .058, xb - xa, .025, .017));
      }
      for (let x = xa + .100; x < xb - .06; x += .193) {
        const roller = new THREE.CylinderGeometry(.025, .025, .093, 10)
          .rotateX(Math.PI / 2).translate(x, floor + .011, z);
        roller.clearGroups();
        shine.push(roller);
      }
    }
    // XZ latch on the centreline. The dark recess is visible around the folded pawls.
    const x = xa * .42 + xb * .58;
    hardware.push(box(x, floor + .007, 0, .227, .016, .123));
    recesses.push(box(x, floor + .018, 0, .166, .009, .072));
    stops.push(box(x + .044, floor + .028, 0, .062, .022, .059));
    hardware.push(box(x - .043, floor + .027, 0, .044, .017, .059));
  }

  for (const x of [cx - radius * .87, cx - radius * .666, cx + radius * .666, cx + radius * .87]) {
    const z = side(x, 0) - .116;
    for (const s of [-1, 1]) {
      hardware.push(box(x, floor + .020, s * z, .125, .039, .098));
      stops.push(box(x, floor + .051, s * (z + .024), .085, .047, .057));
    }
  }
  add(hardware, "steel", "hold-cls-ball-mat-and-rails");
  add(recesses, "shadow", "hold-cls-recesses");
  add(shine, "steel", "hold-cls-rollers-and-balls");
  add(stops, "trim", "hold-cls-guides-and-latches");
  add(driveRollers, "black", "hold-cls-power-drive-roller");
}
