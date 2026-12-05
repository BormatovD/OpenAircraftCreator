import * as THREE from "three";
import { classicGauge, type ClassicGaugeKind } from "./b737ClassicGauge.ts";
import { flightDisplayGeometry, type DisplayDrawing } from "./flightDeckDisplay.ts";
import { deckSurface } from "./flightDeckMesh.ts";

type Surface = (y: number, z: number) => number;
type Point = [number, number];
type StandbyDial = Extract<ClassicGaugeKind, "airspeed" | "vsi" | "rmi" | "altimeter">;

const panel = "cockpitTuPanel";
const trim = "cockpitTuTrim";
const liner = "cockpitTuLiner";
const grip = "cockpitTuGrip";
const cream = "cockpitTuCream";
const black = "cockpitFace";
const mark = "cockpitMark";
const metal = "cockpitMetal";

const glass = 0x141820;
const white = 0xe7e6cd;
const amber = 0xf2bc5d;
const green = 0x9adb7d;
const blue = 0x66c2f1;
const red = 0xe16e53;

const main: Surface = (y, z) => 2.43 - .13 * y
  + .18 * Math.max(0, Math.abs(z) - .69) + .21 * Math.max(0, Math.abs(z) - 1.01);
const brow: Surface = (y, z) => main(y, z) + .037;
const at = (surface: Surface, y: number, z: number, depth = 0) => new THREE.Vector3(surface(y, z) + depth, y, z);

function octagon(inset: number, corner: number): Point[] {
  const max = 1 - inset;
  return [[inset + corner, inset], [max - corner, inset], [max, inset + corner],
    [max, max - corner], [max - corner, max], [inset + corner, max], [inset, max - corner], [inset, inset + corner]];
}

// Small single-stroke legends in the Cyrillic style of the original flight displays.
const glyphs: Record<string, string[]> = {
  "0": ["0020220200"], "1": ["011012", "0222"], "2": ["002021010222"],
  "3": ["00202202", "0121"], "4": ["000121", "2022"], "5": ["200001212202"],
  "6": ["200002222101"], "7": ["002012"], "8": ["0020220200", "0121"], "9": ["210100202202"],
  "-": ["0121"], "А": ["02002022", "0121"], "Б": ["200002222101"], "В": ["02002021012202"],
  "Г": ["020020"], "Д": ["0201112122", "0121"], "Е": ["20000222", "0121"],
  "И": ["00022022"], "К": ["0002", "200122"], "Л": ["02012022"], "М": ["0200112022"],
  "Н": ["0002", "2022", "0121"], "О": ["0020220200"], "П": ["02002022"], "Р": ["0200202101"],
  "С": ["20000222"], "Т": ["0020", "1012"], "У": ["001120", "1102"],
  "Ч": ["000121", "2022"], "Ы": ["0002121101", "2022"], "Ь": ["0002222101"],
};

function legend(screen: DisplayDrawing, value: string, u: number, v: number, size: number, color: number) {
  const spacing = size * .72;
  for (const [index, letter] of Array.from(value).entries()) {
    for (const stroke of glyphs[letter] ?? []) {
      const point = (indexInStroke: number): Point => [
        u + (index - (value.length - 1) / 2) * spacing + (Number(stroke[indexInStroke]) - 1) * size * .26,
        v + (1 - Number(stroke[indexInStroke + 1])) * size * .5,
      ];
      for (let i = 2; i < stroke.length; i += 2) screen.line(point(i - 2), point(i), size * .077, color);
    }
  }
}

function headingArc(screen: DisplayDrawing, u: number, v: number, radius: number, start: number, end: number) {
  screen.arc(u, v, radius, start, end, .009, white);
  for (let angle = start + 3; angle <= end - 3; angle += 6) {
    const theta = angle * Math.PI / 180;
    const length = angle % 18 === 0 ? .032 : .018;
    screen.line([u + radius * Math.cos(theta), v + radius * Math.sin(theta)],
      [u + (radius - length) * Math.cos(theta), v + (radius - length) * Math.sin(theta)], .006, white);
  }
}

function primaryFlight(screen: DisplayDrawing) {
  const { polygon, rect, line } = screen;
  rect(.12, .852, .84, .923, 0xaaa99a);
  for (const u of [.355, .595]) line([u, .852], [u, .923], .004, white);
  polygon([[.31, .534], [.697, .534], [.697, .793], [.674, .816], [.336, .816], [.31, .792]], 0x4ea2df);
  polygon([[.31, .534], [.697, .534], [.697, .314], [.672, .291], [.336, .291], [.31, .316]], 0xb96b37);
  line([.31, .534], [.697, .534], .005, white);
  polygon([[.481, .799], [.519, .799], [.500, .768]], white);
  for (const [v, w] of [[.375, .058], [.435, .083], [.486, .039], [.585, .039], [.636, .083], [.696, .058]]) {
    line([.50 - w, v], [.50 + w, v], .004, white);
  }
  for (const u of [.324, .61]) {
    line([u, .518], [u + .065, .518], .008, white);
  }
  rect(.489, .515, .511, .537, white);
  for (const u of [.192, .722]) {
    rect(u, .309, u + .090, .785, 0x7d8170);
    for (let v = .325; v < .79; v += .029) line([u, v], [u + .017, v], .004, white);
    rect(u - .011, .507, u + .102, .549, 0x333829);
  }
  headingArc(screen, .5, -.11, .33, 54, 126);
  legend(screen, "0240", .765, .529, .025, green);
  legend(screen, "000", .5, .253, .028, blue);
}

function navigation(screen: DisplayDrawing) {
  const { polygon, rect } = screen;
  headingArc(screen, .5, .067, .706, 52, 128);
  polygon([[.481, .784], [.519, .784], [.5, .757]], white);
  rect(.436, .797, .564, .84, 0x536649);
  legend(screen, "000", .503, .819, .024, white);
  legend(screen, "33", .224, .682, .022, white);
  legend(screen, "03", .778, .682, .022, white);
  legend(screen, "БИНС", .32, .452, .026, green);
  legend(screen, "СНС", .32, .295, .026, green);
  for (const v of [.410, .374, .253, .217]) {
    polygon([[.318, v + .011], [.307, v], [.318, v - .011], [.329, v]], green);
  }
  legend(screen, "20", .163, .111, .024, green);
  legend(screen, "КАРТА НЕ ГОТОВА", .5, .575, .027, amber);
}

const upperMessages = [
  ["СИСТ", red], ["ДВИГ", red], ["ТОПЛ", amber], ["ДАВЛЕНИЕ", amber],
  ["НАСОС", amber], ["РЕЗЕРВ", amber], ["ОБОР", amber], ["ЗАПУСК", amber],
] as const;
const lowerMessages = [
  ["СИСТ", blue], ["ТОПЛИВО", white], ["ГИДРО", green], ["ДАВЛЕНИЕ", amber],
  ["НАСОС", amber], ["ТОРМОЗ", amber], ["ПИТАНИЕ", amber],
] as const;

function systemMessages(screen: DisplayDrawing, items: ReadonlyArray<readonly [string, number]>) {
  for (const [index, [content, color]] of items.entries()) {
    const v = .851 - index * .091;
    screen.rect(.098, v - .013, .116, v + .013, color);
    legend(screen, content, .143 + content.length * .009, v, .025, color);
    screen.line([.098, v - .019], [.414, v - .019], .003, 0x795933);
  }
  screen.line([.435, .114], [.435, .896], .005, 0x3c535e);
}

function upperSystem(screen: DisplayDrawing) {
  for (const [row, v] of [.737, .534, .33].entries()) {
    for (const [col, u] of [.574, .817].entries()) {
      screen.arc(u, v, .082, 155, 378, .011, white);
      screen.line([u, v], [u - .034 + col * .04, v + .055], .006, white);
      screen.rect(u - .041, v - .045, u + .043, v - .017, 0x30414d);
      legend(screen, ["290", "048", "021"][row], u, v - .031, .019, white);
    }
  }
  for (const u of [.31, .574, .817]) screen.rect(u - .057, .104, u + .057, .128, u < .4 ? blue : white);
  systemMessages(screen, upperMessages);
}

function lowerSystem(screen: DisplayDrawing) {
  const { rect, line } = screen;
  for (const [index, v] of [.771, .637, .39, .255].entries()) {
    for (const u of [.558, .743]) {
      rect(u - .027, v - .022, u + .027, v + .022, index === 2 ? amber : green);
      line([u + .027, v], [u + .107, v], .005, blue);
    }
    const label = ["ТОПЛ", "НАСОС", "ГИДРО", "ДАВЛ"][index];
    legend(screen, label, .686, v + .043, .024, blue);
  }
  line([.524, .486], [.881, .486], .006, blue);
  systemMessages(screen, lowerMessages);
}

function clockFace(screen: DisplayDrawing) {
  screen.polygon(octagon(.008, .126), 0x283941);
  screen.polygon(octagon(.064, .114), 0x12181a);
  screen.polygon(octagon(.104, .122), 0x08261e);
  screen.arc(.5, .497, .336, 6, 365, .011, green);
  for (let a = 0; a < 360; a += 15) {
    const angle = a * Math.PI / 180;
    const inside = a % 90 === 0 ? .268 : .305;
    screen.line([.5 + Math.cos(angle) * inside, .497 + Math.sin(angle) * inside],
      [.5 + Math.cos(angle) * .331, .497 + Math.sin(angle) * .331], .008, green);
  }
  legend(screen, "1417", .5, .495, .064, green);
}

const standbyScales = {
  airspeed: { labels: ["1", "2", "3", "4", "5", "6", "7", "8"], start: 62, sweep: 252, divisions: 5 },
  vsi: { labels: ["15", "45", "75", "45", "15", "0"], start: 330, sweep: 360, divisions: 4 },
  rmi: { labels: ["0", "3", "6", "9", "12", "15", "18", "21", "24", "27", "30", "33"], start: 0, sweep: 360, divisions: 3 },
  altimeter: { labels: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], start: 0, sweep: 360, divisions: 5 },
};

function standbyMarks(screen: DisplayDrawing, kind: StandbyDial) {
  const { labels, start, sweep, divisions } = standbyScales[kind];
  const closed = sweep === 360;
  const graduationCount = (labels.length - Number(!closed)) * divisions;
  const point = (angle: number, radius: number): Point => {
    const theta = angle * Math.PI / 180;
    return [.5 + radius * Math.sin(theta), .5 + radius * Math.cos(theta)];
  };
  for (let i = 0; i < graduationCount + Number(!closed); i++) {
    const angle = start + i * sweep / graduationCount;
    const major = i % divisions === 0;
    screen.line(point(angle, major ? .355 : .385), point(angle, .418), major ? .010 : .005, white);
    if (major) legend(screen, labels[i / divisions], ...point(angle, .306), kind === "rmi" ? .056 : .081, white);
  }
  const pointer = (angle: number, length: number, color: number) => {
    screen.polygon([point(angle + 143, .075), point(angle - 7, length * .53),
      point(angle, length), point(angle + 7, length * .53), point(angle - 143, .075)], color);
  };
  if (kind === "airspeed") {
    legend(screen, "СКОРОСТЬ", .5, .370, .053, white);
    legend(screen, "КМ-Ч", .5, .281, .045, white);
    pointer(5, .370, white);
  } else if (kind === "vsi") {
    legend(screen, "ПОДЪЕМ", .52, .608, .042, white);
    legend(screen, "СПУСК", .52, .373, .047, white);
    pointer(269, .367, white);
  } else if (kind === "rmi") {
    legend(screen, "АРК", .686, .269, .058, amber);
    pointer(7, .376, green);
    pointer(207, .35, amber);
  } else {
    legend(screen, "ВЫСОТА", .5, .646, .049, white);
    legend(screen, "М", .326, .42, .057, white);
    screen.rect(.359, .268, .638, .353, 0x303028);
    legend(screen, "1026", .5, .307, .06, white);
    pointer(124, .37, white);
    pointer(16, .263, white);
  }
  screen.rect(.472, .473, .528, .527, 0x695a48);
  screen.rect(.485, .485, .515, .515, 0x292321);
}

/** Fixed indication artwork and instrument furniture for a Tu-214 flight deck. */
export function tu214FlightInstruments(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];

  function add(geometry: THREE.BufferGeometry, tone: string) {
    geometry.userData.tone = tone;
    parts.push(geometry);
  }

  function tile(surface: Surface, y: number, z: number, height: number, width: number, tone: string, offset = 0) {
    const lo = y - height / 2, hi = y + height / 2, left = z + width / 2, right = z - width / 2;
    parts.push(deckSurface([at(surface, lo, left, offset), at(surface, lo, right, offset),
      at(surface, hi, right, offset), at(surface, hi, left, offset)], tone));
  }

  function cylinder(surface: Surface, y: number, z: number, r: number, depth: number, tone: string, offset = 0) {
    add(new THREE.CylinderGeometry(r * .83, r, depth, 16)
      .rotateZ(-Math.PI / 2).translate(surface(y, z) + offset + depth / 2, y, z), tone);
  }

  function screw(surface: Surface, y: number, z: number, depth = .007) {
    cylinder(surface, y, z, .0045, .002, metal, depth);
    tile(surface, y, z, .0011, .0048, grip, depth + .0023);
  }

  function push(surface: Surface, y: number, z: number, w: number, h: number, tone: string, depth = .012) {
    tile(surface, y, z, h + .006, w + .006, black, depth);
    tile(surface, y, z, h, w, tone, depth + .0025);
    tile(surface, y + h * .19, z, h * .095, w * .62, mark, depth + .0045);
  }

  function knob(surface: Surface, y: number, z: number, r: number) {
    cylinder(surface, y, z, r * 1.13, .005, metal, .011);
    cylinder(surface, y, z, r, .014, grip, .016);
    tile(surface, y + r * .42, z, r * .50, .0017, mark, .031);
  }

  function dial(y: number, z: number, r: number, kind: StandbyDial | "attitude") {
    const base: Surface = (py, pz) => main(py, pz) + .006;
    for (const piece of classicGauge(base, y, z, r, kind)) {
      if (piece.userData.tone === "cockpitTrim") piece.userData.tone = trim;
      if (piece.userData.tone === "cockpitDisplay" && kind !== "attitude") continue;
      parts.push(piece);
    }
    if (kind === "attitude") return;
    const overlay = flightDisplayGeometry(base, y, z, r * 2, r * 2, (screen) => standbyMarks(screen, kind));
    const positions = overlay.getAttribute("position");
    // Keep the markings on the dial face and inside the protective bezel.
    for (let i = 0; i < positions.count; i++) {
      const plane = base(positions.getY(i), positions.getZ(i));
      positions.setX(i, plane + r * .143 + (positions.getX(i) - plane - .009) * .14);
    }
    overlay.computeVertexNormals();
    parts.push(overlay);
  }

  function label(surface: Surface, y: number, z: number, text: string, color = white, width = .08) {
    const drawing = flightDisplayGeometry(surface, y, z, .023, width, (screen) => {
      legend(screen, text, .5, .5, .19, color);
    }, .005);
    parts.push(drawing);
  }

  function crt(y: number, z: number, h: number, w: number, id: string, art: (screen: DisplayDrawing) => void) {
    const screen = flightDisplayGeometry(main, y, z, h, w, (drawing) => {
      drawing.polygon(octagon(0, .05), 0x779298);
      drawing.polygon(octagon(.020, .057), 0x566e77);
      drawing.polygon(octagon(.041, .063), 0x314149);
      drawing.polygon(octagon(.066, .068), 0x182529);
      drawing.polygon(octagon(.079, .062), glass);
      drawing.line([.121, .904], [.883, .904], .004, 0x24333d);
      art(drawing);
    }, .007);
    screen.userData.cockpitDisplay = id;
    parts.push(screen);
    for (const dz of [-w * .42, w * .42]) screw(main, y - h / 2 - .011, z + dz);
  }

  function block(left: number, right: number, lo: number, hiLeft: number, hiRight = hiLeft) {
    const near = [at(main, lo, left), at(main, lo, right), at(main, hiRight, right), at(main, hiLeft, left)] as const;
    parts.push(deckSurface(near, trim));
    const inset = .002;
    parts.push(deckSurface([
      at(main, lo + inset, left - inset, .002), at(main, lo + inset, right + inset, .002),
      at(main, hiRight - inset, right + inset, .002), at(main, hiLeft - inset, left - inset, .002),
    ], panel));
    parts.push(deckSurface([at(main, lo, right), at(main, lo, left),
      at(main, lo - .032, left, -.084), at(main, lo - .032, right, -.084)], trim));
  }

  // Three equipment trays break at the centre stack. The outer trays follow the swept visor.
  block(.358, .153, -.158, .354);
  block(.153, -.155, -.296, .354);
  block(-.155, -.354, -.158, .354);
  for (const side of [-1, 1]) {
    const edges = [[.355, .355], [.69, .355], [.93, .342], [1.01, .298], [1.17, .172]];
    for (let i = 1; i < edges.length; i++) {
      const [inboardZ, inboardY] = edges[i - 1], [outboardZ, outboardY] = edges[i];
      if (side > 0) block(outboardZ, inboardZ, -.153, outboardY, inboardY);
      else block(-inboardZ, -outboardZ, -.153, inboardY, outboardY);
    }
    crt(.125, side * .864, .255, .305, side > 0 ? "captain-pfd" : "first-officer-pfd", primaryFlight);
    crt(.125, side * .517, .255, .305, side > 0 ? "captain-nd" : "first-officer-nd", navigation);
    for (const z of [.363, .677, .695, 1.024, 1.148]) screw(main, -.126, side * z);
    for (const i of [0, 1, 2]) push(main, .123 + i * .027, side * 1.04, .027, .018, i === 1 ? "cockpitAmber" : trim);
  }

  crt(.185, 0, .255, .258, "engine-upper", upperSystem);
  crt(-.141, 0, .266, .258, "systems-lower", lowerSystem);
  dial(.299, .570, .049, "airspeed");
  dial(.299, .451, .049, "vsi");
  dial(.244, .255, .062, "attitude");
  dial(.084, .255, .060, "rmi");
  dial(-.061, .255, .049, "altimeter");
  parts.push(flightDisplayGeometry(main, .027, 1.073, .108, .107, clockFace));
  for (const offset of [-.035, .035]) {
    push(main, .153, .255 + offset, .035, .016, black);
    screw(main, .318, .255 + offset);
  }

  for (const [y, z, tone] of [[.315, .76, "cockpitAmber"], [.274, .740, "cockpitRed"],
    [.274, .705, "cockpitAmber"], [.274, .67, trim], [.293, -.701, "cockpitRed"],
    [.293, -.736, "cockpitAmber"], [.293, -.771, trim]] as const) {
    push(main, y, z, .027, .018, tone);
  }
  tile(main, .272, .907, .029, .171, trim, .008);
  for (const offset of [-.070, -.042, -.014, .014, .042, .070]) {
    tile(main, .272, .907 + offset, .024, .001, mark, .010);
    tile(main, .270, .907 + offset + .009, .0026, .011, mark, .010);
  }

  for (const y of [.266, .204]) {
    for (const z of [-.205, -.285]) {
      tile(main, y, z, .031, .060, trim, .009);
      tile(main, y, z, .020, .046, black, .0115);
      tile(main, y, z, .003, .024, y > .25 ? "cockpitGreen" : grip, .013);
      label(main, y + .026, z, z < -.24 ? "2" : "1", white, .035);
    }
  }
  for (const y of [.128, .099, .070, .041]) {
    for (const z of [-.181, -.222, -.263, -.304]) {
      push(main, y, z, .030, .018, y < .09 && z < -.21 ? "cockpitAmber" : liner);
    }
  }
  for (const y of [-.021, -.049, -.077, -.105]) {
    for (const z of [-.181, -.220]) push(main, y, z, .028, .017, liner);
  }
  tile(main, -.064, -.292, .126, .065, trim, .008);
  tile(main, -.063, -.292, .101, .042, black, .012);
  const pivot = at(main, -.072, -.292, .016);
  const handle = at(main, -.112, -.292, .065);
  const axis = handle.clone().sub(pivot);
  const stem = new THREE.CylinderGeometry(.0048, .0048, axis.length(), 12);
  stem.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
  stem.translate(...pivot.clone().lerp(handle, .50).toArray());
  add(stem, metal);
  add(new THREE.CylinderGeometry(.012, .012, .031, 14)
    .translate(handle.x, handle.y - .008, handle.z), cream);

  for (const z of [-.432, -.557]) {
    tile(main, .306, z, .082, .098, grip, .008);
    label(main, .331, z, z < -.50 ? "КОНТ" : "КУРС");
    for (const [i, y] of [.28, .294, .308, .321].entries()) {
      tile(main, y, z - .023, .0017, .021 + i * .001, mark, .010);
      tile(main, y, z + .021, .002, .013, mark, .010);
    }
    screw(main, .279, z + .037);
  }

  // A central raised brow houses the autopilot panel. The dark wing sections step down to the lining.
  const visor = [
    { z: 0, sill: .360, top: .452, depth: .076 },
    { z: .445, sill: .360, top: .452, depth: .076 },
    { z: .505, sill: .357, top: .430, depth: .072 },
    { z: .690, sill: .355, top: .421, depth: .061 },
    { z: .930, sill: .341, top: .393, depth: .057 },
    { z: 1.010, sill: .295, top: .372, depth: .072 },
    { z: 1.170, sill: .159, top: .319, depth: .096 },
  ];
  for (const side of [-1, 1]) {
    for (let i = 1; i < visor.length; i++) {
      const inner = visor[i - 1], outer = visor[i];
      const lip = (band: typeof inner, y: number) => at(main, y, side * band.z, band.depth);
      const cap = (band: typeof inner) => at(main, band.top + .012, side * band.z, -.145);
      const fa = lip(inner, inner.sill), fb = lip(outer, outer.sill);
      const ta = lip(inner, inner.top), tb = lip(outer, outer.top);
      const backA = cap(inner), backB = cap(outer);
      parts.push(
        deckSurface(side > 0 ? [fb, fa, ta, tb] : [fa, fb, tb, ta], grip),
        deckSurface(side > 0 ? [tb, ta, backA, backB] : [ta, tb, backB, backA], black),
        deckSurface(side > 0 ? [fa, fb, at(main, outer.sill - .004, side * outer.z), at(main, inner.sill - .004, side * inner.z)]
          : [fb, fa, at(main, inner.sill - .004, side * inner.z), at(main, outer.sill - .004, side * outer.z)], grip),
      );
    }
    const sideBrow: Surface = (y, z) => main(y, z) + (.69 < Math.abs(z) ? .061 - (Math.abs(z) - .69) / .24 * .004 : .061);
    for (const [i, tone] of [liner, liner, "cockpitRed", liner].entries()) {
      push(sideBrow, .383, side * (.704 + i * .039), .029, .017, tone, .002);
    }
  }

  // Mounted on the aft face of the straight centre brow, under the raised protective lip.
  const autopilot: Surface = (y, z) => brow(y, z) + .043;
  tile(autopilot, .402, 0, .079, .828, black);
  tile(autopilot, .402, 0, .070, .787, trim, .003);
  for (const z of [-.345, -.235, -.116, .072, .186, .306]) {
    tile(autopilot, .416, z, .019, .070, black, .008);
    if (z > .01) label(autopilot, .417, z, z > .26 ? "300" : "000", green, .087);
    knob(autopilot, .388, z, .012);
  }
  for (const z of [-.386, -.291, -.176, -.055, -.021, .020, .113, .242, .353, .386]) {
    push(autopilot, .389, z, .017, .011, z > .37 ? "cockpitGreen" : grip, .009);
  }
  for (const z of [-.381, .381]) screw(autopilot, .429, z);
  return parts;
}
