import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ReverserMotion } from "./reverser757.ts";
import type { NacelleSegment } from "./shapes.ts";

const supported = new Set(["cfm3b2", "cfm5b", "leap1a", "leap1b", "rb211", "pw2037"]);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const axial = v(1, 0, 0), up = v(0, 1, 0);
const { lerp } = THREE.MathUtils;
type Geometry = THREE.BufferGeometry;
type Point = THREE.Vector3;
type Finish = "steel" | "alloy" | "dark";
const polar = (p: Point) => Math.atan2(p.z, p.y);
const radial = (p: Point) => Math.hypot(p.y, p.z);
const angleDistance = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function cylinder(a: Point, b: Point, radius: number, sides = 12) {
  const d = b.clone().sub(a);
  return new THREE.CylinderGeometry(radius, radius, d.length(), sides)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()))
    .translate(...a.clone().lerp(b, .5).toArray());
}

function plate(a: Point, b: Point, width: number, depth: number) {
  const d = b.clone().sub(a);
  const mid = a.clone().lerp(b, .5);
  const radial = v(0, mid.y, mid.z).normalize();
  const along = d.clone().normalize();
  const cross = radial.clone().cross(along).normalize();
  const normal = along.clone().cross(cross).normalize();
  return new THREE.BoxGeometry(d.length(), width, depth)
    .applyMatrix4(new THREE.Matrix4().makeBasis(along, cross, normal).setPosition(mid));
}

function surfacePoints(g: Geometry) {
  const p = g.getAttribute("position");
  return Array.from({ length: p.count }, (_, i) => v(0, 0, 0).fromBufferAttribute(p, i));
}

function shiftedRadial(p: Point, depth: number) {
  return p.clone().addScaledVector(v(0, p.y, p.z).normalize(), depth);
}

// Sample the parent mesh itself: this preserves the flattened Classic cowl,
// both 757 sections and the actual LEAP chevron sleeve envelope.
function sample(points: Point[], x: number, angle: number, kr: number, inner: boolean) {
  let best = points[0], score = Infinity;
  for (const p of points) {
    const next = Math.abs(p.x - x) + angleDistance(polar(p), angle) * kr * 1.8 + (inner ? 1 : -1) * radial(p) * .10;
    if (next < score) { best = p; score = next; }
  }
  return best;
}

/** Add local fittings to the existing schematic mechanisms. Existing meshes,
 * strokes and vane or door counts remain the source of assembly geometry.
 * Metal section dimensions and individual fastener clocking are fitted. */
export function reverserDetails(style: string, segments: NacelleSegment[], kx: number, kr: number): NacelleSegment[] {
  const details: NacelleSegment[] = [];
  if (!supported.has(style) || kx <= 0 || kr <= 0) return details;
  const pivoting = style === "cfm5b";
  for (const { id, geometry } of segments) {
    const motion = geometry.userData.reverserMotion as ReverserMotion | undefined;
    if (id !== "reverser" || !motion) continue;
    const receivesDetails = ["blocker", "cascade", "sleeve"].includes(motion.role)
      || (pivoting && motion.role === "frame");
    if (!receivesDetails) continue;
    const points = surfacePoints(geometry);
    if (!points.length) continue;
    const bounds = new THREE.Box3().setFromPoints(points), low = bounds.min.x, high = bounds.max.x, length = high - low;
    const byFinish: Record<Finish, Geometry[]> = { alloy: [], steel: [], dark: [] };
    const station = (x: number, angle: number, inward = true) => sample(points, x, angle, kr, inward);
    const addFastener = (on: Point, size: number, depth: number, outer = true) => {
      const start = shiftedRadial(on, (outer ? 1 : -1) * depth * kr);
      const end = shiftedRadial(start, (outer ? 1 : -1) * .0035 * kr);
      byFinish.steel.push(cylinder(start, end, size * kr, 6));
    };
    if (motion.role === "blocker") {
      const pivot = v(...motion.pivot), tangent = v(...motion.axis).normalize();
      const direction = pivoting ? -1 : 1;
      const theta = polar(pivot);
      const endExtent = pivoting ? pivot.x - low : high - pivot.x;
      // Back-face hinge reinforcement. The small envelope does not lengthen
      // the blocker edge or add a closing wall across the bypass opening.
      const surface = station(pivot.x, theta, pivoting);
      const root = shiftedRadial(pivot, direction * (Math.abs(radial(surface) - radial(pivot)) + .005 * kr));
      const body = root.clone().addScaledVector(axial, (pivoting ? -1 : 1) * Math.min(endExtent * .55, .14 * kx));
      const separation = (pivoting ? .078 : .029) * kr;
      for (const sign of [-1, 1]) {
        const a = root.clone().addScaledVector(tangent, sign * separation);
        const b = body.clone().addScaledVector(tangent, sign * separation * .78);
        byFinish.alloy.push(plate(a, b, (pivoting ? .037 : .020) * kr, .007 * kr));
        byFinish.steel.push(cylinder(a.clone().addScaledVector(tangent, -.011 * kr),
          a.clone().addScaledVector(tangent, .011 * kr), (pivoting ? .016 : .010) * kr));
        addFastener(b, pivoting ? .008 : .005, .004, !pivoting);
      }
      if (pivoting) {
        // CFM56-5B: the pivot door carries an upstream latch striker.
        const end = station(low + length * .09, theta);
        const latch = shiftedRadial(end, -.008 * kr);
        byFinish.dark.push(plate(latch, latch.clone().addScaledVector(axial, .052 * kx), .065 * kr, .010 * kr));
        addFastener(latch, .008, .004, false);
      }
    } else if (motion.role === "frame") {
      // Fixed longitudinal beams between the four 5B doors carry their
      // bosses and end plates. Keep these out of the open door sectors.
      const average = points.reduce((sum, p) => sum.add(v(0, p.y, p.z)), v(0, 0, 0));
      const center = polar(average);
      for (const sign of [-1, 1]) {
        const angle = center + sign * .135;
        const stationX = low + length * .56;
        const seat = shiftedRadial(station(stationX, angle), -.006 * kr);
        const a = seat.clone().addScaledVector(axial, -.036 * kx);
        const b = seat.clone().addScaledVector(axial, .036 * kx);
        byFinish.alloy.push(plate(a, b, .053 * kr, .009 * kr));
        addFastener(a.clone().lerp(b, .23), .007, .005, false);
        addFastener(a.clone().lerp(b, .77), .007, .005, false);
      }
    } else {
      const buckets = new Map<number, Point[]>();
      for (const p of points) {
        const theta = polar(p);
        if (Math.abs(theta) < .48 || Math.abs(theta) > 2.98) continue;
        const key = Math.floor(theta / (motion.role === "cascade" ? .33 : .52));
        const values = buckets.get(key);
        if (values) values.push(p);
        else buckets.set(key, [p]);
      }
      for (const bank of buckets.values()) {
        const center = bank.reduce((s, p) => s + polar(p), 0) / bank.length;
        if (motion.role === "cascade") {
          // Narrow outer-frame straps. Each spans the cascade axially,
          // leaving the open discharge passages between its neighbours.
          const a = shiftedRadial(station(low + length * .08, center, false), -.010 * kr);
          const b = shiftedRadial(station(high - length * .08, center, false), -.010 * kr);
          if (a.distanceTo(b) < .035 * kx) continue;
          byFinish.alloy.push(plate(a, b, .021 * kr, .009 * kr));
          addFastener(a, .007, .001);
          addFastener(b, .007, .001);
        } else {
          // Sleeve lead-edge wear pads stay on the physical sleeve during
          // translation. The axial runners emerge as the sleeve moves aft.
          const edge = station(low, center);
          const a = shiftedRadial(edge, .003 * kr);
          const b = a.clone().addScaledVector(axial, Math.min(.110 * kx, length * .11));
          byFinish.dark.push(plate(a, b, .042 * kr, .005 * kr));
          addFastener(a.clone().lerp(b, .32), .006, .002, false);
          addFastener(a.clone().lerp(b, .75), .006, .002, false);
        }
      }
    }
    for (const [finish, pieces] of Object.entries(byFinish)) {
      if (!pieces.length) continue;
      const g = mergeGeometries(pieces)!;
      pieces.forEach(part => part.dispose());
      g.name = geometry.name + "-detail-" + finish;
      g.userData = { apuFinish: finish, tone: "detailSteel", reverserMotion: motion,
        reverserDetail: true, reverserDetailParent: geometry.name };
      details.push({ id: "reverser", geometry: g });
    }
  }
  return details;
}
