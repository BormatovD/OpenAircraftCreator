import * as THREE from "three";

type Point2 = [number, number];
type Point3 = [number, number, number];
type Tone = "cockpitSlate" | "cockpitFace" | "cockpitTrim" | "cockpitGrip" |
  "cockpitMark" | "cockpitAmber" | "cockpitRed" | "cockpitDisplay";
type Panel = (y: number, z: number) => number;

// X increases aft. From the flight crew's side, screen coordinates increase rightward (-Z) and up (+Y).
type Display = {
  polygon: (points: Point2[], color: number) => void;
  rect: (left: number, bottom: number, right: number, top: number, color: number) => void;
  line: (from: Point2, to: Point2, width: number, color: number) => void;
  arc: (u: number, v: number, radius: number, start: number, end: number, width: number, color: number) => void;
};

const phosphor = 0x80db99;
const dimGreen = 0x427e59;
const white = 0xc3cfcc;
const cyan = 0x85c9e6;
const amber = 0xe7be55;
const ink = 0x111921;

function primaryFlightDisplay(screen: Display) {
  const { polygon, rect, line } = screen;
  rect(0, 0, 1, 1, ink);
  rect(.22, .21, .78, .81, 0x367dad);
  polygon([[.22, .21], [.78, .21], [.78, .50], [.22, .54]], 0x8c5c37);
  line([.22, .54], [.78, .50], .018, white);
  for (const [y, span] of [[.35, .065], [.43, .105], [.61, .095], [.70, .062]]) {
    line([.5 - span, y], [.5 + span, y - .013], .012, white);
  }
  line([.34, .51], [.42, .51], .020, amber);
  line([.58, .51], [.66, .51], .020, amber);
  rect(.480, .485, .520, .520, amber);
  polygon([[.475, .757], [.525, .757], [.50, .79]], white);

  for (const [left, right] of [[.043, .225], [.775, .957]]) {
    rect(left, .21, right, .81, 0x333e47);
    for (const y of [.27, .38, .62, .73]) {
      rect(right - .077, y, right - .015, y + .014, white);
    }
    rect(left - .007, .466, right + .007, .542, 0x151b21);
    rect(left + .025, .497, right - .028, .515, white);
  }
  for (const [u, color] of [[.25, phosphor], [.43, cyan], [.62, phosphor]]) {
    rect(u, .895, u + .116, .916, color);
  }
  rect(.28, .068, .72, .133, 0x303d46);
  for (const u of [.345, .437, .545, .637]) rect(u, .107, u + .014, .135, white);
}

function navigationDisplay(screen: Display) {
  const { polygon, rect, line, arc } = screen;
  rect(0, 0, 1, 1, ink);
  const centerY = .16;
  // Radar ranges look elliptical on the slightly taller-than-wide glass.
  arc(.5, centerY, .224, 40, 140, .012, 0x385753);
  arc(.5, centerY, .455, 44, 136, .013, 0x53716d);
  arc(.5, centerY, .674, 54, 126, .017, 0xaebaac);
  for (const degrees of [59, 74, 90, 106, 121]) {
    const angle = degrees * Math.PI / 180;
    const tick = (radius: number): Point2 => [.5 + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius];
    line(tick(.649), tick(.699), .012, white);
  }
  line([.5, .175], [.56, .48], .014, phosphor);
  line([.56, .48], [.44, .67], .014, phosphor);
  line([.44, .67], [.51, .76], .014, phosphor);
  for (const [x, y] of [[.56, .48], [.44, .67]]) {
    polygon([[x - .018, y], [x, y - .018], [x + .018, y], [x, y + .018]], phosphor);
    rect(x + .026, y + .012, x + .135, y + .029, dimGreen);
  }
  polygon([[.485, .138], [.461, .16], [.488, .161], [.50, .212], [.512, .161], [.539, .16], [.515, .138]], white);
  rect(.058, .909, .237, .928, phosphor);
  rect(.058, .871, .194, .888, white);
  rect(.694, .909, .926, .928, cyan);
  rect(.753, .087, .922, .103, dimGreen);
}

function engineDisplay(screen: Display) {
  const { rect, line, arc } = screen;
  rect(0, 0, 1, 1, 0x101915);
  for (const u of [.284, .714]) {
    for (const [v, angle] of [[.74, 54], [.47, 105]]) {
      arc(u, v, .134, -26, 206, .014, dimGreen);
      line([u, v], [u + Math.cos(angle * Math.PI / 180) * .112, v + Math.sin(angle * Math.PI / 180) * .112], .016, phosphor);
      rect(u - .064, v - .082, u + .064, v - .060, phosphor);
    }
  }
  rect(.458, .781, .542, .802, white);
  rect(.458, .510, .542, .531, white);
  rect(.071, .273, .931, .286, 0x49615a);
  rect(.077, .201, .370, .220, cyan);
  rect(.077, .137, .465, .154, phosphor);
  rect(.077, .079, .309, .096, dimGreen);
  rect(.732, .141, .906, .159, phosphor);
}

function systemDisplay(screen: Display) {
  const { rect, polygon, line } = screen;
  rect(0, 0, 1, 1, 0x101915);
  rect(.076, .879, .229, .902, cyan);
  rect(.076, .857, .229, .871, cyan);
  // Fuel synoptic with fuselage, wing tanks and two engine feed paths.
  polygon([[.465, .276], [.535, .276], [.535, .745], [.50, .795], [.465, .745]], 0x39463d);
  for (const [inboard, outboard, u] of [[.474, .147, .325], [.526, .853, .675]]) {
    polygon([[outboard, .442], [outboard, .510], [inboard, .667], [inboard, .536]], 0x344c40);
    line([inboard, .484], [u, .484], .018, dimGreen);
    line([u, .484], [u, .340], .018, phosphor);
    rect(u - .047, .297, u + .047, .348, dimGreen);
    rect(u - .064, .569, u + .064, .590, phosphor);
  }
  rect(.387, .100, .577, .120, phosphor);
  rect(.743, .100, .919, .120, white);
  rect(.078, .169, .923, .181, 0x49615a);
}

function standbyDisplay(screen: Display) {
  const { rect, line } = screen;
  rect(0, 0, 1, 1, ink);
  rect(.20, .195, .80, .80, 0x306d96);
  rect(.20, .195, .80, .472, 0x805833);
  line([.20, .472], [.80, .472], .026, white);
  line([.31, .495], [.432, .495], .024, amber);
  line([.568, .495], [.69, .495], .024, amber);
}

export function a320FlightDisplays(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geometry: THREE.BufferGeometry, tone: Tone) => {
    geometry.userData.tone = tone;
    parts.push(geometry);
  };
  const surface = (tone: Tone, points: Point3[]) => {
    const geometry = new THREE.BufferGeometry();
    const indices = [];
    for (let i = 2; i < points.length; i++) indices.push(0, i - 1, i);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(points.flatMap(([, y, z]) => [z, y]), 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    add(geometry, tone);
  };
  const main: Panel = (y, z) => 2.275 - .27 * y + .14 * Math.max(0, Math.abs(z) - .39);
  const center: Panel = (y) => 2.275 - .27 * y;
  const shield: Panel = (y, z) => 2.333 - .25 * y + .11 * Math.max(0, Math.abs(z) - .39);
  const tile = (panel: Panel, tone: Tone, y: number, z: number, height: number, width: number, offset = 0) => {
    const lo = y - height / 2;
    const hi = y + height / 2;
    const left = z + width / 2;
    const right = z - width / 2;
    surface(tone, [[panel(lo, left) + offset, lo, left], [panel(lo, right) + offset, lo, right],
      [panel(hi, right) + offset, hi, right], [panel(hi, left) + offset, hi, left]]);
  };
  const box = (tone: Tone, x: number, y: number, z: number, depth: number, height: number, width: number) => {
    add(new THREE.BoxGeometry(depth, height, width).translate(x, y, z), tone);
  };
  const control = (panel: Panel, y: number, z: number, radius: number) => {
    const knob = new THREE.CylinderGeometry(radius * .84, radius, .022, 8);
    knob.rotateZ(-Math.PI / 2).translate(panel(y, z) + .014, y, z);
    add(knob, "cockpitGrip");
    tile(panel, "cockpitMark", y + radius * .4, z, radius * .49, .0037, .028);
  };

  // One continuous visor with angled ends, an inset fascia and a forward-sloping top.
  const shieldStations = [-1.17, -.39, .39, 1.17];
  const section = (z: number): Point3[] => {
    const sweep = Math.max(0, Math.abs(z) - .39);
    const tip = .15 * Math.max(0, Math.abs(z) - .98);
    return [[1.82 + .16 * sweep, .312 - tip, z], [shield(.349, z) - .024, .349 - tip, z],
      [shield(.329, z), .329 - tip, z], [shield(.244, z), .244, z], [main(.217, z) - .043, .217, z]];
  };
  for (let i = 1; i < shieldStations.length; i++) {
    const left = section(shieldStations[i]);
    const right = section(shieldStations[i - 1]);
    surface("cockpitTrim", [left[1], right[1], right[0], left[0]]);
    surface("cockpitTrim", [left[2], right[2], right[1], left[1]]);
    surface("cockpitFace", [left[3], right[3], right[2], left[2]]);
    surface("cockpitTrim", [left[4], right[4], right[3], left[3]]);
  }
  for (const side of [-1, 1]) {
    const [front, edge, peak, bottom, underside] = section(side * 1.17);
    const closing = [front, underside, bottom, peak, edge];
    surface("cockpitTrim", side === 1 ? closing : closing.reverse());
  }

  tile(center, "cockpitSlate", -.014, 0, .492, .78);
  tile(center, "cockpitTrim", -.246, 0, .026, .680, .004);
  for (const side of [-1, 1]) {
    tile(main, "cockpitSlate", .076, side * .78, .312, .78);
    tile(main, "cockpitTrim", -.089, side * .78, .028, .78, .005);
    box("cockpitSlate", 2.151, -.097, side * .805, .244, .058, .711);
    tile(main, "cockpitFace", .064, side * 1.128, .215, .065, .005);
    for (const y of [-.013, .013, .039, .065, .091]) tile(main, "cockpitTrim", y, side * 1.127, .005, .044, .008);
    tile(shield, "cockpitTrim", .285, side * .619, .066, .368, .003);
    tile(shield, "cockpitAmber", .279, side * .911, .025, .035, .006);
    tile(shield, "cockpitRed", .279, side * .957, .025, .032, .006);
    tile(shield, "cockpitFace", .282, side * 1.033, .035, .080, .005);
    for (const z of [.530, .687]) control(shield, .277, side * z, .015);
    for (const z of [.563, .593, .623, .653]) tile(shield, "cockpitFace", .302, side * z, .013, .019, .008);
    tile(shield, "cockpitMark", .302, side * .525, .005, .026, .009);
    tile(shield, "cockpitMark", .302, side * .687, .005, .026, .009);
  }

  function glass(panel: Panel, y: number, z: number, height: number, width: number, draw: (screen: Display) => void, offset = 0) {
    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let depth = offset + .009;
    const polygon = (points: Point2[], color: number) => {
      const pigment = new THREE.Color(color);
      const first = positions.length / 3;
      for (const [u, v] of points) {
        const py = y + (v - .5) * height;
        const pz = z + (.5 - u) * width;
        positions.push(panel(py, pz) + depth, py, pz);
        uvs.push(u, v);
        colors.push(pigment.r, pigment.g, pigment.b);
      }
      const contour = points.map(([u, v]) => new THREE.Vector2(u, v));
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
        indices.push(first + a, first + b, first + c);
      }
      depth += .00013;
    };
    const line = (from: Point2, to: Point2, weight: number, color: number) => {
      const du = to[0] - from[0];
      const dv = to[1] - from[1];
      const scale = weight / (2 * Math.hypot(du, dv));
      const nx = -dv * scale;
      const ny = du * scale;
      polygon([[from[0] - nx, from[1] - ny], [to[0] - nx, to[1] - ny],
        [to[0] + nx, to[1] + ny], [from[0] + nx, from[1] + ny]], color);
    };
    draw({
      polygon,
      line,
      rect: (left, bottom, right, top, color) => polygon([[left, bottom], [right, bottom], [right, top], [left, top]], color),
      arc: (u, v, r, start, end, weight, color) => {
        const count = Math.ceil((end - start) / 18);
        const point = (angle: number, radius: number): Point2 => [u + Math.cos(angle) * radius, v + Math.sin(angle) * radius];
        const outer: Point2[] = [];
        const inner: Point2[] = [];
        for (let i = 0; i <= count; i++) {
          const angle = (start + (end - start) * i / count) * Math.PI / 180;
          outer.push(point(angle, r + weight / 2));
          inner.push(point(angle, r - weight / 2));
        }
        polygon([...outer, ...inner.reverse()], color);
      },
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    add(geometry, "cockpitDisplay");
  }

  // The four outer screens are co-planar with their neighboring pilot's instruments.
  function unit(panel: Panel, y: number, z: number, height: number, width: number, draw: (screen: Display) => void) {
    tile(panel, "cockpitTrim", y, z, height + .029, width + .033, .003);
    tile(panel, "cockpitFace", y, z, height + .012, width + .014, .006);
    glass(panel, y, z, height, width, draw);
  }
  for (const side of [-1, 1]) {
    unit(main, .077, side * .934, .224, .244, primaryFlightDisplay);
    unit(main, .077, side * .625, .224, .248, navigationDisplay);
  }
  unit(center, .113, 0, .208, .239, engineDisplay);
  unit(center, -.126, 0, .200, .239, systemDisplay);
  unit(center, .131, .258, .104, .111, standbyDisplay);
  tile(center, "cockpitFace", -.049, .258, .086, .117, .004);
  for (const y of [-.067, -.033]) tile(center, "cockpitMark", y, .258, .004, .064, .007);
  tile(center, "cockpitFace", .102, -.258, .137, .125, .003);
  control(center, .105, -.258, .027);

  tile(shield, "cockpitSlate", .288, 0, .078, .733, .004);
  for (const z of [-.269, -.093, .093, .269]) {
    control(shield, .272, z, .015);
    glass(shield, .307, z, .025, .106, ({ rect }) => {
      rect(0, 0, 1, 1, 0x232820);
      for (const u of [.23, .42, .61, .78]) rect(u, .31, u + .066, .69, 0xe0b95a);
    });
  }
  for (const z of [-.33, -.208, -.157, -.032, .032, .157, .208, .33]) {
    tile(shield, "cockpitTrim", .268, z, .019, .033, .008);
    tile(shield, "cockpitMark", .271, z, .0035, .022, .010);
  }
  return parts;
}
