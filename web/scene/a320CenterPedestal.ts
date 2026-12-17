import * as THREE from "three";
import { a320NeoPedestal } from "./a320NeoPedestal.ts";

type Tone =
  | "cockpitSlate"
  | "cockpitTrim"
  | "cockpitFace"
  | "cockpitGrip"
  | "cockpitMetal"
  | "cockpitMark"
  | "cockpitRed"
  | "cockpitAmber";

type Section = [x: number, top: number, topHalfWidth: number, bottomHalfWidth: number];
type Point = [x: number, y: number, z: number];
type Surface = (x: number) => number;

const DECK = -0.52;
const FORWARD_X = 2.30;
const BREAK_X = 2.70;
const AFT_X = 3.49;
const forwardTop: Surface = (x) => -0.155 - (x - FORWARD_X) * 0.275;
const aftTop: Surface = (x) => -0.28 + (x - BREAK_X) * 0.055;

function pedestalShell(sections: Section[]) {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const [x, top, upperWidth, lowerWidth] of sections) {
    vertices.push(
      x, DECK, -lowerWidth,
      x, DECK, lowerWidth,
      x, top - 0.025, upperWidth,
      x, top, upperWidth - 0.018,
      x, top, -upperWidth + 0.018,
      x, top - 0.025, -upperWidth,
    );
  }
  const sides = 6;
  for (let section = 0; section < sections.length - 1; section++) {
    for (let side = 0; side < sides; side++) {
      const current = section * sides + side;
      const next = section * sides + (side + 1) % sides;
      indices.push(current, current + sides, next + sides, current, next + sides, next);
    }
  }
  const last = (sections.length - 1) * sides;
  for (let side = 1; side < sides - 1; side++) {
    indices.push(0, side, side + 1, last, last + side + 1, last + side);
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  mesh.setIndex(indices);
  const flat = mesh.toNonIndexed();
  mesh.dispose();
  flat.computeVertexNormals();
  const { position, normal } = flat.attributes;
  const uv = [];
  for (let i = 0; i < position.count; i++) {
    const isEnd = Math.abs(normal.getX(i)) > 0.99;
    const isTopOrBottom = Math.abs(normal.getY(i)) > 0.65;
    const along = (position.getX(i) - FORWARD_X) / (AFT_X - FORWARD_X);
    const across = position.getZ(i) / 0.5 + 0.5;
    const height = (position.getY(i) - DECK) / 0.4;
    uv.push(isEnd ? across : along, isTopOrBottom ? across : height);
  }
  flat.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return flat;
}

/**
 * Static A320-214 pedestal. Layout and shapes are based on cockpit photographs.
 * Stations and cross-sections are fitted to the cabin model in metres.
 */
export function a320CenterPedestal(neo = false): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];

  function add(geometry: THREE.BufferGeometry, tone: Tone) {
    geometry.userData.tone = tone;
    out.push(geometry);
  }

  function box(
    point: Point, length: number, height: number, width: number, tone: Tone, pitch = 0,
  ) {
    const mesh = new THREE.BoxGeometry(length, height, width);
    mesh.rotateZ(pitch);
    mesh.translate(...point);
    add(mesh, tone);
  }

  function face(
    surface: Surface, x: number, z: number, length: number, width: number, tone: Tone,
    height = 0.007, lift = 0,
  ) {
    const pitch = Math.atan2(surface(x + 0.01) - surface(x - 0.01), 0.02);
    box([x, surface(x) + lift + height / 2, z], length, height, width, tone, pitch);
  }

  function marking(
    surface: Surface, x: number, z: number, length: number, width: number, lift: number, tone: Tone,
  ) {
    const pitch = Math.atan2(surface(x + 0.01) - surface(x - 0.01), 0.02);
    const mesh = new THREE.PlaneGeometry(length, width);
    mesh.rotateX(-Math.PI / 2);
    mesh.rotateZ(pitch);
    mesh.translate(x, surface(x) + lift, z);
    add(mesh, tone);
  }

  function shaft(start: Point, end: Point, radius: number, tone: Tone, segments = 8) {
    const origin = new THREE.Vector3(...start);
    const direction = new THREE.Vector3(...end).sub(origin);
    const mesh = new THREE.CylinderGeometry(radius, radius, direction.length(), segments);
    const rotation = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), direction.clone().normalize(),
    );
    mesh.applyQuaternion(rotation);
    mesh.translate(...origin.addScaledVector(direction, 0.5).toArray());
    add(mesh, tone);
  }

  function knob(surface: Surface, x: number, z: number, radius: number, tone: Tone) {
    const base = surface(x) + 0.008;
    shaft([x, base, z], [x, base + 0.014, z], radius, tone);
    marking(() => base + 0.0145, x + radius * 0.45, z, radius * 0.7, 0.0025, 0, "cockpitMark");
  }

  function fasteners(surface: Surface, x: number, z: number, dx: number, dz: number) {
    for (const along of [-dx, dx]) {
      for (const across of [-dz, dz]) {
        marking(surface, x + along, z + across, 0.0045, 0.0045, 0.009, "cockpitMetal");
      }
    }
  }

  if (neo) {
    add(pedestalShell([
      [FORWARD_X, forwardTop(FORWARD_X), .244, .215],
      [2.40, forwardTop(2.40), .254, .221],
      [BREAK_X, forwardTop(BREAK_X), .257, .228],
      [2.725, aftTop(2.725), .257, .228],
      [3.085, aftTop(3.085), .257, .222],
      [3.120, aftTop(3.120), .242, .211],
      [3.39, aftTop(3.39), .242, .207],
      [3.465, aftTop(3.465) - .010, .222, .198],
      [AFT_X, aftTop(AFT_X) - .043, .197, .191],
    ]), "cockpitSlate");
    for (const side of [-1, 1]) {
      face(forwardTop, 2.510, side * .241, .332, .011, "cockpitTrim", .010);
      face(aftTop, 2.905, side * .244, .360, .011, "cockpitTrim", .010);
      face(aftTop, 3.258, side * .226, .272, .011, "cockpitTrim", .010);
    }
    return [...out, ...a320NeoPedestal(forwardTop, aftTop)];
  }

  add(pedestalShell([
    [FORWARD_X, forwardTop(FORWARD_X), 0.229, 0.202],
    [2.40, forwardTop(2.40), 0.240, 0.210],
    [BREAK_X, forwardTop(BREAK_X), 0.248, 0.223],
    [2.725, aftTop(2.725), 0.248, 0.223],
    [3.39, aftTop(3.39), 0.242, 0.207],
    [3.465, aftTop(3.465) - 0.010, 0.222, 0.198],
    [AFT_X, aftTop(AFT_X) - 0.043, 0.197, 0.191],
  ]), "cockpitSlate");

  // Side trim follows the shell edges and breaks at the front-panel shoulder.
  for (const side of [-1, 1]) {
    const z = side * 0.220;
    face(forwardTop, 2.543, z, 0.299, 0.013, "cockpitTrim");
    face(aftTop, 3.068, z, 0.664, 0.012, "cockpitTrim");
    box([3.17, -0.437, side * 0.216], 0.380, 0.012, 0.011, "cockpitTrim");
  }
  face(aftTop, 3.418, 0, 0.035, 0.419, "cockpitTrim", 0.013);

  // The MCDUs flank the narrow central ECAM controls; displays sit forward
  // of the line select keys, mode keys and the alphanumeric key blocks.
  const keyTones: Tone[] = ["cockpitTrim", "cockpitGrip", "cockpitMetal"];
  for (const side of [-1, 1]) {
    const z = side * 0.129;
    face(forwardTop, 2.532, z, 0.313, 0.171, "cockpitTrim", 0.012);
    face(forwardTop, 2.532, z, 0.297, 0.156, "cockpitFace", 0.006, 0.012);
    face(forwardTop, 2.446, z, 0.102, 0.109, "cockpitGrip", 0.004, 0.018);
    face(forwardTop, 2.446, z, 0.085, 0.090, "cockpitFace", 0.0015, 0.022);
    for (let row = 0; row < 6; row++) {
      const x = 2.413 + row * 0.013;
      for (const col of [-1, 1]) {
        face(forwardTop, x, z + col * 0.066, 0.007, 0.011, "cockpitTrim", 0.003, 0.018);
      }
      marking(forwardTop, x, z + 0.022, 0.0024, row % 2 ? 0.033 : 0.026, 0.0245, "cockpitMark");
      marking(forwardTop, x + 0.003, z - 0.024, 0.0018, 0.018, 0.0245, "cockpitMetal");
    }
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 8; col++) {
        const x = 2.509 + row * 0.024;
        const zKey = z + 0.061 - col * 0.017 - (col >= 3 ? 0.005 : 0);
        const tone = row < 2 ? keyTones[0] : keyTones[col < 3 ? 2 : 1];
        face(forwardTop, x, zKey, 0.015, 0.012, tone, 0.004, 0.018);
        marking(forwardTop, x, zKey, 0.004, 0.0045, 0.023, "cockpitMark");
      }
    }
    fasteners((x) => forwardTop(x) + 0.010, 2.532, z, 0.140, 0.072);
  }
  face(forwardTop, 2.529, 0, 0.314, 0.067, "cockpitTrim", 0.009);
  for (let row = 0; row < 8; row++) {
    const x = 2.414 + row * 0.032;
    for (const z of [-0.020, 0, 0.020]) {
      face(forwardTop, x, z, 0.015, 0.013, "cockpitFace", 0.006, 0.009);
      marking(forwardTop, x, z, 0.003, 0.007, 0.016, "cockpitMark");
    }
  }

  // The shaped quadrant carries the thrust slots and the paired thrust and
  // reverse grips. Trim wheels stand outboard in the same transverse plane.
  const profile = new THREE.Shape();
  profile.moveTo(2.704, -0.280);
  profile.lineTo(3.013, -0.267);
  profile.lineTo(3.006, -0.197);
  profile.quadraticCurveTo(2.976, -0.139, 2.909, -0.117);
  profile.quadraticCurveTo(2.831, -0.085, 2.760, -0.132);
  profile.lineTo(2.714, -0.187);
  profile.closePath();
  const quadrant = new THREE.ExtrudeGeometry(profile, { depth: 0.202, bevelEnabled: false, curveSegments: 10 });
  quadrant.translate(0, 0, -0.101);
  add(quadrant, "cockpitTrim");

  const slot = [
    [2.752, -0.137], [2.774, -0.119], [2.805, -0.105], [2.837, -0.097],
    [2.869, -0.099], [2.901, -0.110], [2.933, -0.124], [2.960, -0.140], [2.982, -0.159],
  ] as const;
  for (const side of [-1, 1]) {
    const z = side * 0.051;
    for (let i = 0; i < slot.length - 1; i++) {
      const [x0, y0] = slot[i];
      const [x1, y1] = slot[i + 1];
      box([(x0 + x1) / 2, (y0 + y1) / 2 + 0.003, z], Math.hypot(x1 - x0, y1 - y0) + 0.002,
        0.008, 0.025, "cockpitFace", Math.atan2(y1 - y0, x1 - x0));
      marking(() => y0, x0, side * 0.084, 0.003, i % 2 ? 0.010 : 0.016, 0.010, "cockpitMark");
    }
    shaft([2.852, -0.116, z], [2.862, 0.005, z], 0.018, "cockpitFace");
    shaft([2.862, 0.005, z], [2.829, 0.081, z], 0.017, "cockpitFace");
    box([2.832, 0.094, z], 0.086, 0.045, 0.073, "cockpitGrip", -0.20);
    box([2.787, 0.070, z], 0.030, 0.033, 0.064, "cockpitMetal", -0.61);
    box([2.870, 0.101, z + side * 0.012], 0.018, 0.010, 0.020, "cockpitRed", -0.20);

    const trimX = 2.863;
    const trimY = -0.169;
    const trimZ = side * 0.141;
    shaft([trimX, trimY, trimZ - 0.017], [trimX, trimY, trimZ + 0.017], 0.111, "cockpitGrip", 32);
    shaft([trimX, trimY, trimZ - 0.021], [trimX, trimY, trimZ + 0.021], 0.032, "cockpitTrim", 16);
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      box([
        trimX + 0.107 * Math.cos(angle), trimY + 0.107 * Math.sin(angle), trimZ,
      ], 0.005, i % 4 === 0 ? 0.017 : 0.009, 0.035, "cockpitMark", angle);
    }

    const leverZ = side * 0.194;
    face(aftTop, 2.913, leverZ, 0.199, 0.035, "cockpitTrim", 0.013);
    face(aftTop, 2.910, leverZ, 0.137, 0.015, "cockpitFace", 0.005, 0.013);
    for (const x of [2.854, 2.889, 2.924, 2.959]) {
      marking(aftTop, x, side * 0.211, 0.003, 0.010, 0.014, "cockpitMark");
    }
    const leverY = aftTop(2.879);
    shaft([2.879, leverY + 0.010, leverZ], [2.861, leverY + 0.109, leverZ], 0.010, "cockpitMetal");
    if (side > 0) {
      // The captain's speedbrake knob is round; the opposite flap grip is broad and flat.
      shaft([2.861, leverY + 0.105, leverZ], [2.854, leverY + 0.139, leverZ], 0.023, "cockpitMark", 12);
    } else {
      box([2.857, leverY + 0.119, leverZ], 0.049, 0.021, 0.075, "cockpitMark", -0.13);
      box([2.849, leverY + 0.111, leverZ], 0.034, 0.016, 0.067, "cockpitTrim", -0.13);
    }
  }

  // Aft modules vary with airline fit. Each side has a radio and an audio panel.
  for (const side of [-1, 1]) {
    const z = side * 0.147;
    face(aftTop, 3.091, z, 0.121, 0.135, "cockpitFace");
    fasteners(aftTop, 3.091, z, 0.052, 0.060);
    for (const displayZ of [z - 0.028, z + 0.028]) {
      face(aftTop, 3.062, displayZ, 0.022, 0.047, "cockpitGrip", 0.004, 0.007);
      for (const offset of [-0.013, -0.004, 0.005, 0.014]) {
        marking(aftTop, 3.062, displayZ + offset, 0.008, 0.004, 0.012, "cockpitAmber");
      }
    }
    knob(aftTop, 3.117, z - side * 0.034, 0.016, "cockpitGrip");
    for (const offset of [-0.010, 0.011, 0.032]) {
      face(aftTop, 3.116, z + side * offset, 0.013, 0.013, "cockpitTrim", 0.005, 0.007);
    }

    face(aftTop, 3.230, z, 0.142, 0.135, "cockpitTrim");
    fasteners(aftTop, 3.230, z, 0.062, 0.060);
    for (const x of [3.195, 3.236, 3.267]) {
      for (const offset of [-0.044, -0.015, 0.015, 0.044]) {
        knob(aftTop, x, z + offset, 0.008, "cockpitGrip");
      }
    }
    face(aftTop, 3.356, z, 0.090, 0.135, "cockpitFace");
    if (side < 0) {
      face(aftTop, 3.341, z, 0.010, 0.105, "cockpitGrip", 0.005, 0.007);
      marking(aftTop, 3.357, z, 0.007, 0.081, 0.009, "cockpitMark");
    } else {
      for (const offset of [-0.040, 0, 0.040]) {
        knob(aftTop, 3.353, z + offset, 0.011, "cockpitGrip");
      }
    }
    fasteners(aftTop, 3.356, z, 0.037, 0.060);
  }

  // Distinct center panels below the quadrant stay visible between the radio stacks.
  face(aftTop, 3.050, 0, 0.063, 0.144, "cockpitTrim");
  for (const z of [-0.042, 0.042]) {
    face(aftTop, 3.046, z, 0.029, 0.027, "cockpitFace", 0.007, 0.007);
    face(aftTop, 3.042, z, 0.016, 0.020, "cockpitMark", 0.012, 0.014);
  }
  knob(aftTop, 3.060, 0, 0.013, "cockpitGrip");

  face(aftTop, 3.143, 0, 0.110, 0.140, "cockpitFace");
  face(aftTop, 3.115, 0, 0.020, 0.077, "cockpitGrip", 0.003, 0.007);
  for (const z of [-0.025, -0.008, 0.008, 0.025]) {
    marking(aftTop, 3.115, z, 0.010, 0.006, 0.011, "cockpitAmber");
  }
  for (const x of [3.145, 3.171]) {
    for (const z of [-0.046, -0.023, 0, 0.023, 0.046]) {
      face(aftTop, x, z, 0.014, 0.014, "cockpitTrim", 0.004, 0.007);
    }
  }

  face(aftTop, 3.252, 0, 0.089, 0.145, "cockpitTrim");
  knob(aftTop, 3.252, 0.038, 0.016, "cockpitGrip");
  knob(aftTop, 3.252, -0.039, 0.012, "cockpitGrip");
  face(aftTop, 3.260, 0, 0.015, 0.022, "cockpitFace", 0.010, 0.007);
  face(aftTop, 3.352, 0, 0.091, 0.145, "cockpitFace");
  knob(aftTop, 3.344, 0.037, 0.019, "cockpitGrip");
  box([3.344, aftTop(3.344) + 0.024, 0.037], 0.026, 0.010, 0.056, "cockpitMark");
  face(aftTop, 3.355, -0.039, 0.043, 0.053, "cockpitTrim", 0.010, 0.007);
  box([3.361, aftTop(3.361) + 0.023, -0.039], 0.014, 0.014, 0.036, "cockpitRed");

  return out;
}
