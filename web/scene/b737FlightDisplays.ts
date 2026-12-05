import * as THREE from "three";
import { flightDisplayGeometry, type DisplayDrawing } from "./flightDeckDisplay.ts";

type Point2 = [number, number];
type Point3 = [number, number, number];
type Panel = (y: number, z: number) => number;
type Tone = "cockpitGrey" | "cockpitGreyDark" | "cockpitGreyLight" |
  "cockpitTrim" | "cockpitFace" | "cockpitGrip" | "cockpitMark" | "cockpitMetal" |
  "cockpitAmber" | "cockpitRed";

const ink = 0x101419;
const white = 0xd4dedb;
const green = 0x79cb97;
const magenta = 0xd58ad4;
const amber = 0xebbf55;
const muted = 0x435652;

const digitSegments = [
  "abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgecd", "abc", "abcdefg", "abfgcd",
];

function numbers(draw: Pick<DisplayDrawing, "rect">, value: string, u: number, v: number,
  height: number, width: number, tint: number) {
  const segments: Record<string, [number, number, number, number]> = {
    a: [.16, .88, .84, 1], b: [.84, .53, 1, .95], c: [.84, .05, 1, .47],
    d: [.16, 0, .84, .12], e: [0, .05, .16, .47], f: [0, .53, .16, .95],
    g: [.16, .44, .84, .56],
  };
  for (const [index, digit] of Array.from(value).entries()) {
    const x = u + index * width * 1.24;
    for (const segment of digitSegments[Number(digit)]) {
      const [left, bottom, right, top] = segments[segment];
      draw.rect(x + left * width, v + bottom * height, x + right * width, v + top * height, tint);
    }
  }
}

function primaryFlightDisplay(screen: DisplayDrawing) {
  const { arc, line, polygon, rect } = screen;
  rect(0, 0, 1, 1, ink);
  rect(.215, .242, .777, .779, 0x4384b7);
  rect(.215, .242, .777, .508, 0x95653b);
  line([.215, .508], [.777, .508], .009, white);
  for (const [y, half] of [[.33, .082], [.40, .044], [.453, .071], [.56, .066], [.619, .043], [.683, .088]]) {
    line([.50 - half, y], [.50 + half, y], .007, white);
  }
  arc(.5, .492, .285, 53, 127, .008, white);
  polygon([[.477, .731], [.523, .731], [.5, .768]], white);
  rect(.483, .708, .517, .719, white);
  for (const side of [-1, 1]) {
    const wing = (u: number): number => .5 + side * u;
    line([wing(.067), .507], [wing(.154), .507], .015, amber);
    line([wing(.067), .507], [wing(.067), .485], .015, amber);
  }
  line([.334, .549], [.661, .549], .011, magenta);
  line([.514, .395], [.514, .652], .011, magenta);

  for (const [left, right, value] of [[.039, .206, "236"], [.783, .938, "8400"]] as const) {
    rect(left, .214, right, .800, 0x39464d);
    for (const y of [.265, .332, .403, .589, .656, .722, .777]) {
      rect(right - .028, y, right, y + .008, white);
    }
    rect(left - .012, .464, right + .01, .546, 0x151d22);
    numbers(screen, value, left + .006, .485, .040, .028, white);
  }
  polygon([[.195, .623], [.215, .606], [.215, .640]], magenta);
  polygon([[.781, .572], [.758, .589], [.758, .555]], magenta);

  const headingY = -.258;
  arc(.5, headingY, .446, 57, 123, .009, white);
  for (const u of [.292, .392, .5, .608, .708]) rect(u, .127, u + .007, .163, white);
  polygon([[.486, .196], [.514, .196], [.50, .164]], white);
  numbers(screen, "246", .448, .056, .038, .028, magenta);
  for (const u of [.268, .45, .628]) rect(u, .889, u + .115, .905, green);
  rect(.4, .844, .597, .86, white);
}

function navigationDisplay(screen: DisplayDrawing) {
  const { arc, line, polygon, rect } = screen;
  rect(0, 0, 1, 1, ink);
  for (const [r, start] of [[.248, 36], [.433, 46], [.666, 54]]) {
    arc(.5, .163, r, start, 180 - start, .010, r > .60 ? white : muted);
  }
  for (const degrees of [55, 64, 73, 82, 90, 98, 107, 116, 125]) {
    const theta = degrees * Math.PI / 180;
    const radial = (r: number): Point2 => [.5 + r * Math.cos(theta), .163 + r * Math.sin(theta)];
    line(radial(.662), radial(.690), .008, white);
  }
  const route: Point2[] = [[.50, .159], [.506, .405], [.455, .545], [.477, .732]];
  for (let i = 1; i < route.length; i++) {
    line(route[i - 1], route[i], .014, magenta);
    const [u, v] = route[i];
    polygon([[u, v + .023], [u + .016, v], [u, v - .023], [u - .016, v]], magenta);
    rect(u + .032, v + .009, u + .148, v + .019, white);
  }
  line([.498, .155], [.655, .69], .006, 0x748c83);
  polygon([[.50, .208], [.515, .166], [.551, .151], [.551, .140], [.512, .145],
    [.505, .114], [.495, .114], [.488, .145], [.449, .140], [.449, .151], [.485, .166]], white);
  rect(.393, .871, .607, .924, 0x253034);
  numbers(screen, "246", .446, .886, .029, .027, white);
  rect(.061, .937, .202, .951, white);
  rect(.068, .898, .198, .913, green);
  rect(.738, .938, .904, .953, green);
  rect(.738, .903, .944, .918, white);
  rect(.066, .078, .213, .090, white);
  rect(.793, .078, .932, .090, white);
}

function engineDisplay(screen: DisplayDrawing, lower: boolean) {
  const { arc, line, rect } = screen;
  rect(0, 0, 1, 1, ink);
  for (const [i, u] of [.282, .718].entries()) {
    for (const [v, angle, value] of lower
      ? [[.737, 72, "784"], [.427, 130, "521"]] as const
      : [[.747, 61, "892"], [.419, 109, "548"]] as const) {
      arc(u, v, .134, -47, 226, .011, white);
      arc(u, v, .134, 211, 226, .015, 0xde7e59);
      const theta = (angle + i * 7) * Math.PI / 180;
      line([u, v], [u + Math.cos(theta) * .112, v + Math.sin(theta) * .112], .012, white);
      rect(u - .086, v - .112, u + .086, v - .055, 0x243034);
      numbers(screen, value, u - .066, v - .10, .032, .032, white);
    }
  }
  for (const v of [.805, .472]) rect(.455, v, .545, v + .018, white);
  if (lower) {
    for (const u of [.245, .5, .755]) {
      line([u - .078, .173], [u + .078, .173], .009, muted);
      rect(u - .055, .121, u + .055, .136, white);
    }
  } else {
    rect(.100, .157, .9, .164, muted);
    line([.142, .11], [.426, .11], .012, green);
    line([.630, .111], [.825, .111], .012, white);
  }
}

function standbyDisplay(screen: DisplayDrawing) {
  const { arc, line, polygon, rect } = screen;
  rect(0, 0, 1, 1, ink);
  rect(.18, .16, .82, .84, 0x397cb4);
  rect(.18, .16, .82, .49, 0x95653b);
  line([.18, .49], [.82, .49], .018, white);
  line([.35, .59], [.65, .59], .013, white);
  line([.40, .39], [.60, .39], .013, white);
  arc(.5, .48, .329, 55, 125, .015, white);
  polygon([[.472, .748], [.528, .748], [.50, .786]], white);
  line([.265, .513], [.413, .513], .020, amber);
  line([.587, .513], [.735, .513], .020, amber);
}

export function b737FlightDisplays(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geometry: THREE.BufferGeometry, tone: Tone) => {
    geometry.userData.tone = tone;
    parts.push(geometry);
  };

  function surface(tone: Tone, points: Point3[]) {
    const geometry = new THREE.BufferGeometry();
    const indices = [];
    for (let i = 2; i < points.length; i++) indices.push(0, i - 1, i);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(points.flatMap(([, y, z]) => [z, y]), 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    add(geometry, tone);
  }

  function plaque(panel: Panel, tone: Tone, outline: Point2[], offset = 0) {
    surface(tone, outline.map(([z, y]) => [panel(y, z) + offset, y, z]));
  }

  function tile(panel: Panel, tone: Tone, y: number, z: number, h: number, w: number, offset = 0) {
    const left = z + w / 2;
    const right = z - w / 2;
    const bottom = y - h / 2;
    const top = y + h / 2;
    plaque(panel, tone, [[left, bottom], [right, bottom], [right, top], [left, top]], offset);
  }

  function instrument(panel: Panel, tone: Tone, y: number, z: number, r: number, depth: number, offset: number) {
    const knob = new THREE.CylinderGeometry(r * .83, r, depth, 10);
    knob.rotateZ(-Math.PI / 2).translate(panel(y, z) + offset + depth / 2, y, z);
    add(knob, tone);
  }

  function control(panel: Panel, y: number, z: number, radius: number, offset = .009) {
    instrument(panel, "cockpitGrip", y, z, radius, .016, offset);
    tile(panel, "cockpitMark", y + radius * .43, z, radius * .51, .0025, offset + .018);
  }

  const main: Panel = (y, z) => 2.084 - .21 * y + .258 * Math.max(0, Math.abs(z) - .55);
  const visorX = (z: number) => 2.147 + .150 * Math.max(0, Math.abs(z) - .51);
  const shield: Panel = (y, z) => visorX(z) - .16 * (y - .29);
  const pedestalFace: Panel = (y) => 2.08 - .32 * y;

  // Low overhang across the MCP and EFIS panels, with short swept-out returns.
  const stations = [-.925, -.84, -.55, -.51, 0, .51, .55, .84, .925];
  const visorSection = (z: number): Point3[] => {
    const off = Math.abs(z);
    const top = .407 - .25 * Math.max(0, off - .55);
    return [
      [1.73 + .33 * off + .53 * Math.max(0, off - .79), top - .041, z],
      [shield(top, z) - .051, top, z],
      [shield(top, z) + .018, top - .012, z],
      [shield(top, z) + .020, top - .036, z],
      [shield(top, z) + .002, top - .053, z],
      [shield(.261, z), .261, z],
      [main(.225, z) - .015, .225, z],
    ];
  };
  for (let i = 1; i < stations.length; i++) {
    const left = visorSection(stations[i]);
    const right = visorSection(stations[i - 1]);
    surface("cockpitTrim", [left[1], right[1], right[0], left[0]]);
    surface("cockpitGreyDark", [left[2], right[2], right[1], left[1]]);
    surface("cockpitGreyDark", [left[3], right[3], right[2], left[2]]);
    surface("cockpitTrim", [left[4], right[4], right[3], left[3]]);
    surface("cockpitGreyDark", [left[5], right[5], right[4], left[4]]);
    surface("cockpitTrim", [left[6], right[6], right[5], left[5]]);
  }
  for (const z of [stations[0], stations[stations.length - 1]]) {
    const points = visorSection(z);
    surface("cockpitGreyDark", z > 0 ? points.reverse() : points);
  }

  // The central stack extends beneath the side panels toward the control stand.
  plaque(pedestalFace, "cockpitGreyDark", [
    [.285, -.068], [.176, -.284], [-.178, -.284], [-.287, -.070],
    [-.287, .252], [.285, .252],
  ]);
  tile(pedestalFace, "cockpitGrey", .107, 0, .290, .546, .005);
  tile(pedestalFace, "cockpitGrey", -.162, 0, .192, .323, .007);
  tile(pedestalFace, "cockpitGreyLight", -.270, 0, .012, .293, .009);

  function display(panel: Panel, y: number, z: number, h: number, w: number, draw: (screen: DisplayDrawing) => void) {
    tile(panel, "cockpitGreyLight", y, z, h + .037, w + .037, .008);
    tile(panel, "cockpitGreyDark", y, z, h + .028, w + .028, .009);
    tile(panel, "cockpitFace", y, z, h + .016, w + .018, .013);
    for (const [dy, dz] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
      tile(panel, "cockpitMetal", y + dy * (h / 2 + .010), z + dz * (w / 2 + .009), .003, .003, .014);
    }
    parts.push(flightDisplayGeometry(panel, y, z, h, w, draw, .010));
  }

  function dial(panel: Panel, y: number, z: number, radius: number, direction: Point2) {
    instrument(panel, "cockpitGreyDark", y, z, radius, .008, .006);
    parts.push(flightDisplayGeometry(panel, y, z, radius * 1.77, radius * 1.77, ({ arc, line }) => {
      arc(.5, .5, .409, 0, 360, .016, muted);
      for (let i = 0; i < 12; i++) {
        const theta = i * Math.PI / 6;
        const point = (r: number): Point2 => [.5 + r * Math.cos(theta), .5 + r * Math.sin(theta)];
        line(point(i % 3 === 0 ? .297 : .344), point(.388), .016, white);
      }
      line([.5, .5], [.5 + direction[0], .5 + direction[1]], .028, white);
    }, .009));
  }

  for (const side of [-1, 1]) {
    const outer = side * .935;
    const mid = side * .55;
    const inner = side * .285;
    for (const [lo, hi] of [[outer, mid], [mid, inner]]) {
      const [right, left] = [Math.min(lo, hi), Math.max(lo, hi)];
      plaque(main, "cockpitGrey", [
        [left, -.053], [right, -.053], [right, .253], [left, .253],
      ]);
      tile(main, "cockpitGreyDark", -.055, (left + right) / 2, .027, left - right, .004);
    }
    display(main, .091, side * .723, .207, .221, primaryFlightDisplay);
    display(main, .091, side * .439, .207, .221, navigationDisplay);
    tile(main, "cockpitGreyDark", .097, side * .891, .180, .066, .006);
    dial(main, .126, side * .891, .028, [.127, .252]);
    control(main, .046, side * .893, .010);

    tile(main, "cockpitGreyLight", -.040, side * .59, .018, .551, .006);
    for (const z of [.378, .410, .684, .718, .764, .799]) {
      control(main, -.039, side * z, .0069, .007);
    }
    for (const z of [.356, .594, .788, .846]) {
      tile(main, "cockpitMark", .220, side * z, .0027, .025, .009);
    }
    tile(main, "cockpitRed", .215, side * .881, .008, .037, .007);
    for (const z of [.432, .477, .682, .721]) {
      tile(main, "cockpitFace", .224, side * z, .011, .031, .005);
      control(main, .207, side * (z + .005), .008, .006);
    }

    // EFIS controls and the master caution/fire warning pair on each wing of the glareshield.
    tile(shield, "cockpitGrey", .303, side * .625, .068, .199, .006);
    for (const z of [.566, .653]) control(shield, .299, side * z, .013, .010);
    for (const z of [.550, .581, .616, .650, .684, .706]) {
      tile(shield, "cockpitFace", .322, side * z, .010, .013, .009);
      tile(shield, "cockpitMark", .323, side * z, .0025, .007, .010);
    }
    tile(shield, "cockpitFace", .288, side * .703, .018, .021, .009);
    for (const [z, tone] of [[.80, "cockpitAmber"], [.842, "cockpitRed"]] as const) {
      tile(shield, "cockpitFace", .286, side * z, .024, .031, .005);
      tile(shield, tone, .287, side * z, .018, .024, .008);
      tile(shield, "cockpitMark", .287, side * z, .0023, .011, .009);
    }
    for (const z of [.751, .767]) tile(shield, "cockpitFace", .282, side * z, .019, .011, .006);
  }

  display(pedestalFace, .098, 0, .210, .214, (screen) => engineDisplay(screen, false));
  display(pedestalFace, -.142, 0, .167, .133, (screen) => engineDisplay(screen, true));
  display(pedestalFace, .147, .209, .083, .087, standbyDisplay);
  dial(pedestalFace, .035, .211, .031, [.21, .17]);
  dial(pedestalFace, .225, .041, .016, [-.14, .24]);

  // Three landing-gear status lights and the short lever with the wheel-shaped grip.
  tile(pedestalFace, "cockpitGreyDark", .111, -.209, .197, .090, .007);
  for (const [y, z] of [[.184, -.208], [.161, -.187], [.161, -.228]]) {
    tile(pedestalFace, "cockpitFace", y, z, .012, .016, .009);
    parts.push(flightDisplayGeometry(pedestalFace, y, z, .006, .010, ({ rect }) => {
      rect(0, 0, 1, 1, green);
    }, .003));
  }
  tile(pedestalFace, "cockpitFace", .093, -.207, .082, .016, .011);
  instrument(pedestalFace, "cockpitMetal", .088, -.207, .006, .042, .010);
  instrument(pedestalFace, "cockpitGreyLight", .088, -.207, .014, .014, .047);

  tile(shield, "cockpitGrey", .309, 0, .080, 1.03, .003);
  const readouts = [[.457, "246"], [.282, "236"], [.108, "246"], [-.077, "12000"], [-.267, "800"], [-.469, "246"]] as const;
  for (const [z, value] of readouts) {
    const width = value.length === 5 ? .082 : .061;
    tile(shield, "cockpitFace", .326, z, .024, width + .007, .007);
    parts.push(flightDisplayGeometry(shield, .326, z, .022, width, (screen) => drawMcpReadout(screen, value)));
    tile(shield, "cockpitMark", .346, z, .0027, width * .73, .008);
    control(shield, .293, z, value.length === 5 ? .013 : .011, .010);
  }
  for (const z of [.39, .361, .204, .175, .038, 0, -.146, -.179, -.330, -.364, -.403]) {
    tile(shield, "cockpitFace", .288, z, .015, .023, .008);
    tile(shield, "cockpitMark", .290, z, .0024, .012, .009);
  }
  tile(shield, "cockpitGreyLight", .265, -.389, .010, .167, .008);
  return parts;
}

function drawMcpReadout(screen: DisplayDrawing, value: string) {
  const width = value.length === 5 ? .140 : .195;
  const start = (1 - (value.length * 1.24 - .24) * width) / 2;
  screen.rect(0, 0, 1, 1, 0x1b201c);
  numbers(screen, value, start, .24, .52, width, amber);
}
