import * as THREE from "three";

type Point = [x: number, y: number, z: number];
type Profile = [number, number];
type Section = [station: number, center: number, halfDepth: number, halfWidth: number];
type Tone = "cockpitTuPanel" | "cockpitTuTrim" | "cockpitTuLiner" | "cockpitTuGrip"
  | "cockpitTuCream" | "cockpitTuSeat" | "cockpitTuFloor" | "cockpitMark" | "cockpitMetal"
  | "cockpitHarness" | "cockpitAmber" | "cockpitGreen" | "cockpitRed";
type Parts = THREE.BufferGeometry[];

const floor = -.48;
const pilotZ = .715;

function finish(geometry: THREE.BufferGeometry, tone: Tone): THREE.BufferGeometry {
  geometry.userData.tone = tone;
  return geometry;
}

function box(center: Point, size: Point, tone: Tone, pitch = 0): THREE.BufferGeometry {
  return finish(new THREE.BoxGeometry(...size).rotateZ(pitch).translate(...center), tone);
}

function pin(from: Point, to: Point, radius: number, tone: Tone, endRadius = radius): THREE.BufferGeometry {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const axis = end.clone().sub(start);
  const rotation = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), axis.clone().normalize(),
  );
  return finish(new THREE.CylinderGeometry(endRadius, radius, axis.length(), 12)
    .applyQuaternion(rotation).translate(...start.lerp(end, .5).toArray()), tone);
}

function profile(points: readonly Profile[], width: number, tone: Tone, bevel = 0): THREE.BufferGeometry {
  const outline = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)));
  const mesh = new THREE.ExtrudeGeometry(outline, {
    depth: width, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2,
  });
  return finish(mesh.translate(0, 0, -width / 2), tone);
}

function loft(axis: "x" | "y", sections: Section[], tone: Tone, exponent = .57): THREE.BufferGeometry {
  const sides = 20;
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const rounded = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), exponent);
  function point(station: number, center: number, lateral: number) {
    positions.push(...(axis === "x" ? [station, center, lateral] : [center, station, lateral]));
  }
  function triangle(a: number, b: number, c: number) {
    if (axis === "x") indices.push(a, b, c);
    else indices.push(a, c, b);
  }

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
    uv.push(.5, .5);
    for (let j = 0; j < sides; j++) {
      const source = (end * sides + j) * 3;
      positions.push(positions[source], positions[source + 1], positions[source + 2]);
      const angle = j * 2 * Math.PI / sides;
      uv.push(.5 + .5 * Math.cos(angle), .5 + .5 * Math.sin(angle));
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
  return finish(mesh, tone);
}

/** Gray cushions on the cream seat shell seen on RA-64518. */
export function tu214CockpitSeat(x: number, z: number): Parts {
  const parts: Parts = [
    box([.020, -.221, 0], [.333, .144, .282], "cockpitTuCream", -.08),
    loft("x", [
      [-.275, -.117, .011, .166], [-.248, -.118, .031, .222],
      [-.171, -.122, .036, .233], [.137, -.145, .034, .221], [.208, -.149, .024, .193],
    ], "cockpitTuCream"),
    loft("x", [
      [-.273, -.066, .017, .161], [-.250, -.064, .045, .211],
      [-.173, -.063, .056, .230], [.110, -.079, .052, .225], [.201, -.096, .037, .182],
    ], "cockpitTuSeat"),
    loft("y", [
      [-.147, .171, .030, .163], [-.082, .191, .054, .208], [.081, .214, .055, .217],
      [.285, .245, .051, .217], [.453, .268, .038, .210], [.543, .286, .025, .188],
      [.569, .290, .011, .152],
    ], "cockpitTuCream", .45),
    loft("y", [
      [-.102, .129, .028, .162], [-.033, .148, .061, .197], [.102, .170, .056, .209],
      [.271, .199, .053, .209], [.451, .232, .044, .202], [.543, .252, .037, .198],
      [.583, .265, .025, .183], [.599, .271, .012, .147],
    ], "cockpitTuSeat", .47),
    box([.280, .361, 0], [.009, .039, .156], "cockpitTuLiner", -.15),
    box([-.074, -.013, .012], [.054, .014, .047], "cockpitMetal", -.08),
    box([-.076, -.005, .012], [.039, .008, .033], "cockpitTuGrip", -.08),
  ];
  for (const hand of [-1, 1]) {
    const rail = hand * .160;
    const arm = hand * .247;
    const strap = hand * .101;
    parts.push(
      box([.002, floor + .011, rail], [.555, .022, .044], "cockpitMetal"),
      box([.002, floor + .024, rail], [.516, .009, .018], "cockpitTuGrip"),
      box([.165, floor + .031, rail], [.143, .024, .054], "cockpitTuCream"),
      pin([-.147, -.438, rail], [-.116, -.270, rail], .022, "cockpitTuLiner"),
      pin([.166, -.438, rail], [.120, -.263, rail], .025, "cockpitTuLiner"),
      profile([[-.003, -.154], [.183, -.147], [.213, -.100], [.191, .092],
        [.128, .154], [.078, .132], [.104, -.018], [.010, -.090]], .042, "cockpitTuCream", .007)
        .translate(0, 0, arm),
      loft("x", [
        [-.185, .174, .012, .023], [-.164, .176, .024, .034],
        [.058, .162, .025, .033], [.142, .145, .017, .025],
      ], "cockpitTuGrip", .46).translate(0, 0, arm),
      box([.061, -.085, arm + hand * .026], [.047, .023, .004], "cockpitTuGrip", .32),
      loft("y", [
        [.012, .097, .004, .018], [.094, .115, .004, .018], [.265, .146, .004, .017],
        [.442, .187, .004, .016], [.530, .220, .004, .017], [.554, .244, .004, .016],
      ], "cockpitHarness", .48).translate(0, 0, strap),
      box([.123, .152, strap], [.012, .028, .040], "cockpitMetal", -.18),
      loft("x", [
        [-.089, -.011, .004, .017], [.001, -.017, .005, .019],
        [.106, -.027, .005, .019], [.152, -.049, .004, .019],
      ], "cockpitHarness", .49).rotateY(-hand * .80).translate(0, 0, hand * .090),
    );
  }
  return parts.map(part => part.translate(x, 0, z));
}

function yoke(side: number): Parts {
  const parts: Parts = [
    box([2.885, floor + .016, 0], [.238, .032, .224], "cockpitTuLiner"),
    loft("y", [
      [floor + .016, 2.885, .085, .087], [-.421, 2.891, .095, .097],
      [-.300, 2.911, .107, .120], [-.145, 2.950, .110, .132], [-.122, 2.956, .102, .123],
    ], "cockpitTuPanel", .45),
    loft("y", [
      [-.146, 2.954, .108, .125], [-.130, 2.956, .110, .129], [-.106, 2.958, .096, .115],
      [-.020, 2.967, .064, .082], [-.006, 2.967, .057, .072],
    ], "cockpitTuGrip", .48),
    loft("y", [
      [-.039, 2.970, .048, .057], [.004, 2.961, .046, .055], [.068, 2.947, .041, .063],
      [.126, 2.936, .040, .080], [.153, 2.929, .031, .087],
    ], "cockpitTuGrip", .46),
    box([2.966, .139, 0], [.004, .018, .046], "cockpitMetal", .24),
    box([2.969, .140, .001], [.001, .011, .027], "cockpitMark", .24),
  ];
  for (let rib = 0; rib < 6; rib++) {
    const y = -.129 + rib * .017;
    const depth = .109 - rib * .008;
    const width = .128 - rib * .009;
    parts.push(loft("y", [
      [y, 2.956 + rib * .002, depth, width],
      [y + .004, 2.956 + rib * .002, depth + .002, width + .002],
      [y + .008, 2.956 + rib * .002, depth - .003, width - .003],
    ], "cockpitTuGrip", .48));
  }
  for (const hand of [-1, 1]) {
    const horn = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.932, .117, hand * .046), new THREE.Vector3(2.923, .166, hand * .081),
      new THREE.Vector3(2.918, .214, hand * .116), new THREE.Vector3(2.925, .218, hand * .142),
      new THREE.Vector3(2.959, .182, hand * .199), new THREE.Vector3(2.974, .169, hand * .216),
    ]);
    parts.push(
      finish(new THREE.TubeGeometry(horn, 20, .026, 10, false), "cockpitTuGrip"),
      finish(new THREE.SphereGeometry(.025, 12, 8).translate(2.974, .169, hand * .216), "cockpitTuGrip"),
      pin([2.908, .211, hand * .111], [2.945, .223, hand * .124], .028, "cockpitTuGrip", .025),
      pin([2.943, .222, hand * .125], [2.951, .224, hand * .127],
        .011, hand === side ? "cockpitRed" : "cockpitTuTrim", .010),
      pin([2.497, -.454, hand * .113], [2.497, -.356, hand * .113], .017, "cockpitMetal"),
      box([2.489, -.334, hand * .113], [.027, .161, .123], "cockpitTuGrip", -.27),
    );
    for (const height of [-.048, -.024, 0, .024, .048]) {
      parts.push(box([2.505 + height * .27, -.334 + height, hand * .113],
        [.012, .009, .111], "cockpitMetal", -.27));
    }
  }
  return parts.map(part => part.translate(0, 0, side * pilotZ));
}

function centerPedestal(): Parts {
  const parts: Parts = [];
  const cdu = { x: 2.55, y: -.20, slope: -.53 };
  const radios = { x: 2.889, y: -.351, slope: .083 };
  const faceY = (face: typeof cdu, x: number) => face.y + (x - face.x) * face.slope;

  function tile(face: typeof cdu, x: number, z: number, length: number, width: number,
    tone: Tone, lift = 0, thickness = .004) {
    const pitch = Math.atan(face.slope);
    parts.push(box([x, faceY(face, x) + lift + thickness / 2, z],
      [length / Math.cos(pitch), thickness, width], tone, pitch));
  }

  function knob(x: number, z: number, radius: number, tone: Tone, height: number) {
    const y = faceY(radios, x) + .008;
    parts.push(pin([x, y, z], [x, y + height, z], radius, tone, radius * .84));
    tile(radios, x - radius * .37, z, radius * .64, .0028, "cockpitMark", height + .010, .0014);
  }

  parts.push(
    profile([[2.547, -.206], [2.871, -.377], [3.495, -.326], [3.591, -.309],
      [3.611, -.342], [3.568, floor], [2.548, floor]], .510, "cockpitTuCream", .005),
    profile([[2.548, -.201], [2.845, -.358], [2.889, -.352], [3.529, -.298],
      [3.587, -.308], [3.598, -.329], [2.882, -.382], [2.544, -.222]],
    .596, "cockpitTuPanel", .005),
    profile([[2.554, -.219], [2.891, -.384], [3.596, -.331], [3.591, -.347], [2.887, -.397],
      [2.552, -.234]], .602, "cockpitTuLiner", .004),
    box([3.602, -.381, 0], [.021, .100, .181], "cockpitTuPanel", .19),
    box([3.616, -.348, 0], [.021, .020, .129], "cockpitTuGrip", .19),
    box([3.613, -.410, 0], [.012, .019, .081], "cockpitTuCream", .19),
  );

  // Two sloped control-display units meet the main instrument panel.
  for (const z of [-.180, .180]) {
    tile(cdu, 2.699, z, .283, .198, "cockpitTuTrim", .002, .010);
    tile(cdu, 2.699, z, .270, .183, "cockpitTuPanel", .013);
    tile(cdu, 2.617, z, .105, .159, "cockpitTuGrip", .020, .012);
    tile(cdu, 2.615, z, .085, .126, "cockpitTuTrim", .033, .002);
    for (let row = 0; row < 6; row++) {
      const x = 2.584 + row * .012;
      for (const hand of [-1, 1]) {
        tile(cdu, x, z + hand * .068, .007, .010, "cockpitTuGrip", .036);
        tile(cdu, x + .001, z + hand * .031, .0019, .027 - (row % 3) * .004,
          hand > 0 && row === 0 ? "cockpitAmber" : "cockpitGreen", .037, .001);
      }
    }
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 8; col++) {
        const x = 2.685 + row * .020;
        const key = z + (col - 3.5) * .019;
        tile(cdu, x, key, .012, .015, "cockpitTuGrip", .018, .005);
        tile(cdu, x - .001, key, .002, .005, "cockpitMark", .0235, .001);
      }
    }
  }

  // The thrust levers stand between the paired CDUs and the two banks of radios.
  const quadrant = { x: 2.851, y: -.339, slope: -.020 };
  parts.push(
    profile([[2.779, -.346], [2.805, -.322], [2.889, -.305], [3.063, -.305],
      [3.145, -.329], [3.168, -.349], [3.168, -.370], [2.779, -.370]], .174, "cockpitTuTrim", .005),
  );
  for (const z of [-.040, .040]) {
    tile(quadrant, 2.972, z, .307, .033, "cockpitTuGrip", .034, .008);
    parts.push(
      profile([[2.939, -.312], [2.974, -.315], [2.978, -.237], [2.958, -.160],
        [2.923, -.143], [2.908, -.165], [2.935, -.234]], .038, "cockpitTuGrip", .005)
        .translate(0, 0, z),
      profile([[2.897, -.190], [2.884, -.169], [2.885, -.136], [2.901, -.120],
        [2.925, -.119], [2.952, -.131], [2.965, -.152], [2.959, -.178], [2.946, -.191]],
      .052, "cockpitTuGrip", .006).translate(0, 0, z),
      box([2.960, -.152, z], [.003, .018, .024], "cockpitMark", .20),
      pin([2.904, -.195, z], [2.921, -.219, z], .009, "cockpitRed"),
      pin([2.927, -.242, z], [2.898, -.208, z], .009, "cockpitMetal"),
      pin([2.896, -.207, z - .020], [2.896, -.207, z + .020], .011, "cockpitTuGrip"),
    );
    for (let i = 0; i < 10; i++) {
      tile(quadrant, 2.842 + i * .027, z * 1.70, .0027, i % 3 ? .008 : .012, "cockpitMark", .043, .0015);
    }
  }

  for (const hand of [-1, 1]) {
    const z = .197 * hand;
    for (const [i, x] of [2.938, 3.073, 3.210, 3.346].entries()) {
      tile(radios, x, z, .119, .181, "cockpitTuTrim", .002, .007);
      tile(radios, x, z, .111, .170, "cockpitTuPanel", .009, .003);
      for (const offset of [-.044, .044]) {
        tile(radios, x - .033, z + offset, .020, .070, "cockpitTuGrip", .014, .006);
        for (let digit = 0; digit < 5; digit++) {
          tile(radios, x - .033, z + offset + (digit - 2) * .009, .008, .0030,
            i < 2 ? "cockpitAmber" : "cockpitGreen", .021, .0009);
        }
        knob(x + .026, z + offset, i % 2 ? .015 : .011, i % 2 ? "cockpitTuCream" : "cockpitTuGrip",
          i % 2 ? .026 : .013);
      }
      for (const offset of [-.041, 0, .041]) {
        tile(radios, x - .002, z + offset, .011, .019, "cockpitTuGrip", .014, .006);
        tile(radios, x - .002, z + offset, .002, .006, "cockpitMark", .020, .001);
      }
    }
    tile(radios, 3.482, z, .104, .171, "cockpitTuTrim", .005, .006);
    for (const offset of [-.058, -.019, .019, .058]) {
      tile(radios, 3.472, z + offset, .025, .029, "cockpitTuGrip", .013, .006);
      tile(radios, 3.472, z + offset, .004, .014, "cockpitMark", .020, .001);
    }
    const leverZ = .106 * hand;
    tile(radios, 3.138, leverZ, .196, .025, "cockpitTuGrip", .010, .006);
    pin([3.127, -.329, leverZ], [3.098, -.249, leverZ], .008, "cockpitMetal");
    pin([3.097, -.249, leverZ - .022], [3.097, -.249, leverZ + .022],
      .015, hand > 0 ? "cockpitTuGrip" : "cockpitTuCream");
  }
  tile(radios, 3.385, 0, .261, .163, "cockpitTuTrim", .005, .005);
  for (const z of [-.052, .052]) {
    tile(radios, 3.280, z, .060, .028, "cockpitTuGrip", .014, .005);
    pin([3.275, -.311, z], [3.266, -.284, z], .008, "cockpitMetal");
    box([3.265, -.281, z], [.023, .018, .026], "cockpitRed", -.17);
  }
  knob(3.449, 0, .026, "cockpitTuGrip", .027);
  tile(radios, 3.509, 0, .031, .097, "cockpitTuCream", .015, .005);
  // Shorten the radio rack behind the throttles to clear the transverse seat rails.
  for (const part of parts) {
    const positions = part.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      if (x > 3.17) positions.setX(i, 3.17 + .75 * (x - 3.17));
    }
  }
  return parts;
}

/** Static Tu-214 crew stations. X points aft and positive Z is the captain's station. */
export function tu214CrewStations(): { seats: Parts; yokes: Parts; pedestal: Parts } {
  return {
    seats: [-pilotZ, pilotZ].flatMap(z => tu214CockpitSeat(3.37, z)),
    yokes: [-1, 1].flatMap(yoke),
    pedestal: centerPedestal(),
  };
}
