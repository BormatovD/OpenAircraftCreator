import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type ApuTone = "detailSteel" | "detailDark" | "detailPanel";
export type AddApuHardware = (g: THREE.BufferGeometry, name: string, role: string, tone?: ApuTone) => void;

export const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function axle(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, sides = 24) {
  const delta = b.clone().sub(a);
  const mid = a.clone().lerp(b, .5);
  return new THREE.CylinderGeometry(r1, r0, delta.length(), sides)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), delta.normalize()))
    .translate(mid.x, mid.y, mid.z);
}

export function roundedCase(x: number, y: number, z: number, w: number, h: number, d: number, radius = .025) {
  return new RoundedBoxGeometry(w, h, d, 2, radius).translate(x, y, z);
}

export function batch(parts: THREE.BufferGeometry[]) {
  const inputs = parts.map(g => {
    g.clearGroups();
    if (g.index) {
      const converted = g.toNonIndexed();
      g.dispose();
      return converted;
    }
    return g;
  });
  const result = mergeGeometries(inputs);
  inputs.forEach(g=>g.dispose());
  // The merged geometry owns its buffers. Callers must supply the standard
  // position, normal and UV attributes emitted by the primitives here.
  if (!result) throw new Error("Cannot merge APU fittings");
  return result;
}

export function bentLine(points: THREE.Vector3[], radius: number) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, "centripetal"), 24, radius, 10, false);
}

export function generatorAssembly(
  add: AddApuHardware, x0: number, x1: number, y: number, z: number, r: number,
  finish: "axial-fins" | "smooth" | "banded" | "tau",
) {
  const at = (u: number) => vec(THREE.MathUtils.lerp(x0, x1, u), y, z);
  add(axle(at(.08), at(.87), r * .93, r), "generator", "generator", "detailPanel");
  add(batch([axle(at(0), at(.14), r * .61, r * .98), axle(at(.84), at(1), r, r * .72)]),
    "generator-end-bells", "generator-end-bells");
  const fittings: THREE.BufferGeometry[] = [];
  for (const u of [.13, .83]) {
    fittings.push(axle(at(u-.025), at(u+.025), r*1.065));
    for (let i=0;i<8;i++) {
      const angle=i*Math.PI/4;
      const offset=vec(0,r*Math.sin(angle),r*Math.cos(angle));
      fittings.push(axle(at(u-.03).add(offset), at(u+.03).add(offset), .0055, .0055, 6));
    }
  }
  add(batch(fittings), "generator-mount-collars", "generator-mount-collars");
  const length=x1-x0;
  if (finish==="axial-fins"||finish==="tau") {
    const n=finish==="tau"?12:18;
    const ribs=Array.from({length:n},(_,i)=>
      roundedCase(x0+length*.48,r*.99,0,length*.60,r*.16,.008,.003)
        .rotateX(i*2*Math.PI/n).translate(0,y,z));
    add(batch(ribs), "generator-fins", "generator-fins");
  } else if (finish==="banded") {
    add(batch([.29,.43,.57,.71].map(u=>axle(at(u-.012),at(u+.012),r*1.025))),
      "generator-band-rings","generator-band-rings");
  }
  add(roundedCase(x0+length*.35,y+r*.88,z+r*.39,length*.33,.079,r*.70,.011),
    "generator-terminal-block","generator-terminal-block","detailDark");
  add(batch([-.022,0,.022].map(dz=>bentLine([
    vec(x0+length*.25,y+r*1.11,z+r*.40+dz),vec(x0+length*.12,y+r*1.09,z+r*.68+dz),
    vec(x0+length*.34,y+r*.91,z+r*.90+dz),
  ],.0045))),"generator-terminal-leads","generator-terminal-leads","detailDark");
}

export function mountAssembly(add: AddApuHardware, name: string, lug: THREE.Vector3, foot: THREE.Vector3, heavy: boolean) {
  const between = (t: number) => lug.clone().lerp(foot, t);
  const r = heavy ? .031 : .023;
  const body = axle(between(.14), between(.86), r * .68);
  const joints = [.08,.92].map(t=>new THREE.SphereGeometry(r,16,10).translate(...between(t).toArray()));
  add(batch([body,...joints]),name,"mount");
  add(batch([axle(between(.70),between(.88),r*1.36),axle(between(.76),between(.91),r*.78)]),
    name+"-isolator","mount-isolator","detailDark");
  add(batch([roundedCase(foot.x,foot.y,foot.z,.137,.040,.092,.008),
    roundedCase(lug.x,lug.y,lug.z,.079,.065,.053,.008)]),
    name+"-clevis","mount-clevis","detailPanel");
}

type Hinge = { pivot: THREE.Vector3; axis: THREE.Vector3; angle: number };

export function inletActuator(
  add: AddApuHardware, hinge: Hinge, base: THREE.Vector3, tip: THREE.Vector3, name: string,
) {
  const axis = tip.clone().sub(base).normalize();
  const gap = base.distanceTo(tip);
  const body = axle(base, base.clone().addScaledVector(axis,gap*.83), .020);
  const rod = axle(tip.clone().addScaledVector(axis,-gap*.73), tip, .009);
  for (const [part, isRod] of [[body,false],[rod,true]] as const) {
    part.userData.apuLink={hinge,base,tip,rod:isRod};
    add(part,name+(isRod?"-rod":"-body"),"intake-actuator",isRod?"detailSteel":"detailDark");
  }
}
