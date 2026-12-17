import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type ProfilePoint = [r: number, z: number];
type Finish = "rubber" | "paint" | "steel" | "black" | "alloy";

const tones: Record<Finish, string> = {
  rubber: "gearRubber", paint: "detailPanel", steel: "detailSteel", black: "detailDark", alloy: "detailSteel",
};

// Normalised to the radius and section width of the nominal 46×17R20 tyre.
// The 20-inch bead seat gives 20/46 of the overall radius. Shoulder shape
// and groove dimensions are estimates for the representative radial tyre.
const beadSeat = 20 / 46;
const halfTyre: ProfilePoint[] = [
  [1, 0], [.999, .057], [.995, .067], [.985, .072], [.984, .087], [.994, .095],
  [.998, .108], [.995, .156], [.987, .203], [.983, .217], [.972, .223],
  [.970, .238], [.979, .247], [.980, .258], [.967, .303], [.949, .353],
  [.926, .397], [.897, .434], [.859, .466], [.817, .488], [.770, .500],
  [.713, .494], [.658, .471], [.596, .438], [.531, .398], [.475, .359],
  [beadSeat, .322],
];
const tyreProfile: ProfilePoint[] = [
  ...halfTyre.slice(1).map(([r, z]): ProfilePoint => [r, -z]).reverse(),
  ...halfTyre, [.423, .302], [.423, -.302], [beadSeat, -.322],
];

// Both wheel halves seat on the bore of the tyre. The outer half tapers
// inward from its flange to the tie-bolt circle and the ventilated web.
const inboardHalf: ProfilePoint[] = [
  [.381, -.302], [.401, -.357], [.434, -.389], [.459, -.389], [.467, -.377],
  [.465, -.358], [.448, -.334], [beadSeat, -.300], [.431, -.278], [.431, -.025],
  [.420, -.025], [.420, -.040], [.400, -.047], [.400, -.232], [.381, -.302],
];
const outboardHalf: ProfilePoint[] = [
  [.400, -.024], [.420, -.024], [.420, -.012], [.431, -.012], [.431, .278],
  [beadSeat, .300], [.448, .334], [.465, .358], [.467, .377], [.459, .389],
  [.440, .389], [.421, .355], [.401, .308], [.386, .247], [.370, .201],
  [.344, .170], [.326, .166], [.326, .095], [.352, .083], [.379, .055],
  [.400, -.024],
];
const axleCap: ProfilePoint[] = [
  [.121, .095], [.168, .095], [.174, .128], [.174, .224], [.161, .261],
  [.154, .309], [.153, .389], [.146, .420], [.126, .442], [.092, .452],
  [.046, .457], [0, .457], [0, .095], [.121, .095],
];

// The web's ventilation openings go through the casting. The screen behind
// them is set further inboard to leave depth when seen from the wheel face.
const ventRadius = .259;
const ventCount = 8;
const firstVent = Math.PI / 8;

function ventilatedWeb(radius: number, width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, .338 * radius, 0, 2 * Math.PI, false);
  const bore = new THREE.Path();
  bore.absarc(0, 0, .166 * radius, 0, 2 * Math.PI, true);
  shape.holes.push(bore);

  for (let i = 0; i < ventCount; i++) {
    const angle = firstVent + i * 2 * Math.PI / ventCount;
    const vent = new THREE.Path();
    vent.absellipse(
      ventRadius * radius * Math.cos(angle), ventRadius * radius * Math.sin(angle),
      .041 * radius, .053 * radius, 0, 2 * Math.PI, true, angle,
    );
    shape.holes.push(vent);
  }

  const web = new THREE.ExtrudeGeometry(shape, {
    depth: .067 * width, bevelEnabled: false, curveSegments: 16,
  }).translate(0, 0, .100 * width);
  web.setIndex(Array.from({ length: web.getAttribute("position").count }, (_, index) => index));
  return web;
}

/** A320neo main wheel and installed carbon brake. X aft, Y up, Z along the axle. */
export function a320MainWheel(radius: number, width: number, center: THREE.Vector3, face: -1 | 1): THREE.BufferGeometry[] {
  const turn = (profile: ProfilePoint[], segments = 64) => new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r * radius, z * width)), segments,
  ).rotateX(Math.PI / 2);
  const fitting = (x: number, y: number, z: number, top: number, bottom: number, depth: number, sides: number) =>
    new THREE.CylinderGeometry(top * radius, bottom * radius, depth * width, sides)
      .rotateX(Math.PI / 2).translate(x * radius, y * radius, z * width);
  const ring = (inside: number, outside: number, from: number, to: number) =>
    turn([[inside, from], [outside, from], [outside, to], [inside, to], [inside, from]], 48);
  const part = (name: string, finish: Finish, pieces: THREE.BufferGeometry[]) => {
    const geometry = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces)!;
    if (face < 0) {
      geometry.scale(1, 1, -1);
      const index = geometry.getIndex()!;
      for (let i = 0; i < index.count; i += 3) {
        const second = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, second);
      }
    }
    geometry.translate(center.x, center.y, center.z);
    geometry.name = name;
    geometry.userData.tone = tones[finish];
    geometry.userData.noseFinish = finish;
    return geometry;
  };

  const wheel = [turn(inboardHalf), turn(outboardHalf), ventilatedWeb(radius, width), turn(axleCap)];
  const wheelHardware: THREE.BufferGeometry[] = [
    ring(.121, .148, -.425, .120),
    ring(.143, .166, .330, .356),
  ];
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    const x = .365 * Math.cos(angle), y = .365 * Math.sin(angle);
    wheelHardware.push(
      fitting(x, y, .197, .020, .022, .025, 12),
      fitting(x, y, .221, .016, .018, .035, 6),
      fitting(x, y, .247, .008, .010, .025, 10),
    );
  }
  const valveAngle = -.8;
  const valveX = .380 * Math.cos(valveAngle), valveY = .380 * Math.sin(valveAngle);
  wheelHardware.push(
    fitting(valveX, valveY, .241, .019, .025, .060, 12),
    fitting(valveX, valveY, .292, .012, .012, .055, 12),
    fitting(valveX, valveY, .325, .013, .013, .025, 10),
  );

  // Carbon heat pack and recessed ventilation screen. The stack is mounted
  // on the torque tube with alternating rotor and stator outside diameters.
  const carbon = [ring(.149, .349, -.056, -.038)];
  for (let i = 0; i < 11; i++) {
    const z = -.051 - i * .046;
    const outer=i%2===0 ? .352 : .323;
    const disc=turn([[.151,z-.046],[outer,z-.046],[outer,z],
      [.151,z],[.151,z-.046]],96);
    if(i%2===0) {
      // Shallow keyways on the perimeter of each rotor. Clocking and
      // count are illustrative, shared across the full heat pack.
      const pos=disc.getAttribute("position");
      for(let j=0;j<pos.count;j++) {
        const x=pos.getX(j), y=pos.getY(j);
        if(Math.hypot(x,y)>.34*radius && Math.cos(12*Math.atan2(y,x))>.70)
          pos.setXY(j,x*.946,y*.946);
      }
      disc.computeVertexNormals();
    }
    carbon.push(disc);
  }

  // The wheel's brake sits on the gap side. The stepped mount spans the
  // gap back to the axle, while the piston housing remains inside the rim.
  const brakeHardware: THREE.BufferGeometry[] = [
    ring(.122,.152,-.538,-.041),
    turn([
      [.121, -.764], [.141, -.764], [.154, -.749], [.154, -.696],
      [.181, -.660], [.205, -.617], [.212, -.577], [.203, -.527],
      [.160, -.485], [.160, -.069], [.138, -.051], [.121, -.051],
      [.121, -.764],
    ]),
    turn([
      [.201, -.598], [.254, -.605], [.300, -.592], [.323, -.564],
      [.327, -.524], [.318, -.507], [.255, -.502], [.201, -.520], [.201, -.598],
    ]),
  ];

  // The Safran reference shows a multi-piston carrier and inlet fittings.
  // Piston clocking and port positions are representative of that layout.
  for (let i = 0; i < 10; i++) {
    const angle = .123 + i * 2 * Math.PI / 10;
    const x = .271 * Math.cos(angle), y = .271 * Math.sin(angle);
    brakeHardware.push(
      fitting(x, y, -.603, .045, .044, .111, 20),
      fitting(x, y, -.657, .030, .034, .032, 16),
      fitting(x, y, -.677, .018, .022, .014, 6),
      fitting(x, y, -.687, .010, .010, .010, 10),
    );
  }
  for (const d of [.236,.303]) {
    brakeHardware.push(new THREE.TorusGeometry(radius*d,.0045,8,80).translate(0,0,-.609*width));
  }
  for (const [x, y] of [[-.054, .269], [.054, .269]]) {
    brakeHardware.push(
      fitting(x, y, -.628, .027, .028, .084, 6),
      fitting(x, y, -.684, .016, .021, .054, 12),
    );
  }

  return [
    part("tyre", "rubber", [turn(tyreProfile, 96)]),
    part("wheel-hub", "paint", wheel),
    part("wheel-hardware", "steel", wheelHardware),
    part("wheel-brake", "black", carbon),
    part("wheel-brake-hardware", "alloy", brakeHardware),
  ];
}
