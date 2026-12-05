import * as THREE from "three";
import { classicGauge, type ClassicGaugeKind } from "./b737ClassicGauge.ts";
import { flightDisplayGeometry, type DisplayDrawing } from "./flightDeckDisplay.ts";
import { deckSurface } from "./flightDeckMesh.ts";

type Surface = (y: number, z: number) => number;
type Point = [number, number];

const main: Surface = (y, z) => 2.21 - .095 * y + .212 * Math.max(0, Math.abs(z) - .42);
const brow: Surface = (y, z) => 2.255 - .14 * y + .285 * Math.max(0, Math.abs(z) - .59);
const topOfBrow = (z: number) => .098 - .148 * Math.max(0, Math.abs(z) - .585);
const bottomOfBrow = (z: number) => -.041 - .105 * Math.max(0, Math.abs(z) - .57);

const tan = "cockpit757Panel";
const trim = "cockpit757Trim";
const beige = "cockpit757Beige";
const grip = "cockpit757Grip";
const black = "cockpitFace";
const mark = "cockpitMark";

const ink = 0xc3c7b5;
const green = 0x80b879;
const magenta = 0x996297;
const amber = 0xc58a4a;
const blue = 0x4593a8;
const screenGlass = 0x101419;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const at = (surface: Surface, y: number, z: number, offset = 0) => v(surface(y, z) + offset, y, z);

function octagon(left: number, bottom: number, right: number, top: number, radius: number): Point[] {
  return [
    [left + radius, bottom], [right - radius, bottom], [right, bottom + radius],
    [right, top - radius], [right - radius, top], [left + radius, top],
    [left, top - radius], [left, bottom + radius],
  ];
}

function drawEadi({ polygon, rect, line, arc }: DisplayDrawing) {
  rect(.22, .45, .78, .78, 0x21486a);
  rect(.22, .25, .78, .45, 0x674139);
  line([.22, .45], [.78, .45], .009, ink);
  arc(.5, .47, .328, 39, 141, .010, ink);
  for (const degrees of [48, 62, 76, 90, 104, 118, 132]) {
    const angle = degrees * Math.PI / 180;
    line([.5 + .31 * Math.cos(angle), .47 + .31 * Math.sin(angle)],
      [.5 + .345 * Math.cos(angle), .47 + .345 * Math.sin(angle)], .008, ink);
  }
  polygon([[.477, .766], [.523, .766], [.5, .794]], ink);
  for (const [y, width] of [[.33, .072], [.389, .128], [.508, .072], [.567, .128], [.626, .072]] as const) {
    line([.5 - width, y], [.5 + width, y], .009, ink);
  }
  line([.288, .434], [.4, .434], .019, amber);
  line([.6, .434], [.712, .434], .019, amber);
  rect(.48, .423, .52, .445, amber);
  line([.382, .485], [.618, .485], .011, magenta);
  line([.552, .341], [.552, .575], .010, magenta);
  for (const y of [.35, .43, .51, .59, .67]) {
    line([.128, y], [.16, y], .008, magenta);
    line([.84, y], [.872, y], .008, magenta);
  }
  line([.108, .46], [.168, .46], .013, ink);
  line([.832, .481], [.898, .481], .013, ink);
  for (const [u, color] of [[.25, green], [.45, green], [.65, magenta]] as const) {
    for (const dx of [0, .026, .052, .078]) rect(u + dx, .842, u + dx + .016, .855, color);
  }
}

function drawEhsi({ polygon, line, arc }: DisplayDrawing) {
  arc(.5, .235, .62, 54, 126, .010, 0x9ca49a);
  arc(.5, .235, .49, 42, 138, .008, 0x507360);
  arc(.5, .235, .31, 31, 149, .006, 0x314d43);
  for (const degrees of [53, 62, 71, 80, 90, 100, 109, 118, 127]) {
    const angle = degrees * Math.PI / 180;
    line([.5 + .60 * Math.cos(angle), .235 + .60 * Math.sin(angle)],
      [.5 + .635 * Math.cos(angle), .235 + .635 * Math.sin(angle)], .007, ink);
  }
  line([.51, .25], [.527, .47], .010, magenta);
  line([.527, .47], [.421, .61], .010, magenta);
  line([.421, .61], [.439, .792], .010, magenta);
  for (const [u, y] of [[.527, .47], [.421, .61], [.439, .768]]) {
    polygon([[u, y + .021], [u - .017, y], [u, y - .021], [u + .017, y]], green);
  }
  polygon([[.5, .29], [.469, .226], [.5, .237], [.531, .226]], ink);
  for (const [left, y] of [[.16, .64], [.76, .68], [.72, .14], [.16, .17]]) {
    line([left, y], [left + .043, y], .009, blue);
    line([left + .05, y], [left + .074, y], .007, green);
  }
}

function drawEicas({ rect, line, arc }: DisplayDrawing, lower: boolean) {
  if (lower) {
    for (const y of [.29, .45, .61, .77]) {
      line([.29, y], [.74, y], .005, 0x384c49);
      for (const u of [.38, .52, .66]) {
        rect(u - .025, y - .014, u + .025, y + .014, green);
        rect(u - .020, y + .028, u + .020, y + .033, ink);
      }
    }
    line([.18, .24], [.18, .8], .011, blue);
    arc(.18, .24, .064, 180, 360, .008, blue);
    line([.29, .18], [.72, .18], .009, 0x384c49);
    return;
  }
  for (const y of [.77, .70, .63, .56, .49, .42]) {
    for (const u of [.12, .148, .183, .210]) {
      rect(u, y, u + .018, y + .012, amber);
    }
  }
  for (const y of [.31, .56, .79]) {
    for (const u of [.50, .76]) {
      arc(u, y, .099, 137, 423, .008, 0x625167);
      arc(u, y, .097, 37, 83, .009, green);
      line([u, y], [u - .042, y + .060], .008, ink);
      rect(u + .007, y - .012, u + .061, y + .014, 0x392937);
      rect(u + .015, y - .003, u + .054, y + .005, ink);
    }
  }
}

const numeralSegments = ["abcfed", "bc", "abged", "abgcd", "fbgc", "afgcd", "afgecd", "abc", "abcdefg", "abfgcd"];
const strokes: Record<string, [number, number, number, number]> = {
  a: [.16, .86, .84, 1], b: [.84, .56, 1, .95], c: [.84, .05, 1, .44],
  d: [.16, 0, .84, .14], e: [0, .05, .16, .44], f: [0, .56, .16, .95],
  g: [.16, .43, .84, .57],
};

/** Static glareshield and instruments for the photographed 757-200 arrangement. */
export function b757FlightInstruments(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];

  function add(geometry: THREE.BufferGeometry, tone: string) {
    geometry.userData.tone = tone;
    parts.push(geometry);
  }

  function tile(surface: Surface, tone: string, y: number, z: number, h: number, w: number, offset = 0) {
    const lo = y - h / 2, hi = y + h / 2, left = z + w / 2, right = z - w / 2;
    parts.push(deckSurface([at(surface, lo, left, offset), at(surface, lo, right, offset),
      at(surface, hi, right, offset), at(surface, hi, left, offset)], tone));
  }

  function round(surface: Surface, tone: string, y: number, z: number, radius: number, depth: number, offset: number) {
    const body = new THREE.CylinderGeometry(radius * .84, radius, depth, 14);
    body.rotateZ(-Math.PI / 2).translate(surface(y, z) + offset + depth / 2, y, z);
    add(body, tone);
  }

  function fastener(surface: Surface, y: number, z: number, offset = .006) {
    round(surface, trim, y, z, .0032, .0014, offset);
    tile(surface, "cockpitMetal", y, z, .0007, .0034, offset + .0018);
  }

  function knob(surface: Surface, y: number, z: number, radius: number, offset: number) {
    round(surface, trim, y, z, radius * 1.15, .005, offset);
    round(surface, beige, y, z, radius, .013, offset + .004);
    tile(surface, mark, y + radius * .4, z, radius * .5, .0015, offset + .018);
  }

  function key(surface: Surface, y: number, z: number, width: number, height: number, tone = trim, offset = .009) {
    tile(surface, black, y, z, height + .003, width + .004, offset);
    tile(surface, tone, y, z, height, width, offset + .0021);
    tile(surface, mark, y, z, .0011, width * .51, offset + .0035);
  }

  function dial(kind: ClassicGaugeKind, y: number, z: number, radius: number) {
    parts.push(...classicGauge((py, pz) => main(py, pz) + .008, y, z, radius, kind));
  }

  function bank(hi: number, lo: number, left: number, right: number, tone: string, offset = 0, sweep = .102) {
    parts.push(deckSurface([at(main, lo, left, offset), at(main, lo, right, offset),
      at(main, hi - sweep * Math.max(0, Math.abs(right) - .57), right, offset),
      at(main, hi - sweep * Math.max(0, Math.abs(left) - .57), left, offset)], tone));
  }

  function crt(y: number, z: number, height: number, width: number, id: string, draw: (screen: DisplayDrawing) => void) {
    const instrument = flightDisplayGeometry(main, y, z, height, width, (screen) => {
      screen.polygon(octagon(0, 0, 1, 1, .066), 0x554237);
      screen.polygon(octagon(.020, .021, .980, .979, .077), 0x241c1a);
      screen.polygon(octagon(.055, .061, .945, .939, .104), 0x141418);
      screen.polygon(octagon(.092, .093, .908, .907, .117), screenGlass);
      screen.line([.24, .88], [.78, .88], .009, 0x2a2330);
      draw(screen);
    }, .003);
    instrument.userData.cockpitDisplay = id;
    parts.push(instrument);
    tile(main, trim, y - height / 2 - .007, z, .012, .064, .010);
    for (const dz of [-.016, .016]) round(main, beige, y - height / 2 - .006, z + dz, .004, .011, .012);
  }

  function numberWindow(y: number, z: number, width: number, value: string) {
    tile(brow, trim, y, z, .026, width + .007, .011);
    const digits = flightDisplayGeometry(brow, y, z, .019, width, ({ rect }) => {
      rect(0, 0, 1, 1, 0x161413);
      const step = .82 / value.length;
      for (const [i, digit] of Array.from(value).entries()) {
        for (const segment of numeralSegments[Number(digit)]) {
          const [left, bottom, right, top] = strokes[segment];
          rect(.10 + (i + left * .70) * step, .22 + bottom * .58,
            .10 + (i + right * .70) * step, .22 + top * .58, 0xd4bb89);
        }
      }
    }, .005);
    parts.push(digits);
  }

  // The main panel's joints separate the instrument trays. Break at the sweep to keep the trays planar.
  const stations = [-1.12, -1.08, -.86, -.595, -.42, -.162, .162, .42, .595, .86, 1.08, 1.12];
  for (let i = 1; i < stations.length; i++) {
    const left = stations[i], right = stations[i - 1];
    bank(-.030, -.546, left, right, trim);
    bank(-.040, -.539, left - .002, right + .002, tan, .004);
    bank(-.544, Math.max(Math.abs(left), Math.abs(right)) < .22 ? -.574 : -.589, left, right, trim, -.004, 0);
    for (const y of [-.066 - .102 * Math.max(0, Math.abs(left) - .57), -.521]) {
      fastener(main, y, left - .010);
    }
  }

  for (const side of [-1, 1]) {
    const station = side * .714;
    crt(-.164, station, .208, .202, side > 0 ? "captain-eadi" : "first-officer-eadi", drawEadi);
    crt(-.401, station, .223, .208, side > 0 ? "captain-ehsi" : "first-officer-ehsi", drawEhsi);

    // From both seats the airspeed indicator is left of the displays; altitude is to the right.
    const speed = station + .194, altitude = station - .194;
    dial("airspeed", -.208, speed, .066);
    dial("altimeter", -.204, altitude, .052);
    dial("vsi", -.336, altitude, .048);
    dial("rmi", -.467, altitude, .048);
    dial("rmi", -.359, speed, .048);
    key(main, -.117, altitude, .037, .019);
    key(main, -.188, altitude - .068, .025, .017);
    key(main, -.212, altitude - .068, .025, .017);
    for (const y of [-.279, -.419, -.497]) {
      fastener(main, y, speed + .069);
      fastener(main, y, speed - .069);
    }
    for (const y of [-.314, -.345, -.376, -.428, -.459, -.491]) key(main, y, side * 1.055, .028, .019);
    knob(main, -.485, speed, .012, .009);
  }

  crt(-.161, 0, .226, .254, "upper-eicas", (screen) => drawEicas(screen, false));
  crt(-.407, 0, .225, .254, "lower-eicas", (screen) => drawEicas(screen, true));
  dial("attitude", -.156, .350, .058);
  dial("altimeter", -.301, .350, .048);
  dial("airspeed", -.432, .350, .049);
  knob(main, -.205, .410, .009, .011);
  for (const y of [-.137, -.165, -.193, -.221, -.249, -.308, -.337, -.366, -.395]) {
    for (const z of [.206, .249]) key(main, y, z, .032, .018);
  }
  for (const z of [.205, .247]) key(main, -.439, z, .032, .015, "cockpitAmber");
  knob(main, -.489, .224, .018, .009);

  // The gear selector is on the first officer's side of the EICAS stack.
  tile(main, trim, -.278, -.291, .252, .063, .007);
  tile(main, black, -.272, -.291, .226, .033, .010);
  for (const [y, z] of [[-.102, -.291], [-.126, -.265], [-.126, -.317]]) {
    key(main, y, z, .026, .014, "cockpitGreen");
  }
  const leverBase = at(main, -.244, -.292, .022);
  const leverEnd = at(main, -.375, -.292, .066);
  const shaft = new THREE.CylinderGeometry(.010, .013, leverEnd.distanceTo(leverBase), 16);
  shaft.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), leverEnd.clone().sub(leverBase).normalize()));
  shaft.translate(...leverBase.clone().lerp(leverEnd, .5).toArray());
  add(shaft, "cockpitMetal");
  round(main, grip, -.375, -.292, .021, .023, .06);
  round(main, beige, -.375, -.292, .014, .009, .083);
  dial("flaps", -.282, -.198, .033);
  knob(main, -.384, -.190, .013, .010);
  for (const z of [-.337, -.270, -.204]) key(main, -.491, z, .046, .032);
  for (const z of [-.228, -.197, -.166]) key(main, -.191, z, .016, .012);

  // The padded glare shield turns down at the doorposts while its control bay stays straight.
  const shieldStations = [-1.224, -1.08, -.85, -.643, -.59, -.585, -.24, 0, .24, .585, .59, .643, .85, 1.08, 1.224];
  function shieldSection(z: number) {
    const y = topOfBrow(z);
    const bottom = bottomOfBrow(z);
    return [
      v(1.69 + .38 * Math.pow(Math.abs(z), 1.45), y - .045, z),
      at(brow, y, z, -.055),
      at(brow, y - .008, z, .011),
      at(brow, y - .022, z, .019),
      at(brow, bottom + .009, z, .014),
      at(brow, bottom, z, -.007),
      at(main, bottom, z, -.054),
    ];
  }
  const tones = [trim, trim, grip, trim, grip, black];
  for (let i = 1; i < shieldStations.length; i++) {
    const left = shieldSection(shieldStations[i]), right = shieldSection(shieldStations[i - 1]);
    for (const [j, tone] of tones.entries()) {
      parts.push(deckSurface([left[j + 1], right[j + 1], right[j], left[j]], tone));
    }
  }

  tile(brow, trim, .023, 0, .108, .749, .015);
  tile(brow, tan, .024, 0, .095, .736, .020);
  for (const [z, value] of [[.270, "145"], [.134, "120"], [.012, "307"], [-.129, "2400"]] as const) {
    numberWindow(.048, z, value.length === 4 ? .083 : .064, value);
    knob(brow, .005, z, .010, .021);
    tile(brow, mark, .069, z, .0019, .044, .022);
  }
  for (const z of [.341, .207, .063, -.065, -.212, -.271, -.322]) {
    key(brow, .006, z, .022, .017, grip, .022);
    key(brow, .046, z, .022, .017, grip, .022);
  }

  for (const side of [-1, 1]) {
    const z = side * .485;
    tile(brow, trim, .023, z, .108, .204, .015);
    tile(brow, tan, .024, z, .095, .196, .020);
    for (const [u, value] of [[z + .053, "10840"], [z - .054, side > 0 ? "291" : "340"]] as const) {
      numberWindow(.045, u, .073, value);
      knob(brow, .002, u, .011, .021);
    }
    key(brow, .009, z, .024, .023, grip, .022);
    key(brow, .030, side * .626, .039, .035, grip, .019);
    const end = side * 1.151;
    const endY = topOfBrow(end) - .065;
    tile(brow, grip, endY, end, .119, .108, .024);
    tile(brow, tan, endY, end, .107, .092, .027);
    for (const y of [endY + .028, endY - .025]) knob(brow, y, end, .011, .029);
    key(brow, endY + .006, end + side * .024, .014, .010, grip, .030);
  }

  return parts;
}
