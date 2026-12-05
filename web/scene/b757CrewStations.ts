import * as THREE from "three";

type Point = [x: number, y: number, z: number];
type Profile = [x: number, y: number];
type Section = [station: number, center: number, halfDepth: number, halfWidth: number];
type Surface = { x: number; y: number; slope: number };
type Tone = "cockpit757Panel" | "cockpit757Trim" | "cockpit757Beige" | "cockpit757Grip"
  | "cockpit757Floor" | "cockpit757Seat" | "cockpitGrip" | "cockpitHarness" | "cockpitMetal"
  | "cockpitMark" | "cockpitGreen" | "cockpitAmber" | "cockpitRed";
type Parts = THREE.BufferGeometry[];

const floorY = -.72;
const pilotZ = .665;
const vector = (point: Point) => new THREE.Vector3(...point);

function tag(geometry: THREE.BufferGeometry, tone: Tone): THREE.BufferGeometry {
  geometry.userData.tone = tone;
  return geometry;
}

function box(center: Point, size: Point, tone: Tone, pitch = 0): THREE.BufferGeometry {
  return tag(new THREE.BoxGeometry(...size).rotateZ(pitch).translate(...center), tone);
}

function pin(a: Point, b: Point, radius: number, tone: Tone, sides = 10, endRadius = radius): THREE.BufferGeometry {
  const start = vector(a);
  const end = vector(b);
  const direction = end.clone().sub(start);
  const geometry = new THREE.CylinderGeometry(endRadius, radius, direction.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), direction.normalize(),
  ));
  return tag(geometry.translate(...start.lerp(end, .5).toArray()), tone);
}

function profile(points: Profile[], z: number, width: number, tone: Tone): THREE.BufferGeometry {
  const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const mesh = new THREE.ExtrudeGeometry(outline, { depth: width, bevelEnabled: false });
  return tag(mesh.translate(0, 0, z - width / 2), tone);
}

/** Rounded rectangular sections for the upholstered seat and control-column boot. */
function loft(axis: "x" | "y", sections: Section[], tone: Tone, exponent = .57): THREE.BufferGeometry {
  const sides = 16;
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

  for (const [i, [station, center, depth, width]] of sections.entries()) {
    for (let j = 0; j < sides; j++) {
      const angle = j * 2 * Math.PI / sides;
      point(station, center + depth * rounded(Math.cos(angle)), width * rounded(Math.sin(angle)));
      uv.push(j / sides, i / (sections.length - 1));
      if (i === 0) continue;
      const a = (i - 1) * sides + j;
      const b = (i - 1) * sides + (j + 1) % sides;
      triangle(a, b, a + sides);
      triangle(b, b + sides, a + sides);
    }
  }
  for (const end of [0, sections.length - 1]) {
    const [station, center] = sections[end];
    const cap = positions.length / 3;
    point(station, center, 0);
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
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  mesh.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return tag(mesh, tone);
}

function seat(): Parts {
  const parts = [
    loft("x", [
      [3.012, -.353, .014, .167], [3.034, -.352, .028, .211],
      [3.364, -.374, .035, .211], [3.545, -.388, .028, .188],
    ], "cockpit757Trim"),
    loft("x", [
      [3.022, -.307, .015, .167], [3.048, -.306, .048, .210],
      [3.126, -.308, .052, .220], [3.408, -.333, .052, .218],
      [3.537, -.345, .037, .182],
    ], "cockpit757Seat"),
    box([3.343, -.481, 0], [.328, .137, .290], "cockpit757Panel"),
    loft("y", [
      [-.394, 3.522, .023, .158], [-.342, 3.535, .032, .202],
      [-.144, 3.572, .038, .206], [.093, 3.622, .035, .211],
      [.224, 3.652, .029, .204], [.270, 3.664, .014, .153],
    ], "cockpit757Panel", .40),
    loft("y", [
      [-.332, 3.483, .032, .167], [-.273, 3.496, .052, .197],
      [-.076, 3.546, .053, .196], [.128, 3.594, .048, .209],
      [.233, 3.624, .040, .206], [.280, 3.647, .026, .175],
      [.294, 3.652, .014, .136],
    ], "cockpit757Seat"),
    box([3.317, -.271, 0], [.045, .011, .062], "cockpitMetal", -.07),
    box([3.316, -.264, .002], [.024, .006, .033], "cockpitGrip", -.07),
  ];
  for (const side of [-1, 1]) {
    const rail = side * .175;
    const arm = side * .217;
    parts.push(
      box([3.355, floorY + .013, rail], [.652, .026, .052], "cockpitMetal"),
      box([3.355, floorY + .027, rail], [.614, .008, .022], "cockpit757Trim"),
      box([3.580, floorY + .016, rail], [.110, .030, .057], "cockpit757Panel"),
      pin([3.131, -.684, rail], [3.199, -.432, rail], .023, "cockpit757Panel"),
      pin([3.515, -.684, rail], [3.462, -.419, rail], .023, "cockpit757Panel"),
      box([3.520, -.272, arm], [.060, .179, .039], "cockpit757Panel", .24),
      pin([3.544, -.160, arm - .025], [3.544, -.160, arm + .026], .030, "cockpit757Trim"),
      loft("x", [
        [3.209, -.143, .010, .020], [3.230, -.142, .023, .029],
        [3.500, -.151, .023, .030], [3.549, -.151, .013, .023],
      ], "cockpit757Grip", .46).translate(0, 0, arm),
      loft("y", [
        [-.245, 3.446, .004, .015], [-.092, 3.486, .005, .020],
        [.106, 3.537, .005, .020], [.219, 3.578, .005, .020],
        [.257, 3.602, .005, .019], [.283, 3.636, .005, .018],
        [.287, 3.670, .005, .018],
      ], "cockpitGrip", .5).translate(0, 0, side * .100),
      box([3.681, .228, side * .100], [.011, .110, .037], "cockpitGrip", -.19),
      box([3.694, .169, side * .100], [.009, .019, .027], "cockpitMetal", -.19),
      loft("x", [
        [-.018, -.266, .006, .018], [.056, -.265, .007, .019],
        [.167, -.279, .006, .020], [.231, -.294, .006, .019],
      ], "cockpitGrip", .48).rotateY(side * -.87).translate(3.317, 0, side * .024),
    );
    for (const x of [3.066, 3.137, 3.208, 3.279, 3.350, 3.421, 3.492, 3.563, 3.634]) {
      parts.push(pin([x, -.689, rail], [x, -.686, rail], .006, "cockpit757Beige", 6));
    }
  }
  parts.push(
    pin([3.288, -.401, .210], [3.245, -.365, .248], .008, "cockpitMetal"),
    box([3.222, -.362, .247], [.062, .021, .023], "cockpit757Grip"),
  );
  return parts;
}

function controls(side: number): Parts {
  const parts = [
    // The column emerges from a black boot and leans forward under the horn assembly.
    loft("y", [
      [floorY, 2.846, .086, .071], [-.704, 2.846, .086, .071],
      [-.687, 2.846, .072, .065], [-.661, 2.844, .067, .055],
      [-.647, 2.843, .053, .047], [-.633, 2.842, .056, .050],
      [-.613, 2.839, .040, .040], [-.595, 2.837, .041, .039],
    ], "cockpitGrip", .73),
    pin([2.839, -.612, 0], [2.767, -.144, 0], .041, "cockpit757Grip", 20, .036),
    pin([2.735, -.135, 0], [2.816, -.135, 0], .063, "cockpit757Grip", 20, .048),
    box([2.813, -.156, 0], [.024, .154, .080], "cockpit757Panel", .095),
    box([2.825, -.155, 0], [.004, .142, .073], "cockpit757Trim", .095),
    box([2.831, -.089, 0], [.017, .017, .083], "cockpitGrip", .095),
    box([2.828, -.107, 0], [.003, .003, .038], "cockpitMark", .095),
    box([2.277, -.602, 0], [.035, .218, .368], "cockpitGrip"),
    box([2.438, -.709, 0], [.384, .010, .366], "cockpit757Floor"),
  ];
  const grips: Point[] = [
    [2.767, -.018, -.147], [2.761, -.044, -.171], [2.774, -.086, -.181],
    [2.778, -.153, -.180], [2.783, -.176, -.157], [2.781, -.179, -.077],
    [2.779, -.178, 0], [2.781, -.179, .077], [2.783, -.176, .157],
    [2.778, -.153, .180], [2.774, -.086, .181], [2.761, -.044, .171],
    [2.767, -.018, .147],
  ];
  parts.push(tag(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(grips.map(vector)),
    40, .018, 10, false), "cockpit757Grip"));
  for (const hand of [-1, 1]) {
    const horn = hand * .151;
    parts.push(pin([2.762, -.056, hand * .174], [2.768, -.016, horn],
      .024, "cockpit757Grip", 14, .027));
    parts.push(pin([2.771, -.021, horn], [2.789, -.019, horn], .017, "cockpit757Trim", 12));
    const pedal = hand * .103;
    // The tread faces angle back toward the crew, with four metal grip bars.
    parts.push(
      pin([2.357, -.709, pedal], [2.360, -.628, pedal], .015, "cockpit757Panel"),
      box([2.345, -.621, pedal], [.031, .142, .147], "cockpit757Trim", -.25),
      box([2.366, -.626, pedal], [.011, .129, .128], "cockpitGrip", -.25),
      box([2.388, -.629, pedal], [.015, .129, .014], "cockpitMetal", -.25),
    );
    for (const height of [-.050, -.025, 0, .025, .050]) {
      parts.push(box([2.388 + height * .255, -.630 + height, pedal],
        [.015, .012, .126], "cockpitMetal", -.25));
    }
  }
  parts.push(
    box([2.784, -.013, side * .150], [.013, .016, .007], "cockpitGrip", .095),
    box([2.784, -.013, side * .161], [.013, .016, .007], "cockpitGrip", .095),
    pin([2.773, -.054, side * .184], [2.786, -.054, side * .184], .005, "cockpitRed", 8),
  );
  for (const [i, y] of [-.116, -.125, -.141, -.150, -.159, -.175, -.185, -.196, -.210].entries()) {
    const width = [.059, .047, .054, .061, .043, .059, .052, .059, .045][i];
    parts.push(box([2.827 - (y + .155) * .095, y, 0], [.003, .002, width], "cockpitMark", .095));
  }
  for (const z of [-.196, 0, .196]) {
    parts.push(box([2.301, -.624, z], [.040, .177, .019], "cockpit757Panel"));
  }
  parts.push(
    box([2.308, -.542, 0], [.037, .023, .405], "cockpit757Panel"),
    box([2.312, -.709, 0], [.040, .022, .405], "cockpit757Panel"),
  );
  return parts;
}

function centerPedestal(): Parts {
  const parts: Parts = [];
  const cdu = { x: 2.26, y: -.503, slope: -.41 };
  const radios = { x: 2.93, y: -.381, slope: -.242 };
  const top = (surface: Surface, x: number) => surface.y + (x - surface.x) * surface.slope;
  function tile(surface: Surface, x: number, z: number, length: number, width: number,
    tone: Tone, lift = 0, thickness = .004) {
    const pitch = Math.atan(surface.slope);
    parts.push(box([x, top(surface, x) + lift + thickness / 2, z],
      [length / Math.cos(pitch), thickness, width], tone, pitch));
  }

  function knob(surface: Surface, x: number, z: number, radius: number, tone: Tone, height = .016) {
    const pivot = vector([x, top(surface, x) + .006, z]);
    const tip = pivot.clone().addScaledVector(vector([-surface.slope, 1, 0]).normalize(), height);
    parts.push(pin(pivot.toArray(), tip.toArray(), radius, tone, 12, radius * .85));
    tile(surface, tip.x - radius / 3, z, .006, .002, "cockpitMark", height + .006);
  }

  // The aft radio rack runs downhill from the raised throttle quadrant.
  parts.push(
    profile([[2.255, -.507], [2.484, -.603], [2.552, -.522], [2.869, -.405],
      [2.93, -.381], [3.586, -.540], [3.630, -.568], [3.618, floorY], [2.255, floorY]],
    0, .557, "cockpit757Panel"),
    profile([[2.918, -.389], [2.952, -.381], [3.586, -.535], [3.617, -.559],
      [3.601, -.580], [2.918, -.415]], 0, .628, "cockpit757Trim"),
    profile([[2.973, -.405], [3.595, -.558], [3.616, -.590], [3.602, floorY],
      [2.925, floorY], [2.923, -.445]], 0, .604, "cockpit757Panel"),
    box([3.614, -.631, 0], [.016, .105, .159], "cockpit757Trim", -.115),
    box([3.624, -.639, 0], [.015, .062, .119], "cockpit757Beige", -.12),
    box([3.628, -.641, 0], [.011, .031, .103], "cockpit757Panel", -.12),
  );

  // The twin display units slope down toward the crew, on either side of the throttle controls.
  for (const z of [-.182, .182]) {
    const unit = { ...cdu, y: cdu.y + .006 };
    tile(cdu, 2.396, z, .275, .184, "cockpit757Trim", .002, .010);
    tile(unit, 2.396, z, .262, .174, "cockpit757Panel", .008, .004);
    tile(unit, 2.323, z, .099, .141, "cockpit757Grip", .012, .008);
    tile(unit, 2.320, z, .087, .122, "cockpitGrip", .022);
    for (let row = 0; row < 6; row++) {
      const x = 2.285 + row * .0136;
      for (const side of [-1, 1]) {
        tile(unit, x, z + side * .079, .0084, .010, "cockpitGrip", .018);
        tile(unit, x, z + side * .080, .0021, .004, "cockpitMark", .023);
        if (row > 0) {
          tile(unit, x, z + side * .042, .0025, .020 + row * .0014,
            "cockpitGreen", .0265, .0008);
        }
      }
    }
    tile(unit, 2.291, z, .0021, .038, "cockpitGreen", .0265, .0008);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 8; col++) {
        const x = 2.381 + row * .0185;
        const key = z + (col - 3.5) * .019;
        tile(unit, x, key, .0123, .015, "cockpitGrip", .016);
        tile(unit, x - .0009, key, .002, col < 5 ? .006 : .004, "cockpitMark", .0205, .0011);
      }
    }
    for (const side of [-1, 1]) {
      knob(unit, 2.529, z + side * .044, .014, "cockpit757Beige");
    }
    for (const offset of [-.062, -.022, .022, .062]) {
      tile(unit, 2.550, z + offset, .017, .025, "cockpitGrip", .009);
    }
  }

  // A central raised track, two white forward thrust grips and smaller folded reverse grips.
  const quadrant = { x: 2.569, y: -.466, slope: .14 };
  parts.push(profile([[2.262, -.506], [2.483, -.546], [2.559, -.466], [2.862, -.425],
    [2.915, -.432], [2.956, -.407], [2.956, -.521], [2.481, -.603], [2.262, -.555]],
  0, .198, "cockpit757Panel"));
  for (const z of [-.043, .043]) {
    tile(quadrant, 2.692, z, .237, .025, "cockpitGrip", .004, .008);
    parts.push(
      profile([[2.738, -.452], [2.768, -.448], [2.740, -.342], [2.716, -.283],
        [2.688, -.293], [2.710, -.355]], z, .023, "cockpit757Trim"),
      pin([2.700, -.294, z - .047], [2.700, -.294, z + .047], .022, "cockpitMetal", 20),
      pin([2.700, -.294, z - .035], [2.700, -.294, z - .016], .024, "cockpit757Beige", 20, .018),
      pin([2.700, -.294, z - .016], [2.700, -.294, z + .016], .018, "cockpit757Beige", 20),
      pin([2.700, -.294, z + .016], [2.700, -.294, z + .035], .018, "cockpit757Beige", 20, .024),
      profile([[2.714, -.351], [2.723, -.331], [2.655, -.258], [2.637, -.267],
        [2.658, -.302]], z, .014, "cockpit757Grip"),
      pin([2.639, -.262, z - .022], [2.639, -.262, z + .022], .013, "cockpit757Beige", 14),
      box([2.905, -.421, z], [.042, .009, .031], "cockpitGrip", -.30),
      pin([2.936, -.420, z], [2.937, -.395, z], .012, "cockpit757Grip", 12),
    );
  }
  for (const side of [-1, 1]) {
    const z = side * .118;
    tile(quadrant, 2.690, z, .285, .020, "cockpit757Trim", .006);
    tile(quadrant, 2.690, z, .257, .010, "cockpitMetal", .011);
    for (let i = 0; i < 9; i++) {
      tile(quadrant, 2.580 + i * .027, z + side * .016, .0022, .009, "cockpitMark", .008);
    }
    const handleX = side > 0 ? 2.535 : 2.827;
    parts.push(
      pin([handleX + .038, top(quadrant, handleX) + .014, z], [handleX, -.344, z],
        .007, "cockpitMetal"),
      box([handleX, -.340, z], side > 0 ? [.027, .027, .035] : [.029, .019, .064],
        "cockpit757Beige", side * .25),
    );
  }

  // Aft rack. Three columns of screw-mounted radio panels, transponder and interphone.
  for (const z of [-.213, 0, .213]) {
    for (const x of [3.007, 3.144, 3.281, 3.418, 3.543]) {
      const centerRack = z === 0;
      const panelWidth = centerRack ? .202 : .189;
      tile(radios, x, z, .124, panelWidth, "cockpit757Trim", .003);
      tile(radios, x, z, .116, panelWidth - .008, "cockpit757Panel", .008);
      for (const side of [-1, 1]) {
        tile(radios, x + .050, z + side * (panelWidth / 2 - .011), .005, .005,
          "cockpitMetal", .013);
      }
      if (centerRack && x === 3.281) {
        tile(radios, x, z, .092, .118, "cockpit757Grip", .013);
        tile(radios, x - .027, z, .017, .086, "cockpitGrip", .018);
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 5; col++) {
            tile(radios, x - .005 + row * .012, z + (col - 2) * .016,
              .009, .012, "cockpit757Trim", .018);
          }
        }
        continue;
      }
      if (x === 3.543 && z < 0) {
        tile(radios, x, z, .096, .153, "cockpit757Grip", .014, .009);
        tile(radios, x - .017, z, .059, .118, "cockpitMark", .023, .0017);
        tile(radios, x + .024, z, .015, .132, "cockpitMetal", .023, .003);
        continue;
      }
      for (const side of [-1, 1]) {
        const offset = side * .049;
        tile(radios, x - .030, z + offset, .026, .066, "cockpitGrip", .013);
        for (let i = 0; i < 5; i++) {
          tile(radios, x - .029, z + offset + .009 * (i - 2), .010, .003,
            centerRack ? "cockpitGreen" : "cockpitAmber", .018, .0008);
        }
        knob(radios, x + .027, z + offset, .016, "cockpit757Beige");
      }
      for (const offset of [-.025, 0, .025]) {
        tile(radios, x + .005, z + offset, .012, .013, "cockpitGrip", .012, .006);
      }
    }
  }
  for (const z of [-.106, .106]) {
    tile(radios, 2.947, z, .034, .030, "cockpitGrip", .011);
    tile(radios, 2.947, z, .028, .021, "cockpitRed", .016, .012);
  }
  return parts;
}

function mirrored(mesh: THREE.BufferGeometry): THREE.BufferGeometry {
  const copy = mesh.clone().scale(1, 1, -1);
  // Reverse the mirrored winding while retaining the reflected outward vertex normals.
  const index = copy.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const second = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, second);
  }
  return copy;
}

/** Static 757-200 crew stations. X points aft and the captain is at positive Z. */
export function b757CrewStations(): { seats: Parts; yokes: Parts; pedestal: Parts } {
  const captainSeat = seat().map(part => part.translate(0, 0, pilotZ));
  const yokes = [-1, 1].flatMap(side => controls(side).map(part => part.translate(0, 0, side * pilotZ)));
  return { seats: [...captainSeat, ...captainSeat.map(mirrored)], yokes, pedestal: centerPedestal() };
}
