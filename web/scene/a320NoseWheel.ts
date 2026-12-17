import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type ProfilePoint = [r: number, z: number];
type Finish = "rubber" | "paint" | "steel" | "seal";

const wheelTones: Record<Finish, string> = {
  rubber: "gearRubber",
  paint: "detailPanel",
  steel: "detailSteel",
  seal: "detailDark",
};

// Each profile is given in tyre radii and tyre widths. The bead seat is
// nominally 15 in on the 30×8.8R15 tyre. The rest of the section is estimated
// from photos, including the three circumferential grooves visible from ahead.
const halfTyre: ProfilePoint[] = [
  [.997, .016], [1, .063], [.999, .120], [.996, .174],
  [.993, .179], [.984, .186], [.983, .196], [.990, .203], [.992, .210],
  [.986, .260], [.975, .313], [.961, .353], [.941, .395], [.917, .430],
  [.886, .461], [.850, .483], [.813, .496], [.776, .500], [.736, .492],
  [.697, .475], [.655, .448], [.621, .415], [.596, .376], [.565, .351], [.512, .315],
];
const tyreProfile: ProfilePoint[] = [
  ...halfTyre.map(([r, z]): ProfilePoint => [r, -z]).reverse(),
  [.993, -.011], [.987, -.006], [.987, .006], [.993, .011],
  ...halfTyre, [.495, .303], [.495, -.303], [.512, -.315],
];

// Painted split wheel with a flange on each face and a recessed, solid
// outboard dish. The smaller bore remains open on the axle side.
const hubProfile: ProfilePoint[] = [
  [.157, -.355], [.186, -.365], [.218, -.359], [.242, -.332], [.279, -.272],
  [.350, -.216], [.406, -.220], [.457, -.247], [.503, -.302], [.548, -.355],
  [.577, -.386], [.590, -.380], [.598, -.366], [.598, -.350], [.570, -.310],
  [.525, -.295], [.503, -.274], [.503, .274], [.525, .295], [.570, .310],
  [.598, .350], [.598, .366], [.590, .380], [.577, .386],
  [.549, .364], [.523, .335], [.503, .299], [.486, .263], [.470, .232],
  [.451, .218], [.429, .213], [.397, .212], [.359, .205], [.306, .206],
  [.262, .220], [.228, .252], [.211, .286], [.191, .309], [.157, .309],
  [.157, -.355],
];

/** A photo-based A320neo nose wheel. X aft, Y up, Z along the axle. */
export function a320NoseWheel(radius: number, width: number, center: THREE.Vector3, face: -1 | 1): THREE.BufferGeometry[] {
  const turn = (profile: ProfilePoint[]) => new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r * radius, z * width)), 64,
  ).rotateX(Math.PI / 2);
  const fitting = (x: number, y: number, z: number, top: number, bottom: number, depth: number, sides: number) =>
    new THREE.CylinderGeometry(top * radius, bottom * radius, depth * width, sides)
      .rotateX(Math.PI / 2).translate(x * radius, y * radius, z * width);
  const part = (name: string, finish: Finish, pieces: THREE.BufferGeometry[]) => {
    const geometry = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces)!;
    if (face < 0) {
      // Reflection preserves the clocking of the valve and fasteners.
      geometry.scale(1, 1, -1);
      const index = geometry.getIndex()!;
      for (let triangle = 0; triangle < index.count; triangle += 3) {
        const second = index.getX(triangle + 1);
        index.setX(triangle + 1, index.getX(triangle + 2));
        index.setX(triangle + 2, second);
      }
    }
    geometry.translate(center.x, center.y, center.z);
    geometry.name = name;
    geometry.userData.tone = wheelTones[finish];
    geometry.userData.noseFinish = finish;
    return geometry;
  };

  const paint: THREE.BufferGeometry[] = [turn(hubProfile), turn([
    [.166, .302], [.184, .304], [.193, .318], [.193, .350],
    [.185, .368], [.171, .378], [.168, .405], [.158, .424],
    [.146, .437], [.122, .447], [.077, .454], [0, .456],
  ])];
  const hardware: THREE.BufferGeometry[] = [turn([
    [.128, -.375], [.145, -.373], [.154, -.364], [.157, -.346],
    [.157, -.339], [.131, -.340], [.128, -.354], [.128, -.375],
  ])];
  const seals: THREE.BufferGeometry[] = [turn([
    [.122, -.359], [.130, -.362], [.147, -.359], [.152, -.349],
    [.146, -.339], [.122, -.339], [.122, -.359],
  ])];

  // Clocking follows the wheel in the reference photo. The split-wheel tie
  // bolts have small washers and visible studs on the outboard dish.
  for (let i = 0; i < 12; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 6;
    const x = .419 * Math.cos(angle), y = .419 * Math.sin(angle);
    hardware.push(
      fitting(x, y, .225, .029, .031, .026, 16),
      fitting(x, y, .249, .023, .024, .031, 6),
      fitting(x, y, .269, .010, .013, .021, 10),
      fitting(x, y, -.239, .025, .023, .053, 12),
    );
  }
  for (let i = 0; i < 3; i++) {
    const angle = Math.PI * .60 + i * Math.PI * 2 / 3;
    const x = .189 * Math.cos(angle), y = .189 * Math.sin(angle);
    paint.push(fitting(x, y, .323, .021, .023, .082, 16));
    hardware.push(fitting(x, y, .367, .011, .013, .021, 6));
  }

  const valveAngle = -Math.PI * 5 / 12;
  const valveX = .424 * Math.cos(valveAngle), valveY = .424 * Math.sin(valveAngle);
  hardware.push(
    fitting(valveX, valveY, .231, .022, .025, .044, 12),
    fitting(valveX, valveY, .273, .011, .013, .061, 12),
    fitting(valveX, valveY, .307, .015, .015, .030, 12),
  );
  const plugAngle = Math.PI * 11 / 12;
  const plugX = .424 * Math.cos(plugAngle), plugY = .424 * Math.sin(plugAngle);
  seals.push(fitting(plugX, plugY, .223, .019, .021, .023, 12));
  hardware.push(fitting(plugX, plugY, .244, .013, .015, .032, 6));

  return [
    part("tyre", "rubber", [turn(tyreProfile)]),
    part("wheel-hub", "paint", paint),
    part("wheel-hardware", "steel", hardware),
    part("wheel-seals", "seal", seals),
  ];
}
