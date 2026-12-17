import { type Object3D, Vector3 } from "three";

export interface HighLiftHinge {
  kind: "flap" | "slat" | "krueger" | "spoiler";
  pivot: Vector3;
  axis: Vector3;
  angle: number;
  slide: Vector3;
  neo?: boolean;
}

// EASA.A.064, A320 including LEAP-1A. Fractions are inspection stops, not
// a timing model. CONF 1 and 1+F are alternative states of the same lever.
export const neoConfigurations = [
  ["0", 0, 0, 0, 0], ["1", .25, 18, 0, 0], ["1+F", .45, 18, 10, .45],
  ["2", .60, 22, 15, .62], ["3", .75, 22, 20, .76], ["FULL", 1, 27, 40, 1],
] as const;

export function neoSetting(f: number, column: 2 | 3 | 4) {
  for (let i=1;i<neoConfigurations.length;i++) {
    const a=neoConfigurations[i-1], b=neoConfigurations[i];
    if (f<=b[1]) return a[column]+(b[column]-a[column])*Math.max(0,(f-a[1])/(b[1]-a[1]));
  }
  return neoConfigurations[neoConfigurations.length-1][column];
}

// The rear lip must first clear the D-nose. The same locus generates the
// inverse sweep of a fixed guide in the slat's local coordinate frame.
export function slatTravel(out: Vector3, slide: Vector3, fraction: number) {
  return out.set(slide.x * fraction, slide.y * fraction * fraction, slide.z * fraction);
}

const slatShift = new Vector3();
const rotatedPivot = new Vector3();

/** The caller resets position to the assembled/exploded datum before posing a panel. */
export function applyHighLiftHinge(mesh: Object3D, h: HighLiftHinge, extension: number): void {
  const f = Math.max(0, Math.min(1, extension));
  let turn = Math.sqrt(f);
  let travel = turn;
  if (h.neo && h.kind === "slat") {
    turn = travel = neoSetting(f,2)/27;
  } else if (h.neo && h.kind === "flap") {
    turn = neoSetting(f,3)/40;
    travel = neoSetting(f,4);
  } else if (h.kind === "krueger") {
    // A two-position device already fully extended in our takeoff configuration.
    turn = Math.min(1, f / .45);
  } else if (h.kind === "flap") {
    turn = f ** 1.6;
    travel = f ** .6;
  } else if (h.kind === "spoiler") {
    turn = f;
  }
  mesh.quaternion.setFromAxisAngle(h.axis, h.angle * turn);
  rotatedPivot.copy(h.pivot).applyQuaternion(mesh.quaternion);
  mesh.position.add(h.pivot).sub(rotatedPivot);
  if (h.neo && h.kind === "slat") mesh.position.add(slatTravel(slatShift, h.slide, travel));
  else mesh.position.addScaledVector(h.slide, travel);
}
