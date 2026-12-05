import * as THREE from "three";
import { classicGauge, type ClassicGaugeKind } from "./b737ClassicGauge.ts";
import { flightDisplayGeometry } from "./flightDeckDisplay.ts";
import { deckSurface } from "./flightDeckMesh.ts";

type Panel = (y: number, z: number) => number;
type GaugeLocation = readonly [kind: ClassicGaugeKind, y: number, z: number, radius: number];

const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const face = (panel: Panel, y: number, z: number, offset = 0) => point(panel(y, z) + offset, y, z);

const main: Panel = (y, z) => 2.084 - .21 * y + .235 * Math.max(0, Math.abs(z) - .56);
const centre: Panel = (y) => 2.089 - .22 * y;
const kickPanel: Panel = (y, z) => 2.113 + .32 * (y + .100) + .235 * Math.max(0, Math.abs(z) - .56);
const shield: Panel = (y, z) => 2.154 - .16 * (y - .29) + .136 * Math.max(0, Math.abs(z) - .44);

const mcpSegments = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgecd", "abc", "abcdefg", "abfgcd"];
const mcpStrokes: Record<string, [number, number, number, number]> = {
  a: [.16, .86, .84, 1], b: [.84, .55, 1, .95], c: [.84, .05, 1, .45],
  d: [.16, 0, .84, .14], e: [0, .05, .16, .45], f: [0, .55, .16, .95], g: [.16, .43, .84, .57],
};

/** Fascia of the analog-equipped 737-300, arranged from the crew's side. */
export function b737ClassicFlightInstruments(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];

  function add(geometry: THREE.BufferGeometry, tone: string) {
    geometry.userData.tone = tone;
    parts.push(geometry);
  }

  function tile(panel: Panel, tone: string, y: number, z: number, height: number, width: number, offset = 0) {
    const bottom = y - height / 2;
    const top = y + height / 2;
    const left = z + width / 2;
    const right = z - width / 2;
    parts.push(deckSurface([face(panel, bottom, left, offset), face(panel, bottom, right, offset),
      face(panel, top, right, offset), face(panel, top, left, offset)], tone));
  }

  function knob(panel: Panel, tone: string, y: number, z: number, radius: number, depth: number, offset: number) {
    const cap = new THREE.CylinderGeometry(radius * .83, radius, depth, 12);
    cap.rotateZ(-Math.PI / 2).translate(panel(y, z) + offset + depth / 2, y, z);
    add(cap, tone);
  }

  function switchKnob(panel: Panel, y: number, z: number, radius: number, offset = .008) {
    knob(panel, "cockpitGrip", y, z, radius, .013, offset);
    tile(panel, "cockpitMark", y + radius * .37, z, radius * .58, .0016, offset + .014);
  }

  function screw(panel: Panel, y: number, z: number, offset = .007) {
    knob(panel, "cockpitGreyDark", y, z, .0029, .0015, offset);
    tile(panel, "cockpitMetal", y, z, .0005, .0030, offset + .002);
  }

  function lamp(panel: Panel, y: number, z: number, width: number, height: number, tone: string) {
    tile(panel, "cockpitFace", y, z, height + .003, width + .004, .008);
    tile(panel, tone, y, z, height, width, .010);
    tile(panel, "cockpitMark", y, z, .0015, width * .60, .011);
  }

  function dial(panel: Panel, [kind, y, z, radius]: GaugeLocation) {
    parts.push(...classicGauge((py, pz) => panel(py, pz) + .004, y, z, radius, kind));
  }

  // The return of the glareshield is broad, leaving the short MCP in the middle.
  const shieldStations = [-.925, -.86, -.60, -.43, -.35, 0, .35, .43, .60, .86, .925];
  const shieldProfile = (z: number) => {
    const sweep = Math.max(0, Math.abs(z) - .34);
    const top = .382 - .12 * sweep;
    return [
      point(1.70 + .36 * Math.abs(z), top - .052, z),
      face(shield, top, z, -.055),
      face(shield, top - .010, z, .005),
      face(shield, top - .031, z, .014),
      face(shield, top - .047, z, .006),
      face(shield, .269 - .045 * sweep, z),
      face(main, .235 - .016 * sweep, z, -.004),
    ];
  };
  const shieldTones = ["cockpitTrim", "cockpitGreyDark", "cockpitTrim", "cockpitTrim", "cockpitGreyDark", "cockpitTrim"];
  for (let i = 1; i < shieldStations.length; i++) {
    const prior = shieldProfile(shieldStations[i - 1]);
    const next = shieldProfile(shieldStations[i]);
    for (const [j, tone] of shieldTones.entries()) {
      parts.push(deckSurface([next[j + 1], prior[j + 1], prior[j], next[j]], tone));
    }
  }
  for (const side of [-1, 1]) {
    const tip = shieldProfile(side * .925);
    const rim = [tip[0], tip[2], tip[4], tip[6]] as const;
    parts.push(deckSurface(side > 0 ? [rim[3], rim[2], rim[1], rim[0]] : rim, "cockpitTrim"));
  }

  for (const side of [-1, 1]) {
    // Panel breaks follow the instrument banks, with a knee panel below each pilot.
    for (const [lo, hi] of [[.331, .560], [.560, .790], [.790, .925]]) {
      const z = side * (lo + hi) / 2;
      tile(main, "cockpitGreyDark", .066, z, .340, hi - lo);
      tile(main, "cockpitClassicPanel", .066, z, .332, hi - lo - .004, .003);
      tile(main, "cockpitGreyDark", -.104, z, .013, hi - lo, .005);
      for (const y of [-.092, .219]) for (const edge of [lo + .010, hi - .010]) {
        screw(main, y, side * edge);
      }
    }

    const kneeEnds = [.333, .560, .916];
    for (let i = 1; i < kneeEnds.length; i++) {
      const lo = kneeEnds[i - 1];
      const hi = kneeEnds[i];
      const z = side * (lo + hi) / 2;
      tile(kickPanel, "cockpitGreyDark", -.162, z, .120, hi - lo);
      tile(kickPanel, "cockpitClassicPanel", -.157, z, .099, hi - lo - .008, .003);
      tile(kickPanel, "cockpitGreyDark", -.219, z, .012, hi - lo, .004);
    }
    // The pilot banks have the same left-to-right sequence at both stations.
    const station = side * .602;
    const primary: readonly GaugeLocation[] = [
      ["airspeed", .115, station + .155, .055], ["attitude", .115, station + .012, .065],
      ["altimeter", .115, station - .161, .047], ["rmi", -.021, station + .155, .049],
      ["hsi", -.021, station + .012, .057], ["vsi", -.021, station - .161, .046],
    ];
    for (const instrument of primary) dial(main, instrument);
    for (const [, y, z, radius] of primary.slice(0, 3)) {
      tile(main, "cockpitFace", y + radius + .018, z, .013, radius * 1.21, .007);
      tile(main, "cockpitMark", y + radius + .019, z, .0017, radius * .88, .009);
    }

    // The radio-altimeter flag strip and the small display below it sit beside the ADI/HSI column.
    const flags = station - .084;
    tile(main, "cockpitGreyDark", .110, flags, .093, .032, .007);
    tile(main, "cockpitFace", .110, flags, .082, .023, .008);
    for (const [j, tone] of ["cockpitGreyLight", "cockpitGreyLight", "cockpitAmber", "cockpitRed", "cockpitGreyLight"].entries()) {
      tile(main, tone, .138 - j * .013, flags, .0021, .013, .011);
    }
    tile(main, "cockpitGreyDark", -.021, flags, .075, .063, .007);
    tile(main, "cockpitTrim", -.017, flags, .057, .050, .010);
    tile(main, "cockpitMetal", -.050, flags, .0022, .034, .012);
    for (const [j, z] of [station - .197, station - .165, station - .133].entries()) {
      lamp(main, .206, z, .023, .012, j === 1 && side > 0 ? "cockpitAmber" : "cockpitTrim");
    }
    for (const z of [.431, .462, .503, .535, .688, .749]) {
      switchKnob(kickPanel, -.158, side * z, .008);
      tile(kickPanel, "cockpitMark", -.140, side * z, .0020, .018, .008);
    }
    knob(kickPanel, "cockpitGreyLight", -.164, side * .863, .019, .008, .006);
    knob(kickPanel, "cockpitFace", -.164, side * .863, .013, .005, .012);

    // Only the warning buttons and small annunciator group interrupt the outer glareshield.
    lamp(shield, .323, side * .457, .026, .016, "cockpitRed");
    lamp(shield, .323, side * .490, .024, .016, "cockpitAmber");
    tile(shield, "cockpitFace", .321, side * .541, .027, .063, .006);
    for (const z of [.520, .536, .552, .568]) {
      tile(shield, "cockpitGreyDark", .326, side * z, .008, .011, .008);
      tile(shield, "cockpitGreyDark", .315, side * z, .008, .011, .008);
    }
  }

  dial(main, ["clock", -.024, .873, .035]);
  dial(main, ["clock", -.024, -.360, .031]);
  lamp(main, .060, .875, .023, .013, "cockpitTrim");
  lamp(main, .088, .875, .023, .013, "cockpitRed");

  // Engine indications are paired by engine; the standby bank is offset to the left.
  tile(centre, "cockpitGreyDark", .057, 0, .363, .663);
  for (const [z, width] of [[.253, .147], [.006, .338], [-.183, .033], [-.257, .113]]) {
    tile(centre, "cockpitClassicPanel", .060, z, .353, width, .003);
    for (const y of [-.105, .225]) for (const edge of [z - width / 2 + .009, z + width / 2 - .009]) {
      screw(centre, y, edge);
    }
  }
  const engines: ReadonlyArray<readonly ClassicGaugeKind[]> = [
    ["n1", "n1", "oil", "oil"],
    ["egt", "egt", "oil", "oil"],
    ["n2", "n2", "fuel", "fuel"],
    ["fuelFlow", "fuelFlow", "fuel", "fuel"],
  ];
  for (const [row, kinds] of engines.entries()) for (const [column, z] of [.130, .048, -.037, -.122].entries()) {
    dial(centre, [kinds[column], .125 - row * .064, z, column < 2 ? .0275 : .026]);
  }
  for (const z of [.130, .048, -.037, -.122]) {
    tile(centre, "cockpitFace", .177, z, .020, .054, .007);
    tile(centre, "cockpitMark", .176, z, .0017, .036, .010);
  }
  for (const instrument of [
    ["attitude", .103, .246, .040], ["altimeter", -.014, .245, .030],
    ["airspeed", -.069, .250, .024], ["flaps", .139, -.218, .022],
    ["oil", -.076, -.299, .021],
  ] satisfies GaugeLocation[]) dial(centre, instrument);
  for (const z of [.221, .253, .285]) lamp(centre, .174, z, .018, .009, "cockpitTrim");
  tile(centre, "cockpitMark", .194, .249, .0041, .078, .007);

  // The landing-gear lever is outside the engine gauges at the first officer's side of the stack.
  tile(centre, "cockpitGreyDark", .033, -.249, .160, .041, .007);
  tile(centre, "cockpitFace", .040, -.249, .117, .018, .011);
  for (const [y, z] of [[.175, -.267], [.156, -.252], [.156, -.282]]) {
    lamp(centre, y, z, .013, .008, "cockpitGreen");
  }
  knob(centre, "cockpitMetal", -.007, -.249, .006, .032, .009);
  knob(centre, "cockpitGreyLight", -.007, -.249, .014, .013, .039);

  // Continuation of the central panel to the flight-management control stand.
  parts.push(deckSurface([
    face(centre, -.235, .187), face(centre, -.235, -.187),
    face(centre, -.121, -.331), face(centre, -.121, .331),
  ], "cockpitGreyDark"));
  tile(centre, "cockpitClassicPanel", -.155, 0, .054, .403, .004);
  tile(centre, "cockpitTrim", -.214, 0, .037, .342, .005);
  for (const z of [-.151, -.112, -.076, .076, .112, .151]) {
    switchKnob(centre, -.155, z, .007);
    tile(centre, "cockpitMark", -.136, z, .0017, .019, .008);
  }

  // The MCP's seven-segment windows occupy only the center of the visor.
  tile(shield, "cockpitTrim", .308, 0, .101, .723, .008);
  tile(shield, "cockpitGrey", .307, 0, .090, .700, .012);
  for (const [z, value] of [[.294, "244"], [.162, "152"], [.040, "244"], [-.074, "6000"], [-.199, "0000"], [-.294, "244"]] as const) {
    const width = value.length === 4 ? .057 : .043;
    tile(shield, "cockpitFace", .321, z, .017, width + .006, .016);
    parts.push(flightDisplayGeometry(shield, .321, z, .015, width, ({ rect }) => {
      rect(0, 0, 1, 1, 0x211d17);
      const step = .77 / value.length;
      for (const [i, digit] of Array.from(value).entries()) for (const stroke of mcpSegments[Number(digit)]) {
        const [left, bottom, right, top] = mcpStrokes[stroke];
        rect(.126 + (i + left * .72) * step, .23 + bottom * .54,
          .126 + (i + right * .72) * step, .23 + top * .54, 0xdda96b);
      }
    }, .009));
    tile(shield, "cockpitMark", .337, z, .0018, width * .84, .016);
    switchKnob(shield, .289, z, .009, .017);
  }
  for (const z of [.334, .251, .221, .105, .080, -.013, -.130, -.159, -.242, -.332]) {
    lamp(shield, .295, z, .015, .011, "cockpitTrim");
  }
  for (const side of [-1, 1]) for (const y of [.271, .343]) screw(shield, y, side * .343, .017);

  return parts;
}
