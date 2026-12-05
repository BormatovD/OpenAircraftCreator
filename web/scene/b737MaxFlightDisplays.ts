import * as THREE from "three";
import { flightDisplayGeometry, type DisplayDrawing } from "./flightDeckDisplay.ts";
import { deckSurface } from "./flightDeckMesh.ts";

type Panel = (y: number, z: number) => number;
type Point2 = [number, number];

const ink = 0x080f18;
const white = 0xd7e9ef;
const cyan = 0x74d9f9;
const green = 0x7dddaf;
const magenta = 0xde8ee3;
const amber = 0xf1c46e;
const muted = 0x466579;

function pane(screen: DisplayDrawing, left: number, right: number): DisplayDrawing {
  const horizontal = (u: number) => left + u * (right - left);
  const point = ([u, v]: Point2): Point2 => [horizontal(u), v];
  return {
    polygon: (points, color) => screen.polygon(points.map(point), color),
    rect: (u1, v1, u2, v2, color) => screen.rect(horizontal(u1), v1, horizontal(u2), v2, color),
    line: (from, to, width, color) => screen.line(point(from), point(to), width * .74, color),
    arc: (u, v, radius, start, end, width, color) => {
      const steps = Math.ceil((end - start) / 9);
      const points = (r: number): Point2[] => Array.from({ length: steps + 1 }, (_, step) => {
        const angle = (start + (end - start) * step / steps) * Math.PI / 180;
        return [horizontal(u + r * Math.cos(angle)), v + r * .71 * Math.sin(angle)];
      });
      screen.polygon([...points(radius + width / 2), ...points(radius - width / 2).reverse()], color);
    },
  };
}

const digitSegments = [
  "abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgecd", "abc", "abcdefg", "abfgcd",
];

function numbers(screen: DisplayDrawing, value: string, left: number, bottom: number,
  height: number, width: number, color: number) {
  const bounds: Record<string, [number, number, number, number]> = {
    a: [.16, .86, .84, 1], b: [.84, .54, 1, .95], c: [.84, .05, 1, .46],
    d: [.16, 0, .84, .14], e: [0, .05, .16, .46], f: [0, .54, .16, .95],
    g: [.16, .43, .84, .57],
  };
  for (const [index, digit] of Array.from(value).entries()) {
    const x = left + index * width * 1.28;
    for (const segment of digitSegments[Number(digit)]) {
      const [u1, v1, u2, v2] = bounds[segment];
      screen.rect(x + u1 * width, bottom + v1 * height, x + u2 * width, bottom + v2 * height, color);
    }
  }
}

function attitude(screen: DisplayDrawing) {
  const { arc, line, polygon, rect } = screen;
  rect(.017, .322, .983, .972, 0x3e82bd);
  rect(.017, .322, .983, .611, 0x90703d);
  line([.017, .611], [.983, .611], .008, white);
  for (const [y, half] of [[.432, .127], [.489, .061], [.549, .107], [.671, .107], [.733, .061], [.788, .124]]) {
    line([.5 - half, y], [.5 + half, y], .007, white);
  }
  arc(.5, .636, .308, 49, 131, .011, white);
  polygon([[.477, .834], [.523, .834], [.5, .862]], white);
  for (const side of [-1, 1]) {
    const u = (distance: number) => .50 + side * distance;
    line([u(.082), .610], [u(.176), .610], .012, amber);
    line([u(.082), .610], [u(.082), .588], .012, amber);
  }
  line([.363, .663], [.637, .663], .010, magenta);
  line([.515, .496], [.515, .723], .008, magenta);

  for (const [left, right, value] of [[.055, .266, "236"], [.754, .949, "8400"]] as const) {
    rect(left, .410, right, .820, 0x233d50);
    for (const v of [.44, .48, .532, .684, .731, .777]) {
      rect(right - .053, v, right, v + .0055, white);
    }
    rect(left - .012, .574, right + .010, .640, 0x142032);
    numbers(screen, value, left + .015, .592, .031, .031, white);
  }
  for (const u of [.131, .434, .724]) rect(u, .912, u + .156, .922, green);
  rect(.121, .885, .883, .891, muted);

  arc(.5, .046, .383, 38, 142, .015, cyan);
  arc(.5, .046, .351, 53, 127, .011, muted);
  for (const u of [.304, .406, .5, .594, .696]) rect(u, .278, u + .007, .297, white);
  polygon([[.481, .333], [.519, .333], [.50, .306]], white);
  numbers(screen, "246", .430, .206, .028, .035, magenta);
  rect(.363, .112, .637, .121, white);
}

function flightData(screen: DisplayDrawing) {
  const { line, rect } = screen;
  rect(.030, .518, .965, .972, 0x254d6a);
  rect(.094, .912, .830, .928, cyan);
  numbers(screen, "246", .146, .791, .066, .116, white);
  for (const [row, value] of ["236", "12000", "8400"].entries()) {
    const y = .708 - row * .065;
    line([.092, y - .018], [.858, y - .018], .006, muted);
    numbers(screen, value, .314, y, .030, .067, row === 0 ? cyan : white);
  }
  rect(.147, .455, .630, .465, muted);
  rect(.147, .424, .490, .434, green);
}

function navigation(screen: DisplayDrawing) {
  const { arc, line, polygon, rect } = screen;
  for (const [radius, color] of [[.245, muted], [.396, muted], [.575, white]]) {
    const start = radius > .5 ? 43 : 24;
    arc(.50, .323, radius, start, 180 - start, .013, color);
  }
  for (const degrees of [46, 57, 68, 79, 90, 101, 112, 123, 134]) {
    const angle = degrees * Math.PI / 180;
    const radial = (r: number): Point2 => [.50 + r * Math.cos(angle), .323 + r * .71 * Math.sin(angle)];
    line(radial(.575), radial(.612), .011, white);
  }
  const route: Point2[] = [[.50, .294], [.50, .441], [.427, .515], [.469, .639]];
  for (let i = 1; i < route.length; i++) {
    line(route[i - 1], route[i], .014, magenta);
    const [u, v] = route[i];
    polygon([[u, v + .012], [u + .017, v], [u, v - .012], [u - .017, v]], magenta);
    rect(u + .041, v + .005, u + .128, v + .012, white);
  }
  polygon([[.496, .338], [.512, .298], [.562, .278], [.562, .270], [.512, .278],
    [.505, .261], [.487, .261], [.482, .278], [.430, .270], [.430, .278], [.481, .298]], white);
  numbers(screen, "246", .394, .811, .033, .058, white);
  rect(.071, .926, .331, .937, green);
  rect(.683, .926, .918, .937, cyan);
  numbers(screen, "236", .076, .876, .027, .059, white);
  numbers(screen, "120", .067, .156, .029, .054, green);
  rect(.072, .122, .222, .131, white);
  rect(.748, .125, .930, .134, white);
}

function engine(screen: DisplayDrawing) {
  const { arc, line, rect } = screen;
  for (const [i, u] of [.250, .750].entries()) {
    for (const [v, angle, value] of [[.783, 61, "892"], [.570, 109, "548"]] as const) {
      arc(u, v, .186, -47, 226, .015, cyan);
      arc(u, v, .186, 218, 237, .017, amber);
      const theta = (angle + i * 7) * Math.PI / 180;
      line([u, v], [u + Math.cos(theta) * .149, v + Math.sin(theta) * .106], .014, white);
      rect(u - .130, v - .102, u + .130, v - .056, 0x2a4052);
      numbers(screen, value, u - .090, v - .091, .022, .051, white);
    }
  }
  for (const v of [.389, .301, .213]) {
    for (const u of [.115, .635]) {
      rect(u, v, u + .25, v + .025, 0x2e4d5e);
      rect(u, v, u + .18, v + .025, cyan);
    }
    rect(.408, v + .006, .592, v + .014, white);
  }
  rect(.157, .105, .833, .115, muted);
}

function systemsStatus(screen: DisplayDrawing) {
  const { rect } = screen;
  rect(.096, .802, .911, .875, 0x1b2b3c);
  rect(.144, .839, .295, .849, cyan);
  rect(.385, .839, .556, .849, white);
  rect(.649, .839, .839, .849, green);
  rect(.139, .752, .429, .761, muted);
  rect(.139, .716, .582, .725, muted);
}

/** Photo-based Boeing 737-8 panel fitted to the flight deck scene, in metres. */
export function b737MaxFlightDisplays(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const main: Panel = (y, z) => 2.084 - .21 * y + .091 * Math.abs(z) + .18 * Math.max(0, Math.abs(z) - .397);
  const brow: Panel = (y, z) => 2.147 - .16 * (y - .29) + .15 * Math.max(0, Math.abs(z) - .51);
  const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const face = (panel: Panel, y: number, z: number, offset = 0) => point(panel(y, z) + offset, y, z);

  function tile(panel: Panel, tone: string, y: number, z: number, height: number, width: number, offset = 0) {
    const top = y + height / 2, bottom = y - height / 2;
    const left = z + width / 2, right = z - width / 2;
    parts.push(deckSurface([face(panel, bottom, left, offset), face(panel, bottom, right, offset),
      face(panel, top, right, offset), face(panel, top, left, offset)], tone));
  }

  function knob(panel: Panel, y: number, z: number, radius: number, depth = .012, tone = "cockpitGrip") {
    const geometry = new THREE.CylinderGeometry(radius * .84, radius, depth, 10)
      .rotateZ(-Math.PI / 2).translate(panel(y, z) + .010 + depth / 2, y, z);
    geometry.userData.tone = tone;
    parts.push(geometry);
    tile(panel, "cockpitMark", y + radius * .4, z, radius * .42, .0018, .011 + depth);
  }

  // The unbroken moulding projects above the screens and meets the side returns.
  const stations = [-.925, -.84, -.51, 0, .51, .84, .925];
  const visor = (z: number) => {
    const off = Math.abs(z);
    const top = .407 - .25 * Math.max(0, off - .55);
    return [
      point(1.73 + .33 * off + .53 * Math.max(0, off - .79), top - .041, z),
      face(brow, top, z, -.051),
      point(brow(top, z) + .018, top - .012, z),
      point(brow(top, z) + .020, top - .034, z),
      face(brow, .256, z),
      face(main, .218, z, -.004),
    ];
  };
  const lipTones = ["cockpitTrim", "cockpitGreyDark", "cockpitGreyDark", "cockpitGreyDark", "cockpitTrim"];
  for (let i = 1; i < stations.length; i++) {
    const a = visor(stations[i - 1]), b = visor(stations[i]);
    for (const [edge, tone] of lipTones.entries()) {
      parts.push(deckSurface([b[edge + 1], a[edge + 1], a[edge], b[edge]], tone));
    }
  }

  const width = .315, height = .219, y = .095;
  for (const side of [1, -1]) {
    const centers = [.565 * side, .229 * side];
    for (const [index, z] of centers.entries()) {
      tile(main, "cockpitGreyDark", y, z, .283, .336);
      tile(main, "cockpitGrey", y, z, height + .030, width + .020, .004);
      tile(main, "cockpitFace", y, z, height + .014, width + .013, .008);
      for (const dy of [-1, 1]) {
        for (const dz of [-1, 1]) {
          tile(main, "cockpitMetal", y + dy * .121, z + dz * .163, .0028, .0028, .013);
        }
      }
      const display = flightDisplayGeometry(main, y, z, height, width, (screen) => {
        screen.rect(0, 0, 1, 1, ink);
        if (index === 0) {
          const left = pane(screen, .025, side > 0 ? .317 : .660);
          const right = pane(screen, side > 0 ? .323 : .666, .975);
          attitude(side > 0 ? right : left);
          flightData(side > 0 ? left : right);
        } else {
          const left = pane(screen, .035, .492);
          const right = pane(screen, .508, .965);
          navigation(side > 0 ? left : right);
          if (side > 0) systemsStatus(right);
          else engine(left);
          screen.rect(.497, .116, .501, .897, 0x223447);
        }
      }, .004);
      display.userData.cockpitDisplay = index === 0
        ? (side > 0 ? "captain-primary" : "first-officer-primary")
        : (side > 0 ? "captain-inboard" : "first-officer-inboard");
      parts.push(display);
    }

    // Deep side cheeks and a narrow row of controls below the screens.
    const outer = side * .925, inner = side * .733;
    const [left, right] = [Math.max(outer, inner), Math.min(outer, inner)];
    parts.push(deckSurface([
      face(main, -.059, left), face(main, -.059, right),
      face(main, side > 0 ? .222 : .203, right), face(main, side > 0 ? .203 : .222, left),
    ], "cockpitGreyDark"));
    tile(main, "cockpitGrey", -.055, side * .397, .041, .721, .006);
    tile(main, "cockpitGreyDark", -.085, side * .491, .023, .528, .009);
    for (const z of [.317, .365, .552, .605, .700]) knob(main, -.054, side * z, .0076);
    for (const z of [.276, .397, .642, .666]) tile(main, "cockpitFace", -.047, side * z, .010, .015, .011);
    for (const [z, tone] of [[.102, "cockpitGreen"], [.134, "cockpitAmber"], [.292, "cockpitRed"], [.317, "cockpitAmber"]] as const) {
      tile(main, "cockpitFace", .222, side * z, .010, .020, .008);
      if (tone === "cockpitGreen") {
        parts.push(flightDisplayGeometry(main, .222, side * z, .005, .012,
          ({ rect }) => rect(0, 0, 1, 1, green), .003));
      } else {
        tile(main, tone, .222, side * z, .005, .012, .012);
      }
    }
    tile(main, "cockpitFace", .114, side * .836, .085, .087, .007);
    for (const row of [.085, .108, .131]) {
      tile(main, "cockpitGrey", row, side * .836, .012, .050, .010);
    }

    tile(brow, "cockpitGrey", .301, side * .610, .066, .169, .005);
    for (const z of [.553, .593, .645, .667]) knob(brow, .291, side * z, .010, .013);
    for (const z of [.547, .574, .602, .626, .65, .674]) {
      tile(brow, "cockpitFace", .320, side * z, .011, .013, .008);
      tile(brow, "cockpitMark", .320, side * z, .0018, .006, .009);
    }
    for (const [z, tone] of [[.782, "cockpitAmber"], [.815, "cockpitRed"]] as const) {
      tile(brow, "cockpitFace", .285, side * z, .024, .031, .005);
      tile(brow, tone, .285, side * z, .016, .022, .008);
    }
  }

  // The centre divider houses the standby display, gear annunciators and gear lever.
  const centre: Panel = (v) => main(v, 0) + .002;
  tile(centre, "cockpitGrey", .078, 0, .320, .120, .006);
  tile(centre, "cockpitFace", .157, 0, .077, .078, .009);
  parts.push(flightDisplayGeometry(centre, .157, 0, .058, .063, ({ rect, line, arc }) => {
    rect(0, 0, 1, 1, ink);
    rect(.12, .17, .88, .86, 0x3689bd);
    rect(.12, .17, .88, .48, 0x90703d);
    arc(.50, .484, .32, 54, 126, .018, white);
    line([.12, .49], [.88, .49], .018, white);
    line([.35, .59], [.65, .59], .013, white);
    line([.32, .445], [.68, .445], .018, amber);
  }, .005));
  tile(centre, "cockpitGreyDark", .007, 0, .170, .085, .008);
  for (const [v, z] of [[.087, 0], [.066, -.017], [.066, .017]]) {
    tile(centre, "cockpitFace", v, z, .016, .014, .011);
    parts.push(flightDisplayGeometry(centre, v, z, .008, .008, ({ rect }) => rect(0, 0, 1, 1, green), .004));
  }
  tile(centre, "cockpitFace", .008, 0, .058, .015, .013);
  knob(centre, -.008, 0, .011, .034, "cockpitMetal");
  const grip = new THREE.CylinderGeometry(.014, .014, .012, 12)
    .rotateZ(-Math.PI / 2).translate(centre(-.008, 0) + .048, -.008, 0);
  grip.userData.tone = "cockpitGreyLight";
  parts.push(grip);
  for (const v of [-.041, -.054, -.067]) tile(centre, "cockpitMark", v, 0, .0021, .044, .014);

  // The narrow lower support ends at the forward edge of the CDU shelf.
  const support: Panel = (v) => 2.080 - .32 * v;
  tile(support, "cockpitGreyDark", -.155, 0, .166, .377);
  tile(support, "cockpitGrey", -.116, 0, .071, .361, .005);
  tile(support, "cockpitTrim", -.232, 0, .012, .343, .008);
  for (const z of [-.134, -.038, .038, .134]) knob(support, -.116, z, .008);

  tile(brow, "cockpitGrey", .304, 0, .081, 1.026, .004);
  for (const [z, value] of [[.439, "246"], [.265, "236"], [.109, "246"], [-.077, "12000"], [-.274, "800"], [-.448, "246"]] as const) {
    const width = value.length === 5 ? .080 : .060;
    tile(brow, "cockpitFace", .326, z, .023, width + .006, .007);
    parts.push(flightDisplayGeometry(brow, .326, z, .019, width, (screen) => {
      const digitWidth = value.length === 5 ? .144 : .191;
      const start = (1 - (value.length * 1.28 - .28) * digitWidth) / 2;
      screen.rect(0, 0, 1, 1, ink);
      numbers(screen, value, start, .248, .53, digitWidth, white);
    }, .003));
    tile(brow, "cockpitMark", .342, z, .0022, width * .66, .009);
    knob(brow, .292, z, value.length === 5 ? .013 : .010);
  }
  for (const z of [.373, .345, .201, .168, .040, .008, -.149, -.179, -.336, -.368, -.400]) {
    tile(brow, "cockpitFace", .286, z, .014, .021, .009);
    tile(brow, "cockpitMark", .286, z, .0018, .010, .010);
  }
  return parts;
}
