import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DeckLegends } from "./a320DeckLettering.ts";

// Physical 25VU/35VU/45VU overhead layout in the A320-251N flight deck. Envelope and slope are fitted
// to the scene and proportions are estimated from photographs; pin locations are not surveyed.
// A320neo FT86 simulator overview: https://www.lufthansa-aviation-training.com/-/ffs-airbus-a320neo-ft86-
// Detail and switch form, common A320-family panels: https://commons.wikimedia.org/wiki/File:Overhead_panel_of_A320_aircraft_at_parking_stand.jpg
// A320neo representative layout: https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/flight-deck/
// Neo center tank transfer panel, see figs. 5–6: https://safetyfirst.airbus.com/avoiding-fuel-spills-on-a320-family-aircraft/
// LEAP start panel: https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/flight-deck/ovhd/eng-man/
// The unpowered panel uses one documented signs fit. Avionics options and the aft circuit-breaker panel are omitted.

const slope = .255;
const forwardX = 2.071;
const forwardY = .856;
const horizontalUnit = .001;
const longitudinalUnit = .00167;
const planeRotation = new THREE.Matrix4().makeRotationZ(slope);

function panelPoint(u: number, aft: number, depth: number): [number, number, number] {
  const distance = aft * longitudinalUnit;
  return [
    forwardX + distance * Math.cos(slope) + depth * Math.sin(slope),
    forwardY + distance * Math.sin(slope) - depth * Math.cos(slope),
    -u * horizontalUnit,
  ];
}

type ControlRow = readonly (readonly [number, string])[];

export function a320Overhead() {
  const parts: THREE.BufferGeometry[] = [];
  const legends = new DeckLegends((u, aft) => panelPoint(u / horizontalUnit, aft / longitudinalUnit, .0008));

  function place(geometry: THREE.BufferGeometry, tone: string, u: number, aft: number, depth: number) {
    geometry.applyMatrix4(planeRotation).translate(...panelPoint(u, aft, depth));
    geometry.userData.tone = tone;
    parts.push(geometry);
  }

  function block(u: number, aft: number, width: number, length: number, thickness: number,
    depth: number, tone: string, radius = 0) {
    const dimensions = [length * longitudinalUnit, thickness, width * horizontalUnit] as const;
    const geometry = radius ? new RoundedBoxGeometry(...dimensions, 1, radius) : new THREE.BoxGeometry(...dimensions);
    place(geometry, tone, u, aft, depth);
  }

  function disc(u: number, aft: number, radius: number, thickness: number, depth: number,
    tone: string, upperRadius = radius, tilt = 0) {
    const geometry = new THREE.CylinderGeometry(upperRadius, radius, thickness, 12);
    geometry.rotateZ(tilt);
    place(geometry, tone, u, aft, depth);
  }

  function text(value: string, u: number, aft: number, height = .0046) {
    legends.add(value, u * horizontalUnit, aft * longitudinalUnit, height);
  }

  const strokePositions: number[] = [];
  const strokeColors: number[] = [];
  const strokeIndices: number[] = [];
  function schematic(points: readonly (readonly [number, number])[], color: number) {
    const pigment = new THREE.Color(color);
    for (let i = 1; i < points.length; i++) {
      const [u1, aft1] = points[i - 1];
      const [u2, aft2] = points[i];
      const left = Math.min(u1, u2) - .59;
      const right = Math.max(u1, u2) + .59;
      const front = Math.min(aft1, aft2) - .36;
      const rear = Math.max(aft1, aft2) + .36;
      const index = strokePositions.length / 3;
      for (const [u, aft] of [[left, front], [right, front], [right, rear], [left, rear]]) {
        strokePositions.push(...panelPoint(u, aft, .00075));
        strokeColors.push(pigment.r, pigment.g, pigment.b);
      }
      strokeIndices.push(index, index + 1, index + 2, index, index + 2, index + 3);
    }
  }

  function line(u1: number, aft1: number, u2: number, aft2: number, tone = "cockpitMark") {
    block((u1 + u2) * .5, (aft1 + aft2) * .5, Math.max(Math.abs(u2 - u1), 1.1),
      Math.max(Math.abs(aft2 - aft1), .66), .0005, .0005, tone);
  }

  function screw(u: number, aft: number) {
    disc(u, aft, .004, .0014, .0007, "cockpitMetal");
    block(u, aft, 5, .8, .00045, .0016, "cockpitGrip");
  }

  function plate(left: number, right: number, front: number, rear: number) {
    block((left + right) / 2, (front + rear) / 2, right - left, rear - front,
      .012, -.006, "cockpitSlate", .0023);
    for (const u of [left + 8, right - 8]) {
      screw(u, front + 7);
      screw(u, rear - 7);
    }
  }

  function push(u: number, aft: number, label = "", width = 25) {
    block(u, aft, width, 23 * .6, .0030, .0011, "cockpitMetal", .0009);
    block(u, aft, width - 3, 12, .0052, .0036, "cockpitGrip", .001);
    block(u, aft, width - 6, .63, .0005, .00645, "cockpitTrim");
    if (label) text(label, u, aft + 9);
  }

  function pushRow(aft: number, row: ControlRow) {
    for (const [u, label] of row) push(u, aft, label);
  }

  function roundPush(u: number, aft: number, label = "") {
    disc(u, aft, .009, .004, .0017, "cockpitGrip");
    disc(u, aft, .0048, .0028, .0034, "cockpitTrim");
    if (label) text(label, u, aft + 8);
  }

  function guarded(u: number, aft: number, label: string, red = true) {
    block(u, aft, 25, 16, .005, .0023, "cockpitGrip", .001);
    block(u, aft, 20, 15, .012, .0084, red ? "cockpitRed" : "cockpitGrip", .0016);
    block(u, aft + 6, 25, 3.8, .012, .0076, red ? "cockpitRed" : "cockpitTrim", .0015);
    text(label, u, aft + 11);
  }

  function selector(u: number, aft: number, label: string, radius = .013, ivory = true) {
    disc(u, aft, radius * 1.19, .003, .0014, "cockpitGrip");
    disc(u, aft, radius, .008, .0054, ivory ? "cockpitMark" : "cockpitGrip", radius * .9);
    block(u, aft, radius * 550, radius * 965, .0087, .0113, ivory ? "cockpitMark" : "cockpitTrim", .0017);
    block(u, aft + radius * 340, 1.45, radius * 400, .0007, .016, ivory ? "cockpitGrip" : "cockpitMark");
    if (label) text(label, u, aft + radius * 980 + 3);
  }

  function toggle(u: number, aft: number, label: string, paddle = false) {
    disc(u, aft, .0092, .0033, .00165, "cockpitGrip");
    disc(u, aft - 1.5, .00275, .015, .0094, "cockpitMetal", .0033, -.29);
    if (paddle) block(u, aft - 3.8, 21, 4.5, .004, .0182, "cockpitMark", .0014);
    if (label) text(label, u, aft + 8.5);
  }

  function fire(u: number, label: string) {
    const aft = 529;
    block(u, aft, 73, 28, .009, .0044, "cockpitGrip", .0017);
    for (const offset of [-35, 35]) block(u + offset, aft, 4.8, 27, .011, .006,
      "cockpitRed", .001);
    for (const offset of [-13, 13]) block(u, aft + offset, 74, 3.6, .011, .006,
      "cockpitRed", .001);
    block(u, aft - 16.3, 17, 4.7, .008, .008, "cockpitRed", .0016);
    text(label, u, aft + 18, .006);
  }

  // The carrier broadens behind the two clipped wiper plates.
  const outline = [[-225, 0], [225, 0], [424, 44], [424, 607], [-424, 607], [-424, 44]];
  const carrier = new THREE.Shape(outline.map(([u, aft]) => new THREE.Vector2(
    aft * longitudinalUnit, -u * horizontalUnit,
  )));
  place(new THREE.ExtrudeGeometry(carrier, { depth: .067, bevelEnabled: false }).rotateX(Math.PI / 2),
    "cockpitTrim", 0, 0, -.076);
  for (const u of [-223, 223]) block(u, 304, 9.5, 597, .013, -.004, "cockpitHeadliner", .003);
  for (const u of [-423, 423]) block(u, 326, 7.5, 558, .013, -.004, "cockpitHeadliner", .003);

  plate(-218, 218, 557, 604);
  plate(-218, 218, 504, 555);
  fire(-130, "ENG 1");
  fire(0, "APU");
  fire(130, "ENG 2");
  for (const u of [-191, -70, 70, 191]) push(u, 540, (u === -191 || u === 70) ? "AGENT 1" : "AGENT 2", 22);
  push(-33, 509, "", 22);
  for (const u of [-192, 34, 192]) roundPush(u, 515, "TEST");
  for (const u of [-48, 48]) line(u, 506, u, 551);

  plate(-218, 218, 369, 502);
  text("HYD", -195, 484, .0059);
  pushRow(448, [[-133, "ENG 1 PUMP"], [0, "ELEC PUMP"], [129, "ENG 2 PUMP"], [180, "ELEC PUMP"]]);
  guarded(-68, 448, "RAT MAN ON");
  push(73, 468, "PTU");
  line(-207, 432, 207, 432);
  text("FUEL", -194, 416, .0059);
  push(0, 416, "X FEED");
  pushRow(384, [[-149, "1"], [-114, "2"], [-40, "CTR TK L XFR"], [0, "MODE SEL"],
    [40, "CTR TK R XFR"], [114, "1"], [149, "2"]]);
  text("L TK PUMPS", -132, 398);
  text("R TK PUMPS", 132, 398);
  const inkGreen = 0x7d9965;
  schematic([[-167, 394], [-167, 407], [-91, 407], [-91, 394]], inkGreen);
  schematic([[91, 394], [91, 407], [167, 407], [167, 394]], inkGreen);
  schematic([[-129, 407], [-129, 415], [-25, 415]], inkGreen);
  schematic([[129, 407], [129, 415], [25, 415]], inkGreen);
  schematic([[-59, 395], [-59, 402], [59, 402], [59, 395]], inkGreen);
  schematic([[-132, 461], [-132, 482], [-21, 482]], inkGreen);
  schematic([[-18, 455], [-18, 481], [58, 481]], 0x789db6);
  schematic([[86, 480], [180, 480], [180, 460]], 0xbbab62);
  schematic([[129, 480], [129, 460]], 0xbbab62);

  plate(-218, 218, 258, 366);
  text("ELEC", -198, 344, .0059);
  for (const u of [-70, 45]) {
    block(u, 342, 43, 14.5, .004, .0018, "cockpitGrip", .0015);
    block(u, 342, 36, 10.5, .002, .0041, "cockpitFace", .0007);
    text(u < 0 ? "BAT 1" : "BAT 2", u, 353);
  }
  pushRow(343, [[-25, "1"], [0, "2"], [89, "AC ESS FEED"]]);
  push(-171, 349, "COMMERCIAL", 22);
  push(-171, 325, "GALY / CAB", 22);
  push(0, 292, "BUS TIE");
  pushRow(273, [[-129, "GEN 1"], [-58, "APU GEN"], [55, "EXT PWR"], [129, "GEN 2"]]);
  for (const u of [-175, 175]) {
    push(u, 273, u < 0 ? "IDG 1" : "IDG 2");
    for (const edge of [-10.7, 10.7]) block(u + edge, 273, 2.1, 13, .004, .0061, "cockpitRed");
    for (const edge of [-6.6, 0, 6.6]) block(u, 273 + edge, 22, 1.15, .004, .0061, "cockpitRed");
  }

  schematic([[-129, 286], [-129, 324], [-103, 324]], inkGreen);
  schematic([[129, 286], [129, 324], [109, 324]], inkGreen);
  schematic([[-87, 324], [80, 324]], inkGreen);
  schematic([[-129, 301], [-15, 301]], inkGreen);
  schematic([[15, 301], [129, 301]], inkGreen);
  schematic([[-58, 285], [-58, 290], [-13, 290]], inkGreen);
  schematic([[55, 285], [55, 290], [13, 290]], inkGreen);

  plate(-218, 218, 139, 255);
  text("AIR COND", -181, 240, .0059);
  selector(-165, 219, "PACK FLOW");
  for (const [u, label] of [[-67, "COCKPIT"], [0, "FWD CABIN"], [67, "AFT CABIN"]] as const) selector(u, 219, label);
  push(166, 218, "HOT AIR");
  pushRow(189, [[-176, "PACK 1"], [176, "PACK 2"]]);
  pushRow(154, [[-127, "ENG 1 BLEED"], [127, "ENG 2 BLEED"], [0, "APU BLEED"]]);
  guarded(-64, 154, "RAM AIR", false);
  selector(64, 155, "X BLEED");
  schematic([[-67, 206], [-67, 199], [67, 199], [67, 206]], inkGreen);
  schematic([[0, 206], [0, 199]], inkGreen);
  schematic([[-158, 189], [-110, 189], [-110, 169], [-127, 169]], inkGreen);
  schematic([[158, 189], [110, 189], [110, 169], [127, 169]], inkGreen);
  schematic([[-110, 181], [110, 181]], inkGreen);
  schematic([[0, 168], [0, 181]], inkGreen);

  plate(-218, 218, 84, 136);
  text("ANTI ICE", -101, 125, .0059);
  pushRow(104, [[-185, "WING"], [-124, "ENG 1"], [-62, "ENG 2"], [0, "PROBE/WINDOW HEAT"]]);
  line(23, 86, 23, 133);
  text("CABIN PRESS", 112, 125, .0059);
  toggle(54, 104, "MAN V/S CTL");
  push(91, 104, "MODE SEL");
  selector(139, 104, "LDG ELEV", .010);
  guarded(183, 104, "DITCHING", false);

  plate(-218, 218, 4, 81);
  text("EXT LT", -126, 72, .0059);
  for (const [u, label] of [[-191, "STROBE"], [-150, "BEACON"], [-104, "WING"], [-57, "NAV / LOGO"]] as const) toggle(u, 55, label);
  toggle(-185, 22, "RWY TURN OFF");
  toggle(-139, 22, "L", true);
  toggle(-94, 22, "R", true);
  text("LAND", -117, 41);
  toggle(-49, 22, "NOSE");
  line(-23, 7, -23, 77);
  text("APU", 0, 72, .0059);
  push(0, 54, "MASTER SW");
  push(0, 22, "START");
  line(23, 7, 23, 77);
  text("INT LT", 131, 72, .0059);
  selector(47, 53, "OVHD INTEG LT", .009);
  toggle(88, 52, "ICE IND");
  toggle(129, 52, "DOME");
  toggle(176, 52, "ANN LT");
  line(27, 38, 206, 38);
  toggle(48, 21, "SEAT BELTS");
  toggle(92, 21, "NO SMOKING");
  push(135, 21);
  toggle(172, 21, "EMER EXIT LT");

  plate(-416, -229, 557, 604);
  plate(-416, -229, 428, 554);
  text("ADIRS", -319, 547, .006);
  block(-319, 537, 29, 6.4, .005, .002, "cockpitGrip", .0008);
  text("ON BAT", -319, 533, .0038);
  for (const [u, i] of [[-374, 1], [-320, 3], [-266, 2]] as const) {
    push(u, 512, `IR ${i}`);
    selector(u, 476, "");
    text("OFF  NAV  ATT", u, 491, .0034);
    push(u, 445, `ADR ${i}`);
  }
  plate(-416, -229, 398, 425);
  plate(-416, -229, 346, 395);
  text("FLT CTL", -321, 382, .0059);
  pushRow(360, [[-365, "ELAC 1"], [-320, "SEC 1"], [-275, "FAC 1"]]);
  plate(-416, -229, 302, 343);
  text("EVAC", -321, 332, .0059);
  guarded(-371, 314, "COMMAND", false);
  roundPush(-321, 313, "HORN SHUT OFF");
  toggle(-270, 313, "CAPT / PURS");
  plate(-416, -229, 251, 299);
  text("EMER ELEC PWR", -321, 287, .0058);
  guarded(-383, 265, "EMER GEN TEST", false);
  pushRow(265, [[-343, "GEN 1 LINE"], [-306, "EMER GEN"]]);
  guarded(-261, 265, "RAT MAN ON");
  plate(-416, -229, 208, 248);
  text("GPWS", -321, 236, .0059);
  for (const [u, label] of [[-384, "TERR"], [-353, "SYS"], [-322, "G/S MODE"],
    [-291, "FLAP MODE"], [-260, "LDG FLAP 3"]] as const) push(u, 220, label, 22);
  plate(-416, -229, 171, 205);
  text("RCDR", -321, 194, .0059);
  push(-375, 181, "GND CTL");
  roundPush(-321, 181, "CVR ERASE");
  roundPush(-265, 181, "CVR TEST");
  plate(-416, -229, 125, 168);
  text("OXYGEN", -321, 156, .0059);
  guarded(-370, 139, "MASK MAN ON");
  pushRow(139, [[-322, "PASSENGER"], [-267, "CREW SUPPLY"]]);
  plate(-416, -229, 81, 122);
  text("CALLS", -321, 111, .0059);
  for (const [u, label] of [[-383, "MECH"], [-339, "FWD"], [-302, "AFT"]] as const) roundPush(u, 94, label);
  guarded(-264, 94, "EMER", false);

  // Third audio control panel installation shown in the FT86 cockpit photograph.
  plate(229, 416, 504, 604);
  for (const [i, label] of ["VHF 1", "VHF 2", "VHF 3", "HF 1", "HF 2", "INT", "CAB"].entries()) {
    const u = 251 + i * 24;
    block(u, 584, 16, 9, .0045, .002, "cockpitGrip", .001);
    selector(u, 565, label, .006, false);
  }
  toggle(254, 542, "INT/RAD");
  push(293, 540, "VOICE", 16);
  push(321, 540, "RESET", 16);
  for (const [u, label] of [[253, "VOR 1"], [276, "VOR 2"], [299, "ADF 1"], [322, "ADF 2"],
    [345, "SAT 1"], [368, "SAT 2"], [391, "PA"]] as const) selector(u, 519, label, .0057, false);
  plate(229, 416, 426, 501);
  plate(229, 416, 351, 423);
  plate(229, 416, 302, 348);
  text("FLT CTL", 322, 335, .0059);
  pushRow(314, [[263, "ELAC 2"], [302, "SEC 2"], [342, "SEC 3"], [382, "FAC 2"]]);
  plate(229, 416, 236, 299);
  text("CARGO VENT", 320, 282, .0059);
  push(379, 265, "AFT ISOL VALVE");
  plate(229, 416, 179, 233);
  text("CARGO SMOKE", 321, 218, .0059);
  guarded(254, 192, "DISCH");
  push(280, 192, "FWD", 20);
  roundPush(321, 191, "TEST");
  push(361, 192, "AFT", 20);
  guarded(389, 192, "DISCH");
  plate(229, 416, 129, 176);
  text("VENTILATION", 321, 161, .0059);
  pushRow(143, [[262, "BLOWER"], [301, "EXTRACT"], [381, "CAB FANS"]]);
  plate(229, 416, 81, 126);
  text("ENG", 322, 115, .0059);
  guarded(258, 95, "MAN START 1", false);
  guarded(294, 95, "MAN START 2", false);

  // Forward wiper plates are clipped across the outer corners to clear the window arch.
  for (const sign of [-1, 1]) {
    const points = [
      panelPoint(sign * 229, 5, -.001), panelPoint(sign * 416, 46, -.001),
      panelPoint(sign * 416, 78, -.001), panelPoint(sign * 229, 78, -.001),
    ];
    const face = new THREE.BufferGeometry();
    face.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    face.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    face.setIndex(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    face.computeVertexNormals();
    face.userData.tone = "cockpitSlate";
    parts.push(face);
    screw(sign * 238, 12);
    screw(sign * 406, 70);
    selector(sign * 272, 42, "WIPER");
    roundPush(sign * 341, 53, "RAIN RPLNT");
  }

  const strokes = new THREE.BufferGeometry();
  strokes.setAttribute("position", new THREE.Float32BufferAttribute(strokePositions, 3));
  strokes.setAttribute("color", new THREE.Float32BufferAttribute(strokeColors, 3));
  strokes.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(strokePositions.length * 2 / 3), 2));
  strokes.setIndex(strokeIndices);
  strokes.computeVertexNormals();
  strokes.userData.tone = "cockpitDisplay";
  parts.push(strokes, legends.geometry());
  return parts;
}
