import * as THREE from "three";

type Tone = "cockpitGrey" | "cockpitGreyDark" | "cockpitGreyLight" | "cockpitTrim"
  | "cockpitGrip" | "cockpitMetal" | "cockpitMark" | "cockpitAmber" | "cockpitRed";
type Point = [x: number, y: number, z: number];
type ProfilePoint = [x: number, y: number];
type Face = { x: number; y: number; slope: number };

const DECK = -.50;
const CDU_FACE: Face = { x: 2.14, y: -.235, slope: -.42 };
const RADIO_FACE: Face = { x: 2.762, y: -.281, slope: -.092 };

function faceY(face: Face, x: number): number {
  return face.y + (x - face.x) * face.slope;
}

/** Photo-based Boeing 737-800 control stand. Dimensions are fitted to the scene, in metres. */
export function b737CenterPedestal(): THREE.BufferGeometry[] {
  const pieces: THREE.BufferGeometry[] = [];

  function add(mesh: THREE.BufferGeometry, tone: Tone) {
    mesh.userData.tone = tone;
    pieces.push(mesh);
  }

  function box(
    point: Point, length: number, height: number, width: number, tone: Tone, pitch = 0,
  ) {
    const mesh = new THREE.BoxGeometry(length, height, width);
    mesh.rotateZ(pitch);
    mesh.translate(...point);
    add(mesh, tone);
  }

  function tile(
    face: Face, x: number, z: number, length: number, width: number, tone: Tone,
    lift = 0, thickness = 0,
  ) {
    const pitch = Math.atan(face.slope);
    const surfaceLength = length / Math.cos(pitch);
    if (thickness) {
      box([x, faceY(face, x) + lift + thickness / 2, z],
        surfaceLength, thickness, width, tone, pitch);
      return;
    }
    const mesh = new THREE.PlaneGeometry(surfaceLength, width);
    mesh.rotateX(-Math.PI / 2);
    mesh.rotateZ(pitch);
    mesh.translate(x, faceY(face, x) + lift, z);
    add(mesh, tone);
  }

  function pin(start: Point, end: Point, radius: number, tone: Tone, segments = 8) {
    const origin = new THREE.Vector3(...start);
    const axis = new THREE.Vector3(...end).sub(origin);
    const mesh = new THREE.CylinderGeometry(radius, radius, axis.length(), segments);
    mesh.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), axis.clone().normalize(),
    ));
    mesh.translate(...origin.addScaledVector(axis, .5).toArray());
    add(mesh, tone);
  }

  function profile(points: readonly ProfilePoint[], z: number, width: number, tone: Tone) {
    const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const mesh = new THREE.ExtrudeGeometry(outline, { depth: width, bevelEnabled: false });
    mesh.translate(0, 0, z - width / 2);
    add(mesh, tone);
  }

  function knob(x: number, z: number, radius: number, height = .011) {
    const base = faceY(RADIO_FACE, x) + .008;
    pin([x, base, z], [x, base + height, z], radius, "cockpitGrip", 10);
    tile(RADIO_FACE, x - radius * .34, z, radius * .75, .0022, "cockpitMark", .009 + height);
  }

  // The CDU shelf drops into the aisle stand. The grey shell narrows at its aft corners.
  const sections = [
    [CDU_FACE.x, CDU_FACE.y - .033, .181, .159],
    [2.414, faceY(CDU_FACE, 2.414) - .009, .180, .160],
    [2.49, -.333, .160, .158],
    [2.695, -.321, .159, .155],
    [RADIO_FACE.x, RADIO_FACE.y, .217, .192],
    [2.996, faceY(RADIO_FACE, 2.996), .217, .189],
    [3.015, -.326, .196, .178],
  ];
  const contour = sections.map(([x, top, upper, lower]): Point[] => [
    [x, DECK, -lower], [x, DECK, lower], [x, top - .022, upper],
    [x, top, upper - .012], [x, top, -upper + .012], [x, top - .022, -upper],
  ]);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  function shellFace(vertices: Point[], across = false) {
    const start = positions.length / 3;
    for (const [x, y, z] of vertices) {
      positions.push(x, y, z);
      uvs.push(across ? .5 + z / .44 : x - CDU_FACE.x, y - DECK);
    }
    for (let i = 1; i < vertices.length - 1; i++) {
      indices.push(start, start + i, start + i + 1);
    }
  }

  for (let i = 0; i < contour.length - 1; i++) {
    for (let side = 0; side < 6; side++) {
      const next = (side + 1) % 6;
      shellFace([contour[i][side], contour[i + 1][side], contour[i + 1][next], contour[i][next]]);
    }
  }
  shellFace(contour[0], true);
  shellFace([...contour[contour.length - 1]].reverse(), true);
  const shell = new THREE.BufferGeometry();
  shell.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  shell.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  shell.setIndex(indices);
  shell.computeVertexNormals();
  add(shell, "cockpitGrey");

  // The two FMC control/display units have display bezels, LSKs and independent key banks.
  for (const z of [-.146, .146]) {
    profile([[2.14, -.241], [2.412, -.355], [2.372, -.448], [2.293, -.429], [2.14, -.344]],
      z, .118, "cockpitGrey");
    tile(CDU_FACE, 2.273, z, .249, .118, "cockpitGreyDark", .001, .011);
    tile(CDU_FACE, 2.205, z, .101, .090, "cockpitTrim", .013, .006);
    tile(CDU_FACE, 2.202, z, .085, .068, "cockpitGrip", .020, .002);
    for (let row = 0; row < 6; row++) {
      const x = 2.168 + .0133 * row;
      for (const side of [-1, 1]) {
        tile(CDU_FACE, x, z + side * .043, .0076, .009, "cockpitGreyLight", .020, .004);
        tile(CDU_FACE, x, z + side * .045, .0024, .004, "cockpitMark", .025);
      }
    }
    tile(CDU_FACE, 2.171, z, .0026, .031, "cockpitMark", .0228);
    for (let row = 0; row < 4; row++) {
      const x = 2.186 + .014 * row;
      tile(CDU_FACE, x, z + .018, .0020, .019 - row * .002, "cockpitMark", .0228);
      tile(CDU_FACE, x + .0013, z - .017, .0017, .013 + row * .002, "cockpitGreyLight", .0228);
    }
    for (let row = 0; row < 8; row++) {
      const x = 2.262 + .0163 * row;
      const keyOffsets = row < 2
        ? [-.047, -.028, -.009, .009, .028, .047]
        : [-.046, -.033, -.020, -.007, .006, .025, .038, .051];
      for (const offset of keyOffsets) {
        const numeric = row >= 2 && offset > .02;
        const tone = numeric && row % 3 !== 2 ? "cockpitGreyLight" : "cockpitTrim";
        tile(CDU_FACE, x, z + offset, .0105, row < 2 ? .016 : .010, tone, .014, .0045);
        tile(CDU_FACE, x - .0006, z + offset, .0022,
          row < 2 ? .008 : .0037, numeric ? "cockpitGrip" : "cockpitMark", .019);
      }
    }
    for (const x of [2.159, 2.385]) {
      for (const side of [-1, 1]) {
        tile(CDU_FACE, x, z + side * .055, .004, .004, "cockpitMetal", .013);
      }
    }
  }

  // The curved thrust quadrant sits between the two stabilizer-trim wheels.
  const trimX = 2.593;
  const trimY = -.218;
  const arc = Array.from({ length: 15 }, (_, i): ProfilePoint => {
    const angle = Math.PI - .18 - i * (Math.PI - .39) / 14;
    return [trimX + .149 * Math.cos(angle), trimY + .117 * Math.sin(angle)];
  });
  const quadrant: ProfilePoint[] = [
    [2.444, -.333], ...arc, [2.743, -.321], [2.743, -.353], [2.444, -.353],
  ];
  profile(quadrant, 0, .327, "cockpitGrey");
  for (const z of [-.122, -.048, .048, .122]) {
    const slot = arc.slice(1, -1).map(([x, y]): ProfilePoint => [x, y + .002]);
    profile([...slot, ...slot.map(([x, y]): ProfilePoint => [x, y + .003]).reverse()],
      z, Math.abs(z) > .10 ? .019 : .024, "cockpitGrip");
  }

  pin([trimX, trimY, -.215], [trimX, trimY, .215], .033, "cockpitMetal", 14);
  for (const side of [-1, 1]) {
    const z = .188 * side;
    pin([trimX, trimY, z - .015], [trimX, trimY, z + .015], .108, "cockpitGrip", 32);
    pin([trimX, trimY, z - .019], [trimX, trimY, z + .019], .104, "cockpitTrim", 32);
    pin([trimX, trimY, side * .205], [trimX, trimY, side * .218], .031, "cockpitGrip", 16);
    pin([trimX, trimY, side * .218], [trimX, trimY, side * .222], .009, "cockpitMetal");
    for (const angle of [-.30, Math.PI - .30]) {
      const x = trimX + Math.cos(angle) * .083;
      const y = trimY + Math.sin(angle) * .083;
      box([x, y, side * .208], .041, .010, .0027, "cockpitMark", angle);
      box([trimX + Math.cos(angle) * .108, trimY + Math.sin(angle) * .108, z],
        .0029, .020, .030, "cockpitMark", angle);
    }
    const spindleX = trimX + .033;
    const spindleY = trimY - .037;
    box([spindleX, spindleY, side * .218], .039, .015, .012, "cockpitGrip", -.75);
  }

  // Forward thrust levers at idle, with the smaller reverse levers folded against them.
  for (const z of [-.048, .048]) {
    profile([[2.631, -.113], [2.671, -.108], [2.664, -.028], [2.648, .040],
      [2.635, .073], [2.615, .069], [2.625, .020], [2.638, -.051]],
    z, .019, "cockpitMetal");
    profile([[2.613, .046], [2.612, .068], [2.626, .080], [2.665, .083],
      [2.679, .073], [2.677, .049], [2.658, .044], [2.635, .049]],
    z, .084, "cockpitMark");
    box([2.654, .071, z], .034, .019, .070, "cockpitMark", -.1);
    profile([[2.631, .012], [2.642, .022], [2.613, .072], [2.593, .106],
      [2.577, .103], [2.580, .081], [2.605, .051]],
    z, .019, "cockpitGrip");
    profile([[2.570, .089], [2.570, .106], [2.582, .118], [2.602, .119],
      [2.611, .111], [2.604, .097], [2.588, .091]],
    z, .039, "cockpitMark");
    pin([2.582, .087, z - .017], [2.582, .087, z + .017], .0063, "cockpitGrip");
  }

  // Captain-side speed brake lever. First-officer side flap handle is a small airfoil shape.
  profile([[2.564, -.116], [2.582, -.116], [2.546, -.015], [2.521, .065],
    [2.508, .062], [2.525, -.020]], .122, .012, "cockpitMetal");
  profile([[2.485, .085], [2.489, .097], [2.500, .099], [2.527, .055],
    [2.525, .043], [2.514, .041]], .122, .022, "cockpitMark");
  profile([[2.550, -.120], [2.570, -.120], [2.547, -.007], [2.522, .063],
    [2.506, .063], [2.521, -.017]], -.122, .013, "cockpitMetal");
  profile([[2.483, .061], [2.485, .078], [2.501, .087], [2.537, .088],
    [2.549, .079], [2.548, .065], [2.527, .061]], -.125, .058, "cockpitMark");

  // Detent marks follow the curve outside the slots.
  for (let i = 2; i < arc.length - 2; i += 2) {
    const [x, y] = arc[i];
    for (const side of [-1, 1]) {
      box([x, y + .003, side * .146], .0036, .0017, i % 4 === 0 ? .013 : .009,
        "cockpitMark", Math.atan2(arc[i + 1][1] - arc[i - 1][1], arc[i + 1][0] - arc[i - 1][0]));
    }
  }

  // The pair of fuel control handles and parking brake sit on the sloped heel.
  const heel: Face = { x: 2.693, y: -.192, slope: -1.02 };
  profile([[2.687, -.337], [2.687, faceY(heel, 2.687)], [2.762, faceY(heel, 2.762)],
    [2.762, -.337]], 0, .224, "cockpitGrey");
  tile(heel, 2.724, 0, .073, .223, "cockpitGreyDark", .002, .010);
  for (const z of [-.044, .044]) {
    tile(heel, 2.720, z, .047, .020, "cockpitGrip", .013, .007);
    pin([2.716, -.213, z], [2.728, -.181, z], .0065, "cockpitMetal");
    box([2.728, -.179, z], .022, .015, .034, "cockpitMark", -.15);
    tile(heel, 2.747, z, .0037, .016, "cockpitMark", .014);
  }
  pin([2.712, -.208, .090], [2.698, -.167, .090], .0065, "cockpitMetal");
  box([2.698, -.164, .090], .018, .013, .034, "cockpitRed", -.18);
  tile(heel, 2.729, -.088, .025, .025, "cockpitTrim", .012, .008);
  tile(heel, 2.732, -.084, .009, .011, "cockpitGreyLight", .022, .004);

  // Engine and APU fire handles in a transverse row immediately aft of the quadrant.
  tile(RADIO_FACE, 2.770, 0, .020, .318, "cockpitGreyDark", .007, .004);
  for (const z of [-.107, 0, .107]) {
    tile(RADIO_FACE, 2.770, z, .017, .061, "cockpitGrip", .013, .004);
    pin([2.767, -.271, z], [2.767, -.236, z], .0065, "cockpitMetal");
    box([2.768, -.240, z], .022, .037, .025, "cockpitRed", -.19);
    box([2.780, -.236, z], .0015, .020, .006, "cockpitMark", -.19);
  }

  // The aft electronic panel is an operator-dependent fit. Show two radios,
  // audio-panel switch rows and a central set of selectors including rudder trim.
  for (const side of [-1, 1]) {
    const z = side * .132;
    tile(RADIO_FACE, 2.876, z, .209, .135, "cockpitGreyDark", .001, .006);
    for (const x of [2.804, 2.864, 2.934]) {
      tile(RADIO_FACE, x, z, .051, .124, "cockpitGrey", .008, .004);
      tile(RADIO_FACE, x - .013, z + side * .048, .003, .013, "cockpitMark", .013);
    }
    for (const shift of [-.028, .028]) {
      tile(RADIO_FACE, 2.790, z + shift, .012, .043, "cockpitGrip", .013, .002);
      for (const offset of [-.014, -.007, 0, .007, .014]) {
        tile(RADIO_FACE, 2.791, z + shift + offset, offset ? .0055 : .0028, .0029,
          "cockpitAmber", .016);
      }
    }
    knob(2.818, z - side * .038, .013, .015);
    knob(2.817, z + side * .043, .0085);
    tile(RADIO_FACE, 2.819, z, .009, .014, "cockpitGreyLight", .013, .004);
    for (const offset of [-.045, -.023, 0, .023, .045]) {
      knob(2.876, z + offset, .0066);
      tile(RADIO_FACE, 2.853, z + offset, .007, .012, "cockpitGreyLight", .013, .004);
      tile(RADIO_FACE, 2.923, z + offset, .010, .015, "cockpitGreyDark", .013, .004);
      tile(RADIO_FACE, 2.924, z + offset, .0021, .006, "cockpitMark", .018);
    }
    knob(2.944, z + side * .043, .011);
    tile(RADIO_FACE, 2.945, z - side * .018, .009, .039, "cockpitGreyLight", .013, .004);
    tile(RADIO_FACE, 2.965, z, .010, .119, "cockpitGrip", .008, .005);
    tile(RADIO_FACE, 2.869, side * .207, .213, .014, "cockpitGreyLight", .001, .011);
  }
  tile(RADIO_FACE, 2.876, 0, .209, .111, "cockpitGreyDark", .001, .006);
  for (const x of [2.804, 2.866, 2.934]) {
    tile(RADIO_FACE, x, 0, .051, .099, "cockpitGrey", .008, .004);
  }
  for (const z of [-.031, 0, .031]) {
    tile(RADIO_FACE, 2.793, z, .010, .017, "cockpitRed", .013, .004);
    tile(RADIO_FACE, 2.815, z, .007, .011, "cockpitGreyLight", .013, .004);
  }
  tile(RADIO_FACE, 2.852, -.015, .008, .037, "cockpitGreyLight", .013, .004);
  knob(2.872, .017, .016, .017);
  knob(2.872, -.027, .008);
  knob(2.936, .023, .014, .015);
  knob(2.938, -.028, .008);
  tile(RADIO_FACE, 2.918, .021, .004, .032, "cockpitMark", .013);

  return pieces;
}
