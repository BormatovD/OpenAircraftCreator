import * as THREE from "three";

type Point = [x: number, y: number, z: number];
type Section = [station: number, center: number, halfDepth: number, halfWidth: number, lateral?: number];
type Tone = "cockpitGrey" | "cockpitGreyDark" | "cockpitGreyLight" | "cockpitSeatGrey"
  | "cockpitGrip" | "cockpitHarness" | "cockpitMetal" | "cockpitMark" | "cockpitRed";

const floorY = -.50;
const pilotZ = .60;
const vector = (point: Point) => new THREE.Vector3(...point);

function tag(geometry: THREE.BufferGeometry, tone: Tone): THREE.BufferGeometry {
  geometry.userData.tone = tone;
  return geometry;
}

function box(center: Point, size: Point, tone: Tone, pitch = 0): THREE.BufferGeometry {
  return tag(new THREE.BoxGeometry(...size).rotateZ(pitch).translate(...center), tone);
}

function pin(a: Point, b: Point, radius: number, tone: Tone, sides = 10): THREE.BufferGeometry {
  const start = vector(a);
  const end = vector(b);
  const direction = end.clone().sub(start);
  const geometry = new THREE.CylinderGeometry(radius, radius, direction.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), direction.normalize(),
  ));
  return tag(geometry.translate(...start.lerp(end, .5).toArray()), tone);
}

/** Closed, rounded rectangular sections with separately shaded end faces. */
function loft(axis: "x" | "y", sections: Section[], tone: Tone, exponent = .58): THREE.BufferGeometry {
  const sides = 12;
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const rounded = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), exponent);
  const point = (station: number, center: number, lateral: number) => {
    if (axis === "x") positions.push(station, center, lateral);
    else positions.push(center, station, lateral);
  };
  const triangle = (a: number, b: number, c: number) => {
    if (axis === "x") indices.push(a, b, c);
    else indices.push(a, c, b);
  };

  for (const [i, [station, center, depth, width, lateral = 0]] of sections.entries()) {
    for (let j = 0; j < sides; j++) {
      const angle = j * 2 * Math.PI / sides;
      point(station, center + depth * rounded(Math.cos(angle)), lateral + width * rounded(Math.sin(angle)));
      uv.push(j / sides, i / (sections.length - 1));
      if (i === 0) continue;
      const a = (i - 1) * sides + j;
      const b = (i - 1) * sides + (j + 1) % sides;
      triangle(a, b, a + sides);
      triangle(b, b + sides, a + sides);
    }
  }
  for (const end of [0, sections.length - 1]) {
    const [station, center, , , lateral = 0] = sections[end];
    const cap = positions.length / 3;
    point(station, center, lateral);
    uv.push(.5, end / (sections.length - 1));
    for (let j = 0; j < sides; j++) {
      const source = end * sides + j;
      positions.push(positions[source * 3], positions[source * 3 + 1], positions[source * 3 + 2]);
      uv.push(uv[source * 2], uv[source * 2 + 1]);
      const a = cap + 1 + j;
      const b = cap + 1 + (j + 1) % sides;
      if (end === 0) triangle(cap, b, a);
      else triangle(cap, a, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return tag(geometry, tone);
}

function pilotSeat(): THREE.BufferGeometry[] {
  const pieces = [
    // Load-bearing pan and the common rear of the two-piece thigh cushion.
    loft("x", [
      [2.529, -.134, .017, .172], [2.551, -.132, .029, .204],
      [2.785, -.151, .029, .213], [2.925, -.146, .023, .186],
    ], "cockpitGreyDark"),
    loft("x", [
      [2.653, -.092, .021, .171], [2.681, -.092, .044, .200],
      [2.777, -.098, .049, .213], [2.870, -.103, .049, .209], [2.914, -.109, .032, .174],
    ], "cockpitSeatGrey"),
    box([2.770, -.191, 0], [.337, .068, .341], "cockpitGreyDark"),
    box([2.900, -.271, 0], [.130, .176, .260], "cockpitGrey"),
    pin([2.651, -.450, 0], [2.817, -.245, 0], .033, "cockpitMetal"),

    // The reclining shell carries a sewn back pad and a separate headrest.
    loft("y", [
      [-.156, 2.916, .035, .182], [-.043, 2.930, .036, .211],
      [.155, 2.942, .033, .200], [.355, 2.952, .030, .207],
      [.488, 2.964, .026, .193], [.550, 2.973, .018, .129],
    ], "cockpitGrey"),
    loft("y", [
      [-.098, 2.892, .031, .172], [-.040, 2.893, .049, .197], [.110, 2.897, .054, .186],
      [.223, 2.909, .045, .184], [.365, 2.911, .043, .199], [.476, 2.929, .042, .188],
      [.525, 2.948, .028, .149], [.549, 2.951, .018, .120],
    ], "cockpitSeatGrey"),
    loft("y", [
      [.561, 2.963, .030, .080], [.580, 2.961, .046, .105], [.624, 2.966, .048, .120],
      [.708, 2.966, .047, .117], [.741, 2.966, .038, .103], [.756, 2.968, .025, .081],
    ], "cockpitGreyDark"),
    loft("x", [
      [2.669, -.045, .004, .018], [2.724, -.047, .005, .020], [2.786, -.049, .005, .019],
    ], "cockpitHarness", .4),
    box([2.783, -.044, 0], [.046, .014, .056], "cockpitMetal"),
    box([2.790, -.035, 0], [.025, .005, .026], "cockpitGrip"),
  ];

  for (const side of [-1, 1]) {
    const thigh = side * .125;
    const track = side * .151;
    const arm = side * .207;
    pieces.push(loft("x", [
      [2.514, -.088, .015, .068, thigh], [2.529, -.087, .035, .078, thigh],
      [2.557, -.087, .041, .081, thigh], [2.648, -.090, .045, .085, side * .119],
      [2.720, -.096, .046, .085, side * .112],
    ], "cockpitSeatGrey"));

    // The inboard and outboard tracks bend aft to make room for cockpit access.
    pieces.push(loft("x", [
      [2.530, floorY + .013, .013, .031, track], [2.558, floorY + .013, .013, .035, track],
      [2.843, floorY + .013, .013, .035, track], [2.944, floorY + .013, .013, .035, track + .019],
      [3.010, floorY + .013, .013, .032, track + .039],
    ], "cockpitMetal", .36));
    pieces.push(box([2.710, -.472, track], [.313, .007, .026], "cockpitGreyDark"));
    for (const x of [2.566, 2.631, 2.699, 2.766, 2.833]) {
      pieces.push(pin([x, -.469, track], [x, -.465, track], .006, "cockpitGreyLight", 6));
    }
    for (const x of [2.633, 2.867]) {
      pieces.push(box([x, -.457, track], [.071, .036, .053], "cockpitGreyDark"));
      pieces.push(pin([x, -.452, track], [x + .027, -.203, track], .022, "cockpitGrey"));
    }

    pieces.push(pin([2.881, -.113, arm], [2.910, .131, arm], .018, "cockpitGrey"));
    pieces.push(pin([2.911, .117, arm - .028], [2.911, .117, arm + .026], .022, "cockpitMetal"));
    pieces.push(loft("x", [
      [2.640, .120, .009, .020, arm], [2.661, .123, .019, .025, arm],
      [2.866, .132, .021, .029, arm], [2.920, .130, .017, .023, arm],
    ], "cockpitGreyDark", .48));
    pieces.push(pin([2.966, .515, side * .073], [2.971, .592, side * .073], .009, "cockpitMetal"));

    // The shoulder webbing lies across the back pad and meets the lap restraint.
    pieces.push(loft("y", [
      [-.033, 2.813, .004, .018, side * .028], [.032, 2.834, .005, .018, side * .078],
      [.167, 2.861, .005, .020, side * .111], [.340, 2.868, .005, .020, side * .113],
      [.469, 2.889, .005, .020, side * .103], [.512, 2.919, .005, .020, side * .096],
      [.549, 2.959, .005, .019, side * .091],
    ], "cockpitHarness", .48));
    pieces.push(loft("y", [
      [-.133, 2.817, .009, .018, side * .209], [-.070, 2.800, .010, .020, side * .202],
      [-.041, 2.780, .013, .020, side * .167], [-.038, 2.780, .013, .019, side * .025],
    ], "cockpitHarness", .44));
  }
  pieces.push(pin([2.827, -.175, .203], [2.782, -.148, .233], .007, "cockpitMetal"));
  pieces.push(box([2.771, -.147, .230], [.047, .022, .023], "cockpitGrip"));
  return pieces;
}

function pilotControls(): THREE.BufferGeometry[] {
  const pieces = [
    // Bezel, bellows and forward-raked control column.
    loft("y", [
      [floorY, 2.531, .075, .072], [-.490, 2.531, .076, .075], [-.482, 2.531, .066, .066],
    ], "cockpitGreyDark", .66),
    loft("y", [
      [-.486, 2.531, .056, .054], [-.472, 2.531, .057, .055], [-.458, 2.529, .046, .046],
      [-.448, 2.527, .052, .050], [-.436, 2.524, .041, .041], [-.424, 2.521, .045, .044],
      [-.412, 2.518, .036, .037], [-.395, 2.515, .035, .035],
    ], "cockpitGrip", .9),
    pin([2.517, -.418, 0], [2.442, .082, 0], .036, "cockpitGreyDark", 16),
    pin([2.514, -.398, 0], [2.507, -.351, 0], .038, "cockpitGrey", 16),
    pin([2.456, .072, 0], [2.480, .072, 0], .048, "cockpitGrip", 16),

    // Tapered writing pad, raised clip and checklist marks on the pilot's face.
    loft("y", [
      [.022, 2.496, .011, .026], [.037, 2.494, .016, .034], [.095, 2.490, .017, .047],
      [.170, 2.485, .017, .049], [.192, 2.483, .012, .043],
    ], "cockpitGreyDark", .40),
    box([2.500, .180, 0], [.009, .010, .068], "cockpitMetal", .06),
  ];

  const grips: Point[] = [
    [2.451, .180, -.153], [2.451, .129, -.158], [2.459, .080, -.148],
    [2.465, .059, -.121], [2.472, .061, -.062], [2.475, .070, 0],
    [2.472, .061, .062], [2.465, .059, .121], [2.459, .080, .148],
    [2.451, .129, .158], [2.451, .180, .153],
  ];
  const wheel = new THREE.CatmullRomCurve3(grips.map(vector));
  pieces.push(tag(new THREE.TubeGeometry(wheel, 42, .015, 10, false), "cockpitGrip"));
  for (const y of [.156, .146, .131, .122, .108, .098, .083, .074, .063]) {
    pieces.push(box([2.502 + (.17 - y) * .076, y, 0], [.002, .002, y < .09 ? .047 : .067], "cockpitMark", .076));
  }

  for (const side of [-1, 1]) {
    const horn = side * .151;
    pieces.push(loft("y", [
      [.157, 2.453, .014, .017, horn], [.169, 2.453, .020, .022, horn],
      [.199, 2.453, .021, .022, horn], [.211, 2.453, .014, .016, horn],
    ], "cockpitGreyDark", .5));
    pieces.push(box([2.473, .188, horn], [.004, .021, .025], "cockpitGrip"));

    // Inclined pedal tread and its link are visible at the bottom of the footwell.
    const pedal = side * .123;
    pieces.push(pin([2.201, -.486, pedal], [2.220, -.388, pedal], .015, "cockpitGrey"));
    pieces.push(box([2.214, -.394, pedal], [.021, .102, .098], "cockpitGreyDark", .49));
    for (const offset of [-.031, -.011, .009, .029]) {
      pieces.push(box([2.226 - offset * Math.sin(.49), -.388 + offset * Math.cos(.49), pedal],
        [.009, .005, .082], "cockpitMetal", .49));
    }
  }

  // The split trim rocker is on the outboard horn of each station.
  pieces.push(box([2.478, .193, .145], [.007, .016, .008], "cockpitGreyLight"));
  pieces.push(box([2.478, .193, .156], [.007, .016, .008], "cockpitGreyLight"));
  pieces.push(pin([2.466, .165, .143], [2.481, .165, .143], .006, "cockpitRed"));
  pieces.push(box([2.475, .183, -.151], [.008, .015, .013], "cockpitGrey"));
  return pieces;
}

function paired(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const port = pieces.map(geometry => geometry.translate(0, 0, pilotZ));
  const starboard = port.map(geometry => {
    const copy = geometry.clone().scale(1, 1, -1);
    // Reflection changes the triangle winding. Normals already reflect with the vertices.
    const index = copy.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const second = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, second);
    }
    return copy;
  });
  return [...port, ...starboard];
}

/** Static 737-800 pilot stations. X points aft and the captain sits at positive Z. */
export function b737FlightDeckStations(): { seats: THREE.BufferGeometry[]; yokes: THREE.BufferGeometry[] } {
  return { seats: paired(pilotSeat()), yokes: paired(pilotControls()) };
}
