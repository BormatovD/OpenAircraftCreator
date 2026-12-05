import * as THREE from "three";

export type ClassicGaugeKind = "airspeed" | "attitude" | "hsi" | "altimeter" | "vsi" | "rmi"
  | "clock" | "n1" | "egt" | "n2" | "fuelFlow" | "oil" | "fuel" | "flaps";

type Point = [u: number, v: number];
type ProfilePoint = [radius: number, depth: number];

const WHITE = 0xe9e5ce;
const GREY = 0xb2b4a9;
const GOLD = 0xe0b44e;
const RED = 0xc95649;
const GREEN = 0x7f9d65;
const FACE_DEPTH = .135;
const FACE_RADIUS = .866;
const SIDES = 48;
const polar = (a: number, r: number): Point => {
  const angle = a * Math.PI / 180;
  return [r * Math.sin(angle), r * Math.cos(angle)];
};

// Coordinates are fractions of the outside radius, with markings viewed from aft (+X).
// Use explicit depth layers so instrument art never rises beyond the protective bezel.
function drawing(point: (u: number, v: number, d: number) => [number, number, number]) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const polygon = (points: Point[], color: number, layer = 3) => {
    const first = positions.length / 3;
    const tint = new THREE.Color(color);
    for (const [u, v] of points) {
      positions.push(...point(u, v, FACE_DEPTH + layer * .007));
      uvs.push((u + 1) / 2, (v + 1) / 2);
      colors.push(tint.r, tint.g, tint.b);
    }
    const outline = points.map(([u, v]) => new THREE.Vector2(u, v));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, [])) {
      indices.push(first + a, first + b, first + c);
    }
  };
  const rect = (u: number, v: number, w: number, h: number, color: number, layer = 3) => polygon([
    [u - w / 2, v - h / 2], [u + w / 2, v - h / 2], [u + w / 2, v + h / 2], [u - w / 2, v + h / 2],
  ], color, layer);
  const line = (a: Point, b: Point, w: number, color: number, layer = 3) => {
    const du = b[0] - a[0], dv = b[1] - a[1];
    const half = w / (2 * Math.hypot(du, dv));
    const u = -dv * half, v = du * half;
    polygon([[a[0] + u, a[1] + v], [a[0] - u, a[1] - v], [b[0] - u, b[1] - v], [b[0] + u, b[1] + v]], color, layer);
  };
  const arc = (u: number, v: number, r: number, start: number, end: number, w: number, color: number, layer = 2) => {
    const segments = Math.ceil((end - start) / 7.5);
    const outer: Point[] = [], inner: Point[] = [];
    for (let i = 0; i <= segments; i++) {
      const a = start + i * (end - start) / segments;
      const [x0, y0] = polar(a, r + w / 2), [x1, y1] = polar(a, r - w / 2);
      outer.push([u + x0, v + y0]);
      inner.push([u + x1, v + y1]);
    }
    polygon([...outer, ...inner.reverse()], color, layer);
  };
  const disc = (u: number, v: number, r: number, color: number, layer = 3) => polygon(
    Array.from({length: 24}, (_, i): Point => {
      const [x, y] = polar(i * 15, r);
      return [u + x, v + y];
    }), color, layer,
  );
  const geometry = () => {
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    mesh.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    mesh.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    mesh.setIndex(indices);
    mesh.computeVertexNormals();
    mesh.userData.tone = "cockpitDisplay";
    return mesh;
  };
  return {polygon, rect, line, arc, disc, geometry};
}

type Drawing = ReturnType<typeof drawing>;

// Single-stroke legends remain visible on small dial faces at oblique viewing angles.
const glyphs: Record<string, string[]> = {
  "0": ["0020220200"], "1": ["011012", "0222"], "2": ["002021010222"],
  "3": ["00202202", "0121"], "4": ["000121", "2022"], "5": ["200001212202"],
  "6": ["200002222101"], "7": ["002012"], "8": ["0020220200", "0121"],
  "9": ["210100202202"], ".": ["1212"], ":": ["1111", "1212"],
  A: ["02002022", "0121"], D: ["020010211202"], E: ["20000222", "0121"],
  F: ["200002", "0111"], G: ["200002222111"], H: ["0002", "2022", "0121"],
  I: ["0020", "1012", "0222"], K: ["0002", "200122"], L: ["000222"],
  M: ["0200112022"], N: ["02002220"], O: ["0020220200"], P: ["0200202101"],
  R: ["020020210122"], S: ["200001212202"], T: ["0020", "1012"], U: ["00022220"],
  V: ["001220"], W: ["0002112220"], X: ["0022", "2002"],
};

function label(draw: Drawing, text: string, u: number, v: number, h: number, color = WHITE, layer = 4) {
  const w = h * .55;
  const step = w + h * .30;
  for (const [i, character] of Array.from(text).entries()) {
    const center = u + (i - (text.length - 1) / 2) * step;
    for (const stroke of glyphs[character] ?? []) {
      const path: Point[] = [];
      for (let j = 0; j < stroke.length; j += 2) {
        path.push([center + (+stroke[j] - 1) * w / 2, v + (1 - +stroke[j + 1]) * h / 2]);
      }
      for (let j = 1; j < path.length; j++) {
        if (stroke.length === 4 && stroke[0] === stroke[2] && stroke[1] === stroke[3]) {
          draw.rect(...path[0], h * .15, h * .15, color, layer);
        } else if (path[j][0] !== path[j - 1][0] || path[j][1] !== path[j - 1][1]) {
          draw.line(path[j - 1], path[j], h * .13, color, layer);
        }
      }
    }
  }
}

function scale(draw: Drawing, labels: string[], start: number, sweep: number, subdivisions = 4, numberRadius = .58, tickRadius = .80) {
  const intervals = labels.length - Number(sweep !== 360);
  const count = intervals * subdivisions;
  for (let i = 0; i < count + Number(sweep !== 360); i++) {
    const angle = start + i * sweep / count;
    const major = i % subdivisions === 0;
    draw.line(polar(angle, tickRadius - (major ? .13 : .062)), polar(angle, tickRadius), major ? .025 : .015, WHITE);
    if (major) label(draw, labels[i / subdivisions], ...polar(angle, numberRadius), .103);
  }
}

function pointer(draw: Drawing, angle: number, length: number, color = WHITE, width = .072, layer = 6) {
  const [u, v] = polar(angle, 1);
  const edge = (advance: number, side = 0): Point => [u * advance + v * side, v * advance - u * side];
  draw.polygon([edge(-.18, -.4 * width), edge(.44 * length, -.5 * width), edge(length),
    edge(.44 * length, .5 * width), edge(-.18, .4 * width)], color, layer);
}

function pivot(draw: Drawing) {
  draw.disc(0, 0, .076, 0x5c5b52, 8);
  draw.disc(0, 0, .042, 0x252928, 9);
}

function readout(draw: Drawing, contents: string, u: number, v: number, h: number) {
  const width = contents.length * h * .85;
  draw.rect(u, v, width + .084, h + .103, 0x545851, 2);
  draw.rect(u, v, width + .053, h + .073, 0x080c0f, 3);
  draw.rect(u, v - h * .52, width + .034, .017, 0x292d2b, 4);
  label(draw, contents, u, v, h, WHITE, 5);
}

function attitude(draw: Drawing) {
  const ball = .69;
  for (const [start, color] of [[-90, 0x5489a4], [90, 0x9b6946]] as const) {
    draw.polygon(Array.from({length: 25}, (_, i) => polar(start + i * 7.5, ball)), color, 1);
  }
  draw.line([-.69, 0], [.69, 0], .023, WHITE, 2);
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const major = a % 30 === 0;
    draw.line(polar(a, major ? .705 : .738), polar(a, .80), major ? .025 : .017, WHITE);
  }
  draw.polygon([[-.046, .655], [.046, .655], [0, .588]], WHITE, 4);
  for (const [i, v] of [-.40, -.28, -.14, .14, .28, .40].entries()) {
    const major = i === 1 || i === 4;
    const w = major ? .20 : .101;
    draw.line([-w, v], [w, v], .017, WHITE);
    if (major) {
      label(draw, "10", -.266, v, .056);
      label(draw, "10", .266, v, .056);
    }
  }
  draw.line([-.49, -.068], [-.23, -.068], .037, GOLD, 6);
  draw.line([.23, -.068], [.49, -.068], .037, GOLD, 6);
  draw.line([-.23, -.065], [-.12, -.125], .033, GOLD, 6);
  draw.line([.23, -.065], [.12, -.125], .033, GOLD, 6);
  draw.rect(0, -.07, .066, .051, GOLD, 7);
  draw.arc(0, 0, .775, 151, 209, .022, WHITE);
  draw.disc(.04, -.775, .047, GREY, 5);
}

function compass(draw: Drawing, hsi: boolean) {
  const headings = ["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"];
  scale(draw, headings, -10, 360, 3, .636, .818);
  draw.polygon([[-.050, .84], [.050, .84], [0, .766]], GOLD, 5);
  if (hsi) {
    for (const u of [-.39, -.265, .265, .39]) {
      draw.disc(u, 0, .025, WHITE);
    }
    draw.line([0, -.46], [0, -.192], .03, WHITE);
    draw.line([0, .192], [0, .447], .03, WHITE);
    draw.polygon([[-.08, .378], [.08, .378], [0, .508]], WHITE, 4);
    draw.line([.104, -.164], [.104, .164], .033, WHITE);
    draw.line([-.135, .006], [.135, .006], .037, GOLD, 6);
    draw.line([0, -.10], [0, .13], .032, GOLD, 6);
    draw.line([-.068, -.071], [.068, -.071], .027, GOLD, 6);
  } else {
    pointer(draw, 40, .522, WHITE);
    pointer(draw, 216, .530, GOLD, .050, 7);
    pivot(draw);
    label(draw, "VOR", -.31, .23, .066);
    label(draw, "ADF", .28, -.225, .066);
  }
}

function flightInstrument(draw: Drawing, kind: "airspeed" | "altimeter" | "vsi" | "clock") {
  switch (kind) {
    case "airspeed":
      scale(draw, ["60", "100", "140", "180", "220", "260", "300", "340"], -60, 302);
      draw.arc(0, 0, .817, 192, 242, .028, WHITE);
      for (let a = 198; a < 244; a += 8) draw.arc(0, 0, .817, a, a + 4, .029, RED, 3);
      label(draw, "KNOTS", 0, .319, .104);
      readout(draw, ".22", .14, -.296, .107);
      pointer(draw, 26, .715);
      break;
    case "altimeter":
      scale(draw, ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], 0, 360, 5);
      readout(draw, "01200", 0, .278, .131);
      readout(draw, "29.92", .08, -.342, .101);
      label(draw, "ALT", -.42, -.092, .066);
      pointer(draw, 72, .735);
      break;
    case "vsi":
      scale(draw, ["6", "4", "2", "1", "0", "1", "2", "4", "6"], 122, 296, 3);
      label(draw, "UP", 0, .27, .104);
      label(draw, "DOWN", 0, -.275, .084);
      label(draw, "1000 FT", -.07, -.46, .072);
      pointer(draw, 270, .70);
      break;
    case "clock":
      scale(draw, ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"], 0, 360, 5);
      label(draw, "UTC", 0, -.352, .113);
      pointer(draw, 298, .473, WHITE, .103);
      pointer(draw, 152, .716, GREY, .056, 7);
      break;
  }
  pivot(draw);
}

const systems = {
  n1: {caption: "N1", labels: ["0", "2", "4", "6", "8", "10"], value: "21.0", angle: -72},
  egt: {caption: "EGT", labels: ["0", "2", "4", "6", "8", "10"], value: "402", angle: -23},
  n2: {caption: "N2", labels: ["0", "2", "4", "6", "8", "10"], value: "58.0", angle: 22},
  fuelFlow: {caption: "FUEL FLOW", labels: ["0", "1", "2", "3", "4", "5"], value: ".60", angle: -94},
  oil: {caption: "OIL PRESS", labels: ["0", "20", "40", "60", "80"], angle: 70},
  fuel: {caption: "FUEL", labels: ["0", "1", "2", "3", "4"], angle: -19},
  flaps: {caption: "FLAPS", labels: ["UP", "1", "5", "15", "30", "40"], angle: -126},
};

function systemInstrument(draw: Drawing, kind: keyof typeof systems) {
  const spec = systems[kind];
  scale(draw, spec.labels, -126, 256, 4);
  if (kind === "n1" || kind === "egt" || kind === "n2" || kind === "oil") {
    draw.arc(0, 0, .822, -85, 100, .032, GREEN);
    draw.arc(0, 0, .822, 105, 117, .033, GOLD);
    draw.arc(0, 0, .822, 121, 132, .036, RED);
  }
  label(draw, spec.caption, 0, -.27, spec.caption.length > 4 ? .083 : .115);
  if ("value" in spec) readout(draw, spec.value, 0, -.465, .12);
  else if (kind === "oil") label(draw, "PSI", 0, -.45, .076);
  else if (kind === "fuel") label(draw, "X1000", 0, -.45, .076);
  pointer(draw, spec.angle, .745);
  if (kind === "flaps") pointer(draw, spec.angle + 6, .69, GREY, .053, 7);
  pivot(draw);
}

export function classicGauge(
  panel: (y: number, z: number) => number, y: number, z: number, radius: number, kind: ClassicGaugeKind,
): THREE.BufferGeometry[] {
  const point = (u: number, v: number, depth: number): [number, number, number] => {
    const py = y + v * radius, pz = z - u * radius;
    return [panel(py, pz) + depth * radius, py, pz];
  };
  const circularProfile = (profile: ProfilePoint[], tone: string) => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (const [i, [r, depth]] of profile.entries()) {
      if (r === 0) {
        const center = positions.length / 3;
        positions.push(...point(0, 0, depth));
        uvs.push(.5, .5);
        for (let j = 0; j < SIDES; j++) {
          indices.push((i - 1) * SIDES + j, center, (i - 1) * SIDES + (j + 1) % SIDES);
        }
        continue;
      }
      for (let j = 0; j < SIDES; j++) {
        const [u, v] = polar(j * 360 / SIDES, r);
        positions.push(...point(u, v, depth));
        uvs.push((u + 1) / 2, (v + 1) / 2);
        if (i > 0) {
          const a = (i - 1) * SIDES + j, b = (i - 1) * SIDES + (j + 1) % SIDES;
          indices.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
        }
      }
    }
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    mesh.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    mesh.setIndex(indices);
    mesh.computeVertexNormals();
    mesh.userData.tone = tone;
    return mesh;
  };

  const barrel = circularProfile([[1, .018], [1, .135], [.977, .161]], "cockpitTrim");
  const chamfer = circularProfile([[.977, .161], [.976, .215], [.946, .248]], "cockpitGreyDark");
  const rim = circularProfile([[.946, .248], [.909, .248], [FACE_RADIUS, FACE_DEPTH]], "cockpitFace");
  const face = circularProfile([[FACE_RADIUS, FACE_DEPTH], [0, FACE_DEPTH]], "cockpitDialFace");
  face.userData.cockpitDial = kind;
  const draw = drawing(point);
  switch (kind) {
    case "attitude": attitude(draw); break;
    case "hsi": compass(draw, true); break;
    case "rmi": compass(draw, false); break;
    case "airspeed": case "altimeter": case "vsi": case "clock": flightInstrument(draw, kind); break;
    default: systemInstrument(draw, kind);
  }
  return [barrel, chamfer, rim, face, draw.geometry()];
}
