import * as THREE from "three";
import { flightDisplayGeometry } from "./flightDeckDisplay.ts";

type Tone = "cockpitTuPanel" | "cockpitTuTrim" | "cockpitTuGrip" | "cockpitTuCream" | "cockpitTuLiner"
  | "cockpitDialFace" | "cockpitMark" | "cockpitAmber" | "cockpitGreen" | "cockpitRed";

// The longitudinal slope follows the forward fuselage taper. The top leans inboard
// with the upper liner, leaving clearance behind the shallow equipment enclosure.
const face = (x: number, y: number) => -1.53 + .34 * (y + .17) - .16 * (x - 3.52);

/** Three-column sideboard and separate wall monitor, based on the RA-64518 interior. */
export function tu214EngineerStation(): THREE.BufferGeometry[] {
  const pieces: THREE.BufferGeometry[] = [];
  const mountingPlane = new THREE.Matrix4().set(
    1, 0, 0, 0,
    0, 1, 0, 0,
    -.16, .34, 1, face(0, 0),
    0, 0, 0, 1,
  );

  function place(geometry: THREE.BufferGeometry, x: number, y: number, depth: number, tone: Tone) {
    geometry.translate(x, y, depth).applyMatrix4(mountingPlane);
    geometry.userData.tone = tone;
    pieces.push(geometry);
  }

  function box(x: number, y: number, w: number, h: number, thickness: number, depth: number, tone: Tone, angle = 0) {
    place(new THREE.BoxGeometry(w, h, thickness).rotateZ(angle), x, y, depth, tone);
  }

  function round(x: number, y: number, radius: number, thickness: number, depth: number, tone: Tone, sides = 16) {
    place(new THREE.CylinderGeometry(radius, radius, thickness, sides).rotateX(Math.PI / 2), x, y, depth, tone);
  }

  function trace(x: number, y: number, length: number, angle: number, depth: number, tone: Tone, width = .002) {
    place(new THREE.PlaneGeometry(length, width).rotateZ(angle), x, y, depth, tone);
  }

  function screw(x: number, y: number, depth = .014) {
    round(x, y, .0045, .003, depth, "cockpitTuGrip", 8);
    trace(x, y, .0052, .5, depth + .0016, "cockpitTuTrim", .001);
  }

  function subpanel(x: number, y: number, w: number, h: number, tone: Tone = "cockpitTuPanel") {
    box(x, y, w, h, .009, .008, "cockpitTuGrip");
    box(x, y, w - .005, h - .005, .006, .012, tone);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) screw(x + sx * (w / 2 - .010), y + sy * (h / 2 - .010), .017);
    }
  }

  function knob(x: number, y: number, r: number, angle: number, depth = .016) {
    round(x, y, r * 1.26, .004, depth, "cockpitTuCream");
    round(x, y, r, .011, depth + .006, "cockpitTuGrip", 12);
    trace(x + .005 * Math.cos(angle), y + .005 * Math.sin(angle), r * .92, angle, depth + .012, "cockpitMark");
  }

  function dial(x: number, y: number, r: number, needle: number, amber = false) {
    round(x, y, r, .019, .025, "cockpitTuGrip", 24);
    round(x, y, r * .88, .003, .035, amber ? "cockpitAmber" : "cockpitTuTrim", 24);
    round(x, y, r * .79, .003, .037, amber ? "cockpitTuGrip" : "cockpitDialFace", 24);
    for (let i = 0; i <= 20; i++) {
      const angle = (-48 + i * (amber ? 9 : 13.5)) * Math.PI / 180;
      const length = r * (i % 5 === 0 ? .17 : .09);
      trace(x + r * .69 * Math.cos(angle), y + r * .69 * Math.sin(angle),
        length, angle, .040, amber ? "cockpitAmber" : "cockpitMark", .0015);
    }
    const a = needle * Math.PI / 180;
    trace(x + r * .28 * Math.cos(a), y + r * .28 * Math.sin(a), r * .70, a, .041, "cockpitTuCream", .0028);
    round(x, y, r * .092, .003, .041, "cockpitTuCream", 8);
  }

  function key(x: number, y: number, w: number, h: number, tone: Tone) {
    box(x, y, w, h, .009, .017, "cockpitTuGrip");
    box(x, y, w - .005, h - .005, .006, .023, tone);
    trace(x, y, w * .40, 0, .027, "cockpitMark", .0016);
  }

  function toggle(x: number, y: number, angle: number, tone: Tone = "cockpitTuCream") {
    box(x, y, .017, .031, .005, .016, "cockpitTuGrip");
    round(x, y - .005, .007, .005, .021, "cockpitTuTrim", 10);
    box(x, y + .004, .008, .028, .009, .028, tone, angle);
  }

  function lamp(x: number, y: number, tone: Tone) {
    round(x, y, .008, .006, .019, "cockpitTuGrip", 10);
    round(x, y, .0047, .004, .023, tone, 10);
  }

  // Lower cabinet, separate equipment enclosure, and three plate seams.
  box(3.854, -.347, .642, .240, .040, -.009, "cockpitTuTrim");
  for (const x of [3.71, 3.995]) {
    box(x, -.354, .269, .217, .013, .018, "cockpitTuLiner");
    box(x, -.279, .048, .026, .004, .026, "cockpitTuGrip");
    box(x, -.281, .035, .013, .004, .030, "cockpitTuTrim");
  }
  box(3.853, -.223, .671, .020, .034, .005, "cockpitTuCream");
  box(3.853, .459, .674, 1.348, .110, -.062, "cockpitTuGrip");
  box(3.853, 1.154, .700, .052, .145, -.045, "cockpitTuLiner");
  box(3.853, 1.130, .701, .009, .025, .030, "cockpitTuCream");
  for (const [x, width] of [[3.675, .305], [3.925, .186], [4.103, .162]]) {
    box(x, .451, width, 1.319, .020, .001, "cockpitTuPanel");
  }

  // Forward column: temperature controls, pressure unit, and cream-trimmed cluster.
  subpanel(3.695, .997, .239, .186);
  for (const [x, y, angle] of [[3.633, 1.033, 1.1], [3.731, 1.033, 1.7], [3.751, .948, 1.45]]) {
    knob(x, y, .018, angle);
    trace(x, y + .034, .037, 0, .019, "cockpitMark");
  }
  toggle(3.630, .950, -.12);
  toggle(3.666, .945, .08);

  const pressure = new THREE.Shape();
  pressure.moveTo(-.122, -.057);
  pressure.lineTo(-.105, -.074);
  pressure.lineTo(.103, -.074);
  pressure.lineTo(.123, -.052);
  pressure.lineTo(.123, .052);
  pressure.lineTo(.101, .074);
  pressure.lineTo(-.104, .074);
  pressure.lineTo(-.122, .053);
  pressure.closePath();
  place(new THREE.ExtrudeGeometry(pressure, { depth: .012, bevelEnabled: false }),
    3.686, .811, .014, "cockpitTuGrip");
  box(3.687, .811, .212, .117, .003, .028, "cockpitDialFace");
  dial(3.639, .818, .048, 107, true);
  knob(3.758, .841, .013, 1.65, .031);
  knob(3.741, .774, .014, 1.95, .031);
  trace(3.685, .868, .110, 0, .033, "cockpitAmber", .0026);

  box(3.687, .548, .265, .301, .012, .015, "cockpitTuCream");
  box(3.687, .548, .245, .281, .009, .024, "cockpitTuPanel");
  dial(3.625, .606, .048, 102);
  dial(3.744, .606, .046, 141);
  dial(3.686, .480, .051, 67);
  lamp(3.637, .437, "cockpitRed");
  trace(3.685, .675, .098, 0, .032, "cockpitMark");

  subpanel(3.712, .308, .180, .156, "cockpitTuTrim");
  for (let row = 0; row < 5; row++) {
    for (const x of [3.643, 3.717, 3.750, 3.783]) {
      key(x, .360 - row * .027, .030, .021, row === 0 ? "cockpitTuPanel" : "cockpitTuTrim");
    }
  }
  for (const y of [.358, .321, .284]) knob(3.680, y, .011, 1.2);
  subpanel(3.696, .114, .204, .174);
  box(3.730, .138, .113, .086, .011, .026, "cockpitTuLiner", .05);
  box(3.743, .039, .135, .040, .012, .026, "cockpitTuCream");
  for (const x of [3.720, 3.763]) toggle(x, .032, .20, "cockpitRed");
  knob(3.611, .091, .019, 1.8);
  subpanel(3.706, -.103, .205, .146, "cockpitTuTrim");
  box(3.714, -.100, .123, .066, .014, .022, "cockpitTuLiner");
  toggle(3.708, -.114, -.24, "cockpitRed");
  toggle(3.755, -.116, .14);

  // Middle column: amber keys, numerical windows, annunciators, relays and rotary selectors.
  subpanel(3.925, 1.040, .169, .107, "cockpitTuTrim");
  knob(3.883, 1.049, .018, 2.4);
  lamp(3.928, 1.045, "cockpitRed");
  round(3.969, 1.048, .012, .005, .020, "cockpitTuGrip");
  trace(3.925, 1.078, .074, 0, .021, "cockpitMark");
  subpanel(3.925, .875, .169, .212);
  box(3.946, .946, .093, .032, .004, .017, "cockpitDialFace");
  for (let row = 0; row < 4; row++) {
    for (const x of row < 2 ? [3.863, 3.895, 3.927, 3.959, 3.991] : [3.927, 3.959, 3.991]) {
      key(x, .901 - row * .032, .029, .028, "cockpitAmber");
    }
  }

  subpanel(3.925, .633, .169, .259);
  for (const x of [3.873, 3.925, 3.977]) {
    box(x, .728, .044, .032, .006, .018, "cockpitDialFace");
    for (const dx of [-.013, 0, .013]) {
      trace(x + dx, .731, .009, .10, .022, "cockpitAmber", .002);
      trace(x + dx + .003, .726, .009, Math.PI / 2, .0221, "cockpitAmber", .002);
    }
  }
  for (let row = 0; row < 3; row++) {
    key(3.886, .688 - row * .018, .067, .016, row === 1 ? "cockpitGreen" : "cockpitTuTrim");
    key(3.963, .688 - row * .018, .067, .016, row === 2 ? "cockpitRed" : "cockpitTuTrim");
  }
  for (const x of [3.868, 3.906, 3.944, 3.982]) toggle(x, .598, .06);
  key(3.884, .549, .034, .027, "cockpitGreen");
  key(3.927, .549, .034, .027, "cockpitTuCream");
  key(3.970, .549, .034, .027, "cockpitRed");

  for (const [i, y] of [.434, .291, .148, .005, -.138].entries()) {
    subpanel(3.925, y, .169, .137);
    trace(3.925, y + .053, .074, 0, .021, "cockpitMark");
    for (const x of [3.879, 3.930, 3.977]) {
      trace(x, y + .026, .022, 0, .021, "cockpitMark");
      if (i % 2 === 0) knob(x, y - .006, .012, 1.3);
      else toggle(x, y - .006, -.12);
      lamp(x, y - .045, i === 1 ? "cockpitGreen" : "cockpitAmber");
    }
  }

  // Aft column: keypad and dense switch/indicator stacks beside the independent monitor.
  subpanel(4.103, .975, .151, .234);
  box(4.109, 1.053, .103, .035, .005, .018, "cockpitDialFace");
  key(4.056, 1.010, .041, .025, "cockpitAmber");
  for (let row = 0; row < 4; row++) {
    for (const x of [4.102, 4.128, 4.154]) {
      key(x, 1.003 - row * .028, .022, .023, row === 3 && x === 4.102 ? "cockpitGreen" : "cockpitTuCream");
    }
  }
  toggle(4.057, .915, -.08);

  subpanel(4.103, .738, .151, .231);
  for (let row = 0; row < 4; row++) {
    for (const x of [4.050, 4.080, 4.111, 4.141]) {
      lamp(x, .803 - row * .028, row < 2 ? "cockpitRed" : "cockpitAmber");
    }
  }
  knob(4.077, .682, .018, .99);
  toggle(4.143, .680, .10);
  for (const y of [.555, .398, .242, .086, -.070]) {
    subpanel(4.103, y, .151, .151);
    trace(4.099, y + .056, .064, 0, .020, "cockpitMark");
    for (const x of [4.057, 4.101, 4.146]) {
      toggle(x, y + .010, -.10);
      lamp(x, y - .033, "cockpitAmber");
      trace(x, y - .052, .024, 0, .020, "cockpitMark");
    }
  }
  subpanel(4.103, -.171, .151, .047, "cockpitTuTrim");
  for (const x of [4.058, 4.089, 4.119, 4.145]) round(x, -.169, .009, .007, .021, "cockpitTuGrip", 10);

  // Monitor stands proud of the aft liner. Its illustration is a static doorway view.
  box(4.305, .457, .157, .335, .140, -.087, "cockpitTuLiner");
  box(4.263, .457, .304, .395, .095, .004, "cockpitTuCream");
  box(4.255, .457, .280, .366, .042, .064, "cockpitTuPanel");
  box(4.248, .471, .244, .313, .011, .087, "cockpitTuGrip");
  const monitor = flightDisplayGeometry(
    (y, z) => face(-z, y), .475, -4.248, .271, .220, screen => {
      screen.rect(0, 0, 1, 1, 0x325768);
      screen.polygon([[0, 0], [.28, .17], [.27, .90], [0, 1]], 0x6a8b94);
      screen.polygon([[.78, 0], [1, 0], [1, 1], [.79, .91]], 0x73949d);
      screen.polygon([[0, 0], [1, 0], [.78, .29], [.32, .25]], 0x4c6e7c);
      screen.line([.28, .15], [.28, .91], .019, 0x9eb7bc);
      screen.line([.77, .16], [.80, .91], .021, 0xa2bdc3);
      screen.line([.28, .91], [.79, .92], .022, 0x88aaae);
      screen.polygon([[.40, .17], [.63, .18], [.65, .63], [.42, .65]], 0x233d48);
      screen.polygon([[.41, .18], [.62, .18], [.70, .29], [.44, .33]], 0x658893);
      screen.rect(.887, .43, .912, .59, 0x233d48);
      screen.rect(.061, .917, .212, .927, 0x91aeb4);
      screen.rect(.061, .892, .138, .900, 0x91aeb4);
    }, .085,
  );
  monitor.rotateY(-Math.PI / 2);
  monitor.userData.cockpitDisplay = "tu214EngineerDoorMonitor";
  pieces.push(monitor);
  for (const x of [4.169, 4.209, 4.249, 4.289, 4.326]) box(x, .295, .022, .011, .003, .088, "cockpitTuGrip");
  round(4.361, .298, .004, .004, .089, "cockpitGreen", 8);
  return pieces;
}
