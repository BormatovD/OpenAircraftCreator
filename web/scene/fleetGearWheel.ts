import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GearProfile } from "./gearBay.ts";
import { fleetBrakeDetails } from "./fleetGearDetails.ts";

type Side = -1 | 1;
type Section = [number, number];
type Geometry = THREE.BufferGeometry;
const finishes = {
  rubber: "gearRubber", alloy: "detailSteel", steel: "detailSteel",
  paint: "detailPanel", black: "detailDark", brass: "detailSteel", seal: "detailDark",
} as const;

// Reconstruct the visible wheel sections inside the existing nominal tyre
// envelope. Wheel web, fasteners and brake housings are representative.
export function fleetGearWheel(radius: number, width: number, center: THREE.Vector3, face: Side, main: boolean, profile: GearProfile) {
  const turn = (points: Section[], segments = 48) => new THREE.LatheGeometry(
    points.map(([r, z]) => new THREE.Vector2(r * radius, z * width)), segments,
  ).rotateX(Math.PI / 2);
  const fitting = (x: number, y: number, z: number, r1: number, r2: number, depth: number, sides: number) =>
    new THREE.CylinderGeometry(r1 * radius, r2 * radius, depth * width, sides)
      .rotateX(Math.PI / 2).translate(x * radius, y * radius, z * width);
  const ring = (inside: number, outside: number, from: number, to: number) =>
    turn([[inside, from], [outside, from], [outside, to], [inside, to], [inside, from]]);
  const part = (name: string, finish: keyof typeof finishes, pieces: Geometry[]) => {
    const indexed = pieces.map(g => {
      if (!g.index) g.setIndex(Array.from({ length: g.getAttribute("position").count }, (_, i) => i));
      return g;
    });
    const merged = indexed.length === 1 ? indexed[0] : mergeGeometries(indexed)!;
    if (indexed.length > 1) indexed.forEach(g => g.dispose());
    if (face < 0) {
      merged.scale(1, 1, -1);
      const ix = merged.index!;
      for (let i = 0; i < ix.count; i += 3) {
        const second = ix.getX(i + 1);
        ix.setX(i + 1, ix.getX(i + 2));
        ix.setX(i + 2, second);
      }
    }
    merged.translate(center.x, center.y, center.z);
    merged.name = name;
    merged.userData = { tone: finishes[finish], noseFinish: finish, fleetWheel: true };
    return merged;
  };

  const seat = profile === "tu214" ? (main ? 480 / 1070 : 359 / 840) : main ? .49 : .44;
  const half: Section[] = [
    [1, 0], [.997, .054], [.990, .067], [.979, .072], [.978, .083], [.993, .091],
    [.992, .138], [.988, .181], [.976, .202], [.968, .210], [.968, .225], [.982, .231],
    [.983, .246], [.975, .286], [.969, .321], [.949, .366], [.926, .407], [.879, .454],
    [.844, .482], [.797, .494], [.760, .500], [.715, .494], [.669, .482], [.617, .461],
    [.566, .424], [.518, .386], [seat + .021, .348], [seat, .301],
  ];
  const tyreProfile: Section[] = [
    ...half.slice(1).reverse().map(([r, z]): Section => [r, -z]),
    ...half, [seat - .006, .280], [seat - .006, -.280], [seat, -.301],
  ];
  const tyre = part("tyre", "rubber", [turn(tyreProfile, 80)]);
  const mouldings = part("tyre-sidewall-mouldings", "rubber", ([-1, 1] as const).flatMap(sign => {
    return [[.715, .493], [.669, .482], [.566, .424]].map(([r, z]) =>
      new THREE.TorusGeometry(radius * r, .0014 * radius, 6, 80).translate(0, 0, sign * z * width));
  }));

  const hubOuter = seat - .073;
  const capR = main ? .176 : .153;
  const holes = profile === "tu214" ? 10 : main ? 8 : 6;
  const boltCount = profile === "tu214" ? 16 : main ? 12 : 10;
  const webShape = new THREE.Shape();
  webShape.absarc(0, 0, hubOuter * radius, 0, Math.PI * 2, false);
  const bore = new THREE.Path();
  bore.absarc(0, 0, (capR - .014) * radius, 0, Math.PI * 2, true);
  webShape.holes.push(bore);
  for (let i = 0; i < holes; i++) {
    const angle = (i + .5) * 2 * Math.PI / holes;
    const orbit = (hubOuter + capR) / 2;
    const vent = new THREE.Path();
    vent.absellipse(orbit * radius * Math.cos(angle), orbit * radius * Math.sin(angle),
      (hubOuter - capR) * .32 * radius, .042 * radius, 0, Math.PI * 2, true, angle);
    webShape.holes.push(vent);
  }
  const web = new THREE.ExtrudeGeometry(webShape, { depth: .058 * width, bevelEnabled: false, curveSegments: 14 })
    .translate(0, 0, .107 * width);
  const hub = part("wheel-hub", "paint", [
    turn([[hubOuter, .125], [hubOuter, .177], [seat - .045, .232], [seat - .021, .338],
      [seat + .010, .368], [seat + .026, .355], [seat + .022, .333], [seat, .303],
      [seat - .011, .249], [seat - .018, -.253], [seat, -.303], [seat + .023, -.337],
      [seat + .025, -.355], [seat + .014, -.367], [seat - .016, -.356], [seat - .035, -.300],
      [seat - .039, -.192], [hubOuter, -.118], [hubOuter, .125]]),
    web,
  ]);
  const hardware: Geometry[] = [
    turn([[0, .135], [capR, .135], [capR, .200], [capR * .92, .235], [capR * .90, .372],
      [capR * .85, .413], [capR * .68, .439], [capR * .37, .452], [0, .452], [0, .135]]),
    ring(capR * .86, capR * 1.05, .203, .219),
    ring(seat - .019, seat + .014, .325, .337),
  ];
  for (let i = 0; i < boltCount; i++) {
    const a = i * Math.PI * 2 / boltCount;
    const x = (seat - .05) * Math.cos(a), y = (seat - .05) * Math.sin(a);
    hardware.push(fitting(x, y, .234, .018, .021, .046, 12),
      fitting(x, y, .268, .015, .016, .024, 6), fitting(x, y, .288, .008, .009, .021, 8));
  }
  const valve = fitting((seat - .071) * .84, -(seat - .071) * .54, .284, .020, .013, .155, 8);
  const parts = [tyre, mouldings, hub, part("wheel-hardware", "steel", hardware), part("wheel-valve", "brass", [valve])];
  if (main) {
    // The torque sleeve sits inside the axle bore, the piston carrier on
    // the inboard face. Stay inside the nominal wheel width at full stow.
    const carrier: Geometry[] = [ring(.165, .328, -.486, -.452), ring(.138, .173, -.482, .082)];
    for (let i = 0; i < 10; i++) {
      const angle = (i + .32) * Math.PI / 5;
      const x = .248 * Math.cos(angle), y = .248 * Math.sin(angle);
      carrier.push(fitting(x, y, -.471, .047, .040, .046, 16),
        fitting(x, y, -.492, .024, .031, .015, 8));
    }
    // A non-reflected cylindrical helper keeps the mock-up symmetric.
    const brakeRod = (a: THREE.Vector3, b: THREE.Vector3, r: number, segments = 12) => {
      const delta = b.clone().sub(a);
      return new THREE.CylinderGeometry(r, r, delta.length(), segments)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()))
        .translate(...a.clone().lerp(b, .5).toArray());
    };
    parts.push(part("wheel-brake", "black", fleetBrakeDetails(radius * .90, width, new THREE.Vector3(), 1, profile, brakeRod)),
      part("wheel-brake-hardware", "alloy", carrier));
  }
  return parts;
}
