import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DeckLegends } from "./a320DeckLettering.ts";

type Surface = (x: number) => number;
type Point = [x: number, y: number, z: number];
type Tone = "cockpitSlate" | "cockpitTrim" | "cockpitGrip" | "cockpitMetal" | "cockpitMark" | "cockpitRed";

/**
 * Early LEAP A320-251N fit, with separate RMP, ACP and ATC/TCAS panels.
 * Lufthansa Aviation Training's FT86 photo and equipment list confirm the
 * visible architecture and V800-style MCDUs for a dual-engine-fit simulator.
 * https://www.lufthansa-aviation-training.com/-/ffs-airbus-a320neo-ft86-
 * FlyByWire's annotated A32NX supplies the key layout and panel assignments.
 * https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/flight-deck/
 * https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/mcdu/interface/
 * The older A320 hardware photo resolves the classic panel ordering and grips.
 * https://soarbywire.wordpress.com/2018/09/05/airbus-pedestal-complete/
 * DRAIMS started appearing on some A320neo aircraft produced from February 2022.
 * https://bea.aero/fileadmin/user_upload/BEA2024-0404-BEA2025-0020-BEA2025-0179-FR.pdf#page=12
 * Control positions are fitted to the mesh shell. These are visual stations,
 * not measurements of individual panels or a surveyed aircraft serial.
 */
export function a320NeoPedestal(forwardTop: Surface, aftTop: Surface) {
  const parts: THREE.BufferGeometry[] = [];

  function add(mesh: THREE.BufferGeometry, tone: Tone, name = "") {
    mesh.userData.tone = tone;
    mesh.name = name;
    parts.push(mesh);
  }

  function box(
    center: Point, length: number, height: number, width: number, tone: Tone, pitch = 0, name = "",
  ) {
    const mesh = new THREE.BoxGeometry(length, height, width);
    mesh.rotateZ(pitch).translate(...center);
    add(mesh, tone, name);
  }

  function grip(center: Point, length: number, height: number, width: number, radius: number, pitch: number, name: string) {
    const mesh = new RoundedBoxGeometry(length, height, width, 2, radius);
    mesh.rotateZ(pitch).translate(...center);
    add(mesh, "cockpitGrip", name);
  }

  function handleLegend(value: string, center: Point, height: number, pitch = 0) {
    const lettering = new DeckLegends((u, v) => [
      center[0] - Math.cos(pitch) * v,
      center[1] - Math.sin(pitch) * v,
      center[2] - u,
    ]);
    const lines = value.split("|");
    for (const [i, line] of lines.entries()) lettering.add(line, 0, (lines.length / 2 - i - 1) * height, height);
    parts.push(lettering.geometry());
  }

  function rod(start: Point, end: Point, radius: number, tone: Tone, segments = 12, name = "") {
    const origin = new THREE.Vector3(...start);
    const vector = new THREE.Vector3(...end).sub(origin);
    const mesh = new THREE.CylinderGeometry(radius, radius, vector.length(), segments);
    const orientation = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), vector.clone().normalize(),
    );
    mesh.applyQuaternion(orientation).translate(...origin.addScaledVector(vector, .5).toArray());
    add(mesh, tone, name);
  }

  function panel(top: Surface) {
    const slope = (top(3.1) - top(2.4)) / .7;
    const pitch = Math.atan(slope);
    const legends = new DeckLegends((u, v) => [-v, top(-v), -u]);
    // Printed legends sit either on the panel or on the tops of the keycaps.
    const keys = new DeckLegends((u, v) => [-v, top(-v) + .004, -u]);

    function plate(
      x: number, z: number, length: number, width: number, tone: Tone,
      thickness = .004, lift = 0, name = "",
    ) {
      box([x, top(x) + lift + thickness / 2, z], length, thickness, width, tone, pitch, name);
    }

    function label(value: string, x: number, z: number, height = .0032) {
      legends.add(value, -z, -x - height / 2, height);
    }

    function key(
      value: string, x: number, z: number, width = .015, round = false,
      tone: Tone = "cockpitGrip", name = value,
    ) {
      const length = Math.min(.0115, width);
      if (round) {
        rod([x, top(x), z], [x, top(x) + .003, z], width / 2, tone, 12, name);
      } else {
        plate(x, z, length, width, tone, .003, 0, name);
      }
      const lines = value.split("|");
      const height = Math.min(.0041, width * .88 / Math.max(...lines.map(line => line.length)) / .65);
      for (const [i, line] of lines.entries()) {
        const offset = (i - (lines.length - 1) / 2) * height;
        if (line) keys.add(line, -z, -x - height / 2 - offset, height);
      }
    }

    function arrow(x: number, z: number, dx: number, dz: number) {
      const arrowhead = new THREE.Shape();
      arrowhead.moveTo(-.003, -.00055);
      arrowhead.lineTo(.0004, -.00055);
      arrowhead.lineTo(.0004, -.0015);
      arrowhead.lineTo(.003, 0);
      arrowhead.lineTo(.0004, .0015);
      arrowhead.lineTo(.0004, .00055);
      arrowhead.lineTo(-.003, .00055);
      arrowhead.closePath();
      const mesh = new THREE.ShapeGeometry(arrowhead);
      mesh.rotateX(-Math.PI / 2).rotateY(Math.atan2(-dz, dx)).rotateZ(pitch);
      mesh.translate(x, top(x) + .0036, z);
      add(mesh, "cockpitMark");
    }

    function knob(x: number, z: number, radius: number, tone: Tone = "cockpitMark", height = .011) {
      const y = top(x);
      const axis: Point = [-Math.sin(pitch) * height, Math.cos(pitch) * height, 0];
      rod([x, y, z], [x + axis[0], y + axis[1], z], radius, tone);
      const pointer = tone === "cockpitGrip" ? "cockpitMark" : "cockpitGrip";
      plate(x + axis[0] - radius * .4, z, radius * .9, .0014, pointer, .0006, axis[1]);
    }

    function fasteners(x: number, z: number, dx: number, dz: number) {
      for (const a of [-dx, dx]) {
        for (const b of [-dz, dz]) {
          plate(x + a, z + b, .0037, .0037, "cockpitMetal", .0012);
        }
      }
    }

    function finish() {
      parts.push(legends.geometry().translate(0, .0009, 0), keys.geometry());
    }

    return { plate, label, key, arrow, knob, fasteners, finish };
  }

  const forward = panel(x => forwardTop(x) + .010);
  const mid = panel(x => aftTop(x) + .010);
  const sideCenters = [.165, -.165];

  for (const z of sideCenters) {
    forward.plate(2.507, z, .326, .142, "cockpitSlate", .009, -.009, "MCDU");
    forward.fasteners(2.507, z, .157, .065);
    forward.plate(2.413, z, .116, .110, "cockpitTrim", .002);
    forward.plate(2.413, z, .102, .098, "cockpitGrip", .001, .002, "MCDU display");
    // All annunciator apertures and the two display windows are unpowered.
    for (const dz of [.027, .0135, 0, -.0135, -.027]) {
      forward.plate(2.353, z + dz, .0045, .0105, "cockpitGrip", .0015);
    }
    for (const dz of [.060, -.060]) {
      forward.plate(2.622, z + dz, .035, .006, "cockpitGrip", .001);
      for (let row = 0; row < 6; row++) {
        forward.key("-", 2.376 + row * .0155, z + dz, .009, false, "cockpitGrip", "Line select");
      }
    }
    for (const [row, captions] of [
      ["DIR", "PROG", "PERF", "INIT", "DATA", ""],
      ["F-PLN", "RAD|NAV", "FUEL|PRED", "SEC|F-PLN", "ATC|COMM", "MCDU|MENU"],
    ].entries()) {
      for (const [col, caption] of captions.entries()) {
        forward.key(caption, 2.482 + row * .016, z + .049 - col * .016, .014);
      }
    }
    forward.key("BRT", 2.482, z - .048, .012);
    forward.key("DIM", 2.498, z - .048, .012);
    forward.key("AIR|PORT", 2.515, z + .049, .014);
    forward.key("", 2.515, z + .032, .014);
    for (const [i, [dx, dz]] of [[0, 1], [-1, 0], [0, -1], [1, 0]].entries()) {
      const x = 2.530 + Math.floor(i / 2) * .014;
      const at = z + .049 - (i % 2) * .017;
      forward.key("", x, at, .014, false, "cockpitGrip", "Slew");
      forward.arrow(x, at, dx, dz);
    }
    for (const [row, captions] of [
      ["A", "B", "C", "D", "E"], ["F", "G", "H", "I", "J"], ["K", "L", "M", "N", "O"],
      ["P", "Q", "R", "S", "T"], ["U", "V", "W", "X", "Y"], ["Z", "/", "SP", "OVFY", "CLR"],
    ].entries()) {
      for (const [col, caption] of captions.entries()) {
        forward.key(caption, 2.518 + row * .025, z + .007 - col * .014, .011);
      }
    }
    for (const [row, captions] of [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], [".", "0", "+/-"]].entries()) {
      for (const [col, caption] of captions.entries()) {
        forward.key(caption, 2.568 + row * .025, z + .049 - col * .014, .011, true);
      }
    }
  }

  forward.plate(2.383, 0, .077, .177, "cockpitSlate", .010, -.010, "Switching");
  forward.label("SWITCHING", 2.350, 0, .004);
  for (const [i, caption] of ["ATT HDG", "AIR DATA", "EIS DMC", "ECAM/ND XFR"].entries()) {
    const z = .064 - i * .043;
    forward.label(caption, 2.364, z, .0032);
    forward.label("NORM", 2.378, z, .0028);
    forward.knob(2.396, z, .010);
  }
  forward.fasteners(2.383, 0, .033, .082);

  forward.plate(2.503, 0, .155, .177, "cockpitSlate", .010, -.010, "ECAM control");
  forward.fasteners(2.503, 0, .070, .082);
  forward.label("ECAM", 2.435, .065, .0047);
  for (const [i, caption] of ["UPPER", "LOWER"].entries()) {
    const x = 2.469 + i * .067;
    forward.label(caption, x - .017, .066);
    forward.knob(x, .066, .012);
    forward.label("OFF   BRT", x + .016, .066, .0028);
  }
  forward.key("TO|CONFIG", 2.448, .015, .016);
  forward.key("EMER|CANC", 2.448, -.051, .017, false, "cockpitRed");
  for (const [row, captions] of [
    ["ENG", "BLEED", "PRESS", "ELEC", "HYD", "FUEL"],
    ["APU", "COND", "DOOR", "WHEEL", "F/CTL", "ALL"],
    ["CLR", "", "STS", "RCL", "", "CLR"],
  ].entries()) {
    for (const [col, caption] of captions.entries()) {
      if (caption) forward.key(caption, 2.479 + row * .033, .041 - col * .020, .016);
    }
  }
  forward.plate(2.613, 0, .057, .177, "cockpitSlate", .009, -.009);

  // The thrust tracks rise above the side stacks. Their levers sit at the
  // aft (idle) end, with the reverse paddles nested against the forward faces.
  const quadrantTop = new THREE.SplineCurve([
    new THREE.Vector2(2.705, -.185), new THREE.Vector2(2.758, -.132),
    new THREE.Vector2(2.807, -.110), new THREE.Vector2(2.853, -.103),
    new THREE.Vector2(2.905, -.109), new THREE.Vector2(2.950, -.128),
    new THREE.Vector2(3.009, -.190),
  ]);
  const quadrant = new THREE.Shape();
  quadrant.moveTo(2.705, -.280);
  for (const point of quadrantTop.getPoints(28)) quadrant.lineTo(point.x, point.y);
  quadrant.lineTo(3.009, -.265);
  quadrant.closePath();
  const housing = new THREE.ExtrudeGeometry(quadrant, { depth: .150, bevelEnabled: false });
  housing.translate(0, 0, -.075);
  add(housing, "cockpitSlate", "Thrust quadrant");

  const track = quadrantTop.getPoints(28).slice(2, -1);
  const thrustDetents = [
    { text: "TO GA", t: .14 }, { text: "FLX", t: .32 }, { text: "MCT", t: .36 },
    { text: "CL", t: .56 }, { text: "0", t: .82 },
  ];
  for (const side of [-1, 1]) {
    const z = side * .037;
    const slot = new THREE.BufferGeometry();
    slot.setAttribute("position", new THREE.Float32BufferAttribute(track.flatMap(({ x, y }) => [
      x, y + .0013, z + .014, x, y + .0013, z - .014,
    ]), 3));
    slot.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(track.length * 4), 2));
    slot.setIndex(track.slice(1).flatMap((_, i) => {
      const current = i * 2;
      return [current, current + 2, current + 1, current + 1, current + 2, current + 3];
    }));
    slot.computeVertexNormals();
    add(slot, "cockpitGrip");

    for (const { text, t } of thrustDetents) {
      const { x, y } = quadrantTop.getPointAt(t);
      const tangent = quadrantTop.getTangentAt(t);
      const marking = new DeckLegends((u, v) => [x - v, y + .0015 - v * tangent.y / tangent.x, -u]);
      marking.add(text, -side * .062, -.0023, .0046);
      parts.push(marking.geometry());
    }
    rod([2.954, -.130, z], [2.945, -.047, z], .013, "cockpitGrip");
    rod([2.945, -.047, z], [2.905, -.003, z], .014, "cockpitGrip");
    grip([2.904, .007, z], .054, .037, .065, .011, -.16, "Thrust lever");
    grip([2.874, -.014, z], .024, .027, .053, .007, -.66, "Reverse paddle");
    box([2.913, .007, z + side * .034], .009, .008, .004, "cockpitRed", 0, "Autothrust disconnect");

    const wheelZ = side * .089;
    const wheelCenter: Point = [2.804, -.226, wheelZ];
    rod([wheelCenter[0], wheelCenter[1], wheelZ - .011],
      [wheelCenter[0], wheelCenter[1], wheelZ + .011], .135, "cockpitGrip", 32, "Pitch trim wheel");
    for (const angle of [1.01, 2.16]) {
      box([wheelCenter[0] + .133 * Math.cos(angle), wheelCenter[1] + .133 * Math.sin(angle), wheelZ],
        .003, .026, .021, "cockpitMark", angle);
    }
  }

  for (const z of sideCenters) {
    mid.plate(2.759, z, .108, .142, "cockpitSlate", .007, -.007, "RMP");
    mid.fasteners(2.759, z, .048, .064);
    for (const [index, title] of ["ACTIVE", "STBY/CRS"].entries()) {
      const displayZ = z + .037 - index * .074;
      mid.label(title, 2.711, displayZ);
      mid.plate(2.726, displayZ, .019, .055, "cockpitTrim", .002);
      mid.plate(2.726, displayZ, .014, .047, "cockpitGrip", .001, .002, "RMP display");
    }
    mid.key("", 2.726, z, .010, true);
    mid.arrow(2.726, z, 0, 1);
    mid.arrow(2.726, z, 0, -1);
    for (const [row, captions] of [
      ["VHF1", "VHF2", "VHF3"], ["HF1", "", "HF2", "AM"], ["NAV", "VOR", "ILS", "MLS", "ADF", "BFO"],
    ].entries()) {
      for (const [col, caption] of captions.entries()) {
        if (caption) mid.key(caption, 2.747 + row * .024, z + .056 - col * .019, .015);
      }
    }
    mid.knob(2.758, z - .045, .012);
    mid.label("ON", 2.777, z - .061, .0025);
    mid.knob(2.795, z - .062, .003, "cockpitMetal", .006);

    mid.plate(2.875, z, .116, .142, "cockpitSlate", .007, -.007, "ACP");
    mid.fasteners(2.875, z, .050, .065);
    for (const [i, caption] of ["VHF1", "VHF2", "VHF3", "HF1", "HF2", "INT", "CAB"].entries()) {
      const at = z + .053 - i * .0175;
      mid.key("", 2.833, at, .012);
      mid.label(caption, 2.844, at, .0025);
      mid.knob(2.856, at, .0064, "cockpitGrip", .008);
    }
    mid.knob(2.878, z + .048, .004, "cockpitMetal", .005);
    mid.key("VOICE", 2.878, z + .022, .015);
    mid.key("RESET", 2.878, z + .002, .015);
    mid.knob(2.878, z - .026, .006, "cockpitGrip", .008);
    mid.key("PA", 2.878, z - .050, .015);
    for (const [i, caption] of ["VOR1", "VOR2", "MKR", "ILS", "MLS", "ADF1", "ADF2"].entries()) {
      const at = z + .053 - i * .0175;
      mid.label(caption, 2.895, at, .0025);
      mid.knob(2.907, at, .0064, "cockpitGrip", .008);
    }
    mid.plate(2.949, z, .027, .142, "cockpitSlate", .007, -.007, "Lighting");
  }
  for (const [caption, z] of [["FLOOD LT", .198], ["INTEG LT", .135], ["FLOOD LT", -.124]] as const) {
    mid.label(caption, 2.938, z, .0027);
    mid.knob(2.953, z, .0075);
  }
  mid.key("AIDS", 2.951, -.168, .021);
  mid.key("DFDR", 2.951, -.211, .021);

  mid.plate(3.027, .165, .119, .142, "cockpitSlate", .007, -.007, "Weather radar");
  mid.fasteners(3.027, .165, .050, .064);
  for (const [caption, x, z] of [["GAIN", 3.004, .207], ["TILT", 3.004, .124], ["MODE", 3.057, .165]] as const) {
    mid.label(caption, x - .019, z);
    mid.knob(x, z, .012);
  }

  mid.plate(3.027, -.165, .119, .142, "cockpitSlate", .007, -.007, "ATC/TCAS");
  mid.fasteners(3.027, -.165, .050, .064);
  mid.plate(2.998, -.196, .020, .049, "cockpitTrim", .002);
  mid.plate(2.998, -.196, .014, .041, "cockpitGrip", .001, .002, "ATC display");
  for (const [row, captions] of [["1", "2", "3"], ["4", "5", "6"], ["7", "0", "CLR"]].entries()) {
    for (const [col, caption] of captions.entries()) {
      mid.key(caption, 2.999 + row * .029, -.132 - col * .014, .010, true);
    }
  }
  mid.label("IDENT", 3.031, -.193);
  mid.key("", 3.039, -.193, .008, true);
  for (const [x, z] of [[2.995, -.110], [3.025, -.110], [3.057, -.110], [3.068, -.188], [3.068, -.213]]) {
    mid.knob(x, z, .0065);
  }

  mid.plate(3.062, 0, .095, .137, "cockpitSlate", .007, -.007, "Engine masters");
  mid.label("ENG", 3.021, 0, .0045);
  for (const [i, z] of [.039, -.039].entries()) {
    const y = aftTop(3.044) + .010;
    rod([3.044, y, z], [3.054, y + .021, z], .0065, "cockpitGrip");
    grip([3.057, y + .023, z], .024, .012, .023, .002, -.43, "ENG " + (i + 1));
    handleLegend("ENG|" + (i + 1), [3.057, y + .030, z], .0048, -.43);
    mid.label("MASTER " + (i + 1), 3.029, z, .0035);
    mid.plate(3.090, z, .018, .020, "cockpitGrip", .003);
  }
  mid.label("MODE", 3.054, 0, .0035);
  mid.knob(3.080, 0, .010);

  // Facing the nose (negative X), captain is positive Z and left of center.
  for (const [name, side, detents] of [
    ["SPEED BRAKE", 1, ["RET", "1/2", "FULL"]], ["FLAPS", -1, ["0", "1", "2", "3", "FULL"]],
  ] as const) {
    const z = side * .106;
    mid.plate(3.187, side * .143, .144, .147, "cockpitSlate", .007, -.007, name);
    mid.fasteners(3.187, side * .143, .065, .064);
    mid.plate(3.187, z, .119, .010, "cockpitGrip", .0025);
    mid.label(name, 3.195, side * .177, .0044);
    for (const edge of [-1, 1]) {
      mid.plate(3.188, z + edge * .008, .101, .0008, "cockpitMark", .001);
      for (const [i, detent] of detents.entries()) {
        const x = 3.137 + i * .100 / (detents.length - 1);
        mid.plate(x, z + edge * .010, .0008, .004, "cockpitMark", .001);
        mid.label(detent, x, z + edge * .020, .0032);
      }
    }
    if (side > 0) mid.label("GND SPLRS ARMED", 3.125, side * .165, .0034);
    const y = aftTop(3.141) + .010;
    rod([3.141, y, z], [3.125, y + .052, z], .007, "cockpitMetal");
    if (side > 0) {
      rod([3.125, y + .047, z], [3.119, y + .072, z], .015, "cockpitGrip", 12, name + " lever");
    } else {
      grip([3.125, y + .062, z], .039, .023, .047, .008, -.11, name + " lever");
    }
  }

  mid.plate(3.299, .143, .071, .147, "cockpitSlate", .007, -.007, "Cockpit door");
  mid.label("COCKPIT DOOR", 3.272, .143, .004);
  mid.key("", 3.303, .187, .013);
  mid.knob(3.303, .152, .007, "cockpitMetal");
  mid.key("VIDEO", 3.303, .109, .020);
  mid.plate(3.310, -.143, .094, .147, "cockpitSlate", .007, -.007, "Printer");
  mid.plate(3.293, -.142, .010, .110, "cockpitGrip", .0025);

  mid.plate(3.224, 0, .115, .135, "cockpitSlate", .007, -.007, "Rudder trim");
  mid.label("RUD TRIM", 3.190, 0, .0045);
  mid.plate(3.216, .034, .017, .037, "cockpitGrip", .002, 0, "Rudder trim display");
  mid.key("RESET", 3.246, .034, .018);
  mid.label("NOSE L/R", 3.209, -.031, .0031);
  mid.knob(3.233, -.031, .015);

  mid.plate(3.326, 0, .080, .135, "cockpitSlate", .007, -.007, "Parking brake");
  mid.label("PARKING BRK", 3.295, 0, .0048);
  mid.knob(3.331, 0, .012, "cockpitGrip", .014);
  const parkingHandle: Point = [3.331, aftTop(3.331) + .027, 0];
  grip(parkingHandle, .021, .012, .051, .003, 0, "Parking brake handle");
  handleLegend("PARK BRK", [parkingHandle[0], parkingHandle[1] + .0068, 0], .005);

  mid.plate(3.407, 0, .077, .135, "cockpitSlate", .007, -.007, "Gravity gear extension");
  mid.plate(3.420, 0, .049, .033, "cockpitGrip", .006);
  mid.plate(3.424, 0, .041, .023, "cockpitRed", .006, .006, "Gravity gear extension handle");
  handleLegend("GRAVITY|GEAR|EXTN", [3.424, aftTop(3.424) + .023, 0], .0046, .055);
  mid.label("GRAVITY GEAR EXTN", 3.381, 0, .0037);
  mid.plate(3.389, .143, .095, .147, "cockpitSlate", .007, -.007);
  mid.plate(3.408, -.143, .087, .147, "cockpitSlate", .007, -.007);

  forward.finish();
  mid.finish();
  return parts;
}
