import * as THREE from "three";

type Point = [x: number, y: number, z: number];
type Section = [station: number, center: number, depth: number, halfWidth: number, lateral?: number];
type Tone = "cockpitSlate" | "cockpitTrim" | "cockpitFace" | "cockpitGrip" | "cockpitFabric"
  | "cockpitHarness" | "cockpitMetal" | "cockpitMark" | "cockpitRed";

const seatZ = .73;
const floor = -.52;
const vector = (point: Point) => new THREE.Vector3(...point);

function tag(geometry: THREE.BufferGeometry, tone: Tone): THREE.BufferGeometry {
  geometry.userData.tone = tone;
  return geometry;
}

/** Closed, indexed sections with rounded corners. X sections shape the pan and
 * armrests. Y sections let the back, boot and grip lean and taper with height. */
function loft(
  axis: "x" | "y", sections: Section[], tone: Tone, exponent = .58, sides = 12,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const rounded = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), exponent);
  const point = (station: number, center: number, lateral: number) => {
    if (axis === "x") pos.push(station, center, lateral);
    else pos.push(center, station, lateral);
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
    const cap = pos.length / 3;
    point(station, center, lateral);
    uv.push(.5, end === 0 ? 0 : 1);
    // Keep the end face flat even when a strap bends sharply into the cap.
    const ring = cap + 1;
    for (let j = 0; j < sides; j++) {
      const source = end * sides + j;
      pos.push(pos[source * 3], pos[source * 3 + 1], pos[source * 3 + 2]);
      uv.push(uv[source * 2], uv[source * 2 + 1]);
      const a = ring + j;
      const b = ring + (j + 1) % sides;
      if (end === 0) triangle(cap, b, a);
      else triangle(cap, a, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return tag(geometry, tone);
}

function box(center: Point, size: Point, tone: Tone): THREE.BufferGeometry {
  return tag(new THREE.BoxGeometry(...size).translate(...center), tone);
}

function pin(a: Point, b: Point, radius: number, tone: Tone, sides = 8): THREE.BufferGeometry {
  const start = vector(a);
  const end = vector(b);
  const direction = end.clone().sub(start);
  const center = start.lerp(end, .5);
  const geometry = new THREE.CylinderGeometry(radius, radius, direction.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), direction.normalize(),
  ));
  geometry.translate(center.x, center.y, center.z);
  return tag(geometry, tone);
}

function pilotSeat(): THREE.BufferGeometry[] {
  const pieces = [
    // Rigid pan, cloth seat and narrower removable thigh supports.
    loft("x", [
      [2.876, -.103, .023, .196], [2.904, -.105, .034, .232],
      [3.193, -.127, .035, .226], [3.385, -.134, .028, .189],
    ], "cockpitTrim"),
    loft("x", [
      [2.855, -.077, .012, .175], [2.872, -.073, .030, .208],
      [2.923, -.073, .048, .231], [3.074, -.084, .048, .236],
      [3.221, -.093, .045, .225], [3.348, -.093, .029, .187],
    ], "cockpitFabric"),
    // The reclining back shell carries the upholstered lumbar and shoulder
    // support, with a separate height-adjustable head pad.
    loft("y", [
      [-.143, 3.385, .026, .185], [-.043, 3.394, .035, .220],
      [.165, 3.405, .034, .214], [.372, 3.433, .034, .226],
      [.499, 3.447, .028, .179], [.551, 3.452, .019, .129],
    ], "cockpitTrim"),
    loft("y", [
      [-.088, 3.358, .027, .175], [-.019, 3.349, .041, .203],
      [.108, 3.346, .045, .204], [.225, 3.362, .039, .201],
      [.370, 3.384, .043, .225], [.464, 3.404, .041, .217],
      [.523, 3.423, .028, .172], [.545, 3.425, .016, .124],
    ], "cockpitFabric"),
    loft("y", [
      [.545, 3.379, .017, .094], [.565, 3.390, .040, .121],
      [.621, 3.397, .045, .139], [.717, 3.408, .045, .134],
      [.748, 3.412, .032, .110], [.763, 3.414, .018, .086],
    ], "cockpitFabric"),
    box([3.398, -.270, 0], [.091, .203, .253], "cockpitTrim"),
    box([3.167, -.174, 0], [.350, .039, .356], "cockpitSlate"),
    pin([3.049, -.439, 0], [3.261, -.217, 0], .032, "cockpitTrim"),
    pin([3.211, -.269, 0], [3.327, -.158, 0], .014, "cockpitMetal"),
    // Lap hardware and a short crotch strap at the released harness buckle.
    loft("x", [
      [3.068, -.034, .004, .019], [3.150, -.040, .005, .020], [3.247, -.049, .004, .019],
    ], "cockpitHarness", .48, 8),
    box([3.226, -.043, 0], [.061, .016, .062], "cockpitMetal"),
    box([3.228, -.033, 0], [.029, .006, .032], "cockpitGrip"),
  ];

  for (const lateral of [-1, 1]) {
    const rail = lateral * .162;
    const arm = lateral * .247;

    // Stationary floor channels and captive fore-aft sliders. The tracks curve
    // outboard at the aft end to suggest the access path of the seat.
    pieces.push(loft("x", [
      [2.858, floor + .014, .014, .038, rail], [2.879, floor + .014, .014, .043, rail],
      [3.282, floor + .014, .014, .043, rail], [3.379, floor + .014, .014, .042, rail + .020],
      [3.485, floor + .014, .014, .036, rail + .077],
    ], "cockpitMetal", .35, 8));
    pieces.push(box([3.071, floor + .028, rail], [.392, .006, .035], "cockpitGrip"));
    for (const x of [2.910, 3.058, 3.202, 3.321]) {
      pieces.push(pin([x, floor + .026, rail], [x, floor + .033, rail], .008, "cockpitMark", 6));
    }
    for (const x of [2.99, 3.339]) {
      pieces.push(box([x, -.478, rail], [.075, .043, .066], "cockpitTrim"));
      pieces.push(pin([x, -.470, rail], [x + .035, -.178, rail], .025, "cockpitMetal"));
      pieces.push(pin([x + .035, -.178, rail - .037], [x + .035, -.178, rail + .037], .021, "cockpitTrim"));
    }
    pieces.push(pin([3.001, -.429, rail], [3.367, -.200, rail], .015, "cockpitSlate"));

    // Armrests pivot at the back frame. The sidestick-side armrest projects
    // farther forward to support the pilot's forearm.
    const tip = lateral > 0 ? 2.933 : 3.028;
    pieces.push(pin([3.343, -.115, arm], [3.359, .109, arm], .025, "cockpitTrim"));
    pieces.push(pin([3.359, .083, arm - .033], [3.359, .083, arm + .033], .030, "cockpitMetal"));
    pieces.push(loft("x", [
      [tip, .091, .011, .022], [tip + .019, .095, .022, .030],
      [3.205, .105, .024, .031], [3.337, .097, .022, .029], [3.374, .092, .016, .024],
    ], "cockpitGrip", .55, 8).translate(0, 0, arm));

    pieces.push(pin([3.436, .502, lateral * .076], [3.420, .585, lateral * .076], .008, "cockpitMetal"));
    // Loose shoulder webbing follows the contour of the cushion down to the
    // lap, with the two upper straps separated by the adjustable headrest.
    pieces.push(loft("y", [
      [-.041, 3.268, .006, .016, lateral * .020],
      [.013, 3.269, .005, .018, lateral * .065],
      [.139, 3.284, .005, .020, lateral * .122],
      [.320, 3.323, .005, .021, lateral * .142],
      [.432, 3.354, .005, .021, lateral * .138],
      [.509, 3.391, .005, .021, lateral * .121],
      [.539, 3.429, .005, .021, lateral * .108],
    ], "cockpitHarness", .55, 8));
    pieces.push(loft("y", [
      [-.090, 3.264, .006, .018, lateral * .207],
      [-.049, 3.252, .006, .020, lateral * .168],
      [-.036, 3.235, .006, .020, lateral * .036],
    ], "cockpitHarness", .55, 8));
  }

  // Adjustment handle outside the frame and strike plate at the pivot.
  pieces.push(pin([3.250, -.146, .231], [3.205, -.145, .263], .009, "cockpitMetal"));
  pieces.push(box([3.196, -.145, .265], [.058, .026, .026], "cockpitGrip"));
  return pieces.map(geometry => geometry.translate(0, 0, seatZ));
}

function sideConsole(): THREE.BufferGeometry[] {
  const pieces = [
    // The lower plinth meets the deck and is recessed from the inboard edge
    // of the console to leave a toe space beside the seat.
    loft("x", [
      [2.598, -.433, .087, .055, 1.272], [2.644, -.417, .103, .080, 1.272],
      [3.135, -.412, .108, .104, 1.294], [3.388, -.412, .108, .113, 1.308],
      [3.439, -.412, .108, .097, 1.316],
    ], "cockpitSlate", .43),
    loft("x", [
      [2.420, -.246, .121, .100, 1.231], [2.501, -.264, .177, .145, 1.233],
      [2.732, -.266, .182, .179, 1.269], [3.073, -.248, .169, .171, 1.280],
      [3.378, -.240, .160, .157, 1.293], [3.454, -.236, .145, .143, 1.297],
    ], "cockpitSlate", .35),
    loft("x", [
      [2.485, -.099, .018, .114, 1.222], [2.568, -.078, .025, .154, 1.247],
      [2.774, -.066, .028, .173, 1.270], [2.947, -.072, .023, .155, 1.285],
      [3.152, -.078, .019, .148, 1.289], [3.443, -.086, .022, .140, 1.298],
    ], "cockpitTrim", .40),
    box([3.276, -.059, 1.301], [.268, .026, .232], "cockpitFace"),
    box([3.315, -.045, 1.301], [.075, .006, .100], "cockpitTrim"),
    // Four rising folds of the molded boot above its flanged mounting plate.
    loft("y", [
      [-.072, 2.718, .105, .090, 1.245], [-.051, 2.718, .106, .090, 1.245],
      [-.041, 2.718, .089, .075, 1.245],
    ], "cockpitFace", .44),
    loft("y", [
      [-.050, 2.720, .081, .070, 1.245], [-.036, 2.720, .080, .069, 1.245],
      [-.034, 2.718, .062, .055, 1.246], [-.021, 2.717, .062, .055, 1.246],
      [-.019, 2.716, .048, .042, 1.246], [-.005, 2.715, .048, .042, 1.246],
      [-.003, 2.714, .033, .031, 1.246], [.011, 2.713, .033, .031, 1.246],
      [.016, 2.711, .025, .022, 1.246],
    ], "cockpitSlate", .43),
    // Neutral sidestick. A narrowed stem opens into the palm swell, then
    // bends inboard to the sloped thumb shelf and priority button.
    loft("y", [
      [.007, 2.710, .020, .019, 1.245], [.040, 2.705, .021, .020, 1.244],
      [.064, 2.694, .025, .026, 1.243], [.088, 2.678, .028, .028, 1.242],
      [.109, 2.667, .029, .030, 1.239], [.137, 2.666, .033, .032, 1.230],
      [.161, 2.674, .036, .037, 1.219], [.185, 2.676, .036, .042, 1.213],
      [.200, 2.674, .029, .034, 1.212], [.209, 2.671, .018, .025, 1.212],
    ], "cockpitGrip", .86),
    pin([2.684, .190, 1.197], [2.694, .202, 1.186], .017, "cockpitFace", 12),
    pin([2.693, .201, 1.187], [2.698, .207, 1.181], .012, "cockpitRed", 12),
    loft("y", [
      [.113, 2.648, .006, .011, 1.235], [.125, 2.637, .009, .014, 1.235],
      [.150, 2.639, .007, .014, 1.235], [.158, 2.648, .005, .011, 1.235],
    ], "cockpitTrim", .73, 8),
    // Small handwheel ahead of and outside the stick. Its low hub keeps a
    // clear line of sight to the sidestick priority button.
    pin([2.548, -.075, 1.355], [2.548, -.044, 1.355], .050, "cockpitFace", 12),
    loft("y", [
      [-.046, 2.548, .027, .026, 1.355], [-.030, 2.544, .052, .025, 1.354],
      [.004, 2.532, .052, .024, 1.352], [.020, 2.529, .044, .017, 1.351],
    ], "cockpitGrip", .57),
    pin([2.553, .014, 1.351], [2.553, .021, 1.351], .011, "cockpitTrim"),
  ];

  for (const x of [2.640, 2.796]) {
    for (const z of [1.179, 1.308]) {
      pieces.push(pin([x, -.050, z], [x, -.045, z], .006, "cockpitMetal", 6));
    }
  }
  for (const x of [3.164, 3.386]) {
    for (const z of [1.204, 1.399]) {
      pieces.push(pin([x, -.048, z], [x, -.044, z], .005, "cockpitMetal", 6));
    }
  }
  return pieces;
}

function paired(oneSide: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const oppositeSide = oneSide.map(geometry => {
    const reflected = geometry.clone().scale(1, 1, -1);
    // Reflecting a mesh flips its face winding while its normal vectors
    // transform independently. Restore front-facing triangles on this side.
    const index = reflected.getIndex()!;
    for (let j = 0; j < index.count; j += 3) {
      const second = index.getX(j + 1);
      index.setX(j + 1, index.getX(j + 2));
      index.setX(j + 2, second);
    }
    return reflected;
  });
  return [...oneSide, ...oppositeSide];
}

/** Static A320 pilot stations in metres, with the captain at positive Z. */
export function a320FlightDeckStations(): {
  seats: THREE.BufferGeometry[];
  sidesticks: THREE.BufferGeometry[];
} {
  return { seats: paired(pilotSeat()), sidesticks: paired(sideConsole()) };
}
