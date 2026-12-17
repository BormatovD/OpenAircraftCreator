import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cascadeReverser, nacellePart, nacelleShell, type Profile } from "./fleetEngine.ts";
import type { NacelleSegment } from "./shapes.ts";
import type { ReverserMotion } from "./reverser757.ts";

const reverserOuter: Profile = [[2.55,1.08],[3.20,.99],[4.10,.84]];

export function ps90Reverser(kx: number, kr: number) {
  const parts = cascadeReverser("ps90a",reverserOuter,kx,kr,
    {travel:.42,hingeRadius:.738,doorDepth:.232,doors:18,banks:6,topGap:.42,splitBanks:true,splitBlockers:true});
  const motion = parts.find(p => p.geometry.userData.reverserMotion.role === "sleeve")!.geometry.userData.reverserMotion;
  const panels = parts.filter(p => {
    if (p.geometry.userData.reverserMotion.role !== "sleeve" && !p.geometry.name.endsWith("frame-1")) return true;
    p.geometry.dispose();
    return false;
  });
  function cover(profile: Profile, a: number, b: number, name: string) {
    const inner = [...profile].reverse().map(([x,r]) => [x,r-.042] as const);
    const g = nacelleShell([...profile,...inner,profile[0]],kx,kr,a,b-a);
    g.userData.reverserMotion = motion;
    panels.push(nacellePart("reverser",g,"ps90a-moving-fairing-"+name));
  }
  for (const [i,[a,b]] of [[.42,Math.PI-.055],[Math.PI+.055,2*Math.PI-.42]].entries()) {
    cover([reverserOuter[0],[3.194,.991]],a,b,"forward-"+i);
    cover([[3.206,.989],reverserOuter[2]],a,b,"aft-"+i);
  }
  cover(reverserOuter,Math.PI-.054,Math.PI+.054,"lower");
  detailReverser(panels, kx, kr, motion.slide[0]);
  return panels;
}

/** PS-90A RTE 072.80, sheets 1–4. The component counts follow this
 * description. Clocking, dimensions and link trajectories fit the scene. */
function detailReverser(parts: NacelleSegment[], kx: number, kr: number, travel: number) {
  function merge(geometries: THREE.BufferGeometry[]) {
    const geometry = mergeGeometries(geometries)!;
    for (const piece of geometries) piece.dispose();
    return geometry;
  }
  function detail(geometries: THREE.BufferGeometry[], name: string, finish: string, count: number, slide = 0,
    hinge?: ReverserMotion) {
    const geometry = merge(geometries);
    geometry.userData.ps90ReverserPart = name;
    geometry.userData.apuFinish = finish;
    geometry.userData.componentCount = count;
    geometry.userData.reverserMotion = {
      style: "ps90a", role: "frame", pivot: hinge?.pivot ?? [0, 0, 0],
      axis: hinge?.axis ?? [1, 0, 0], angleRad: hinge?.angleRad ?? 0, slide: [slide, 0, 0],
    } satisfies ReverserMotion;
    parts.push(nacellePart("reverser", geometry, "ps90a-reverser-" + name, "detailSteel"));
  }
  const axial = (a: number, b: number, radius: number, radial: number, angle: number, segments = 20) =>
    new THREE.CylinderGeometry(radius * kr, radius * kr, (b - a) * kx, segments)
      .rotateZ(-Math.PI / 2).translate((a + b) * kx / 2, radial * kr, 0).rotateX(angle);
  const channel = (a: number, b: number, h: number, w: number, radial: number, angle: number, z = 0) =>
    new THREE.BoxGeometry((b - a) * kx, h * kr, w * kr)
      .translate((a + b) * kx / 2, radial * kr, z * kr).rotateX(angle);
  const radial = (x: number, r: number, a: number) => new THREE.Vector3(x * kx, r * kr * Math.cos(a), r * kr * Math.sin(a));

  const guides: THREE.BufferGeometry[] = [], carriages: THREE.BufferGeometry[] = [], rollers: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const angle = (i + .3) * Math.PI / 6;
    guides.push(channel(2.42, 3.62, .030, .076, .846, angle));
    for (const side of [-1, 1]) guides.push(channel(2.42, 3.62, .027, .015, .863, angle, side * .031));
    for (const x of i % 3 === 0 ? [2.61, 2.91] : [2.76]) {
      carriages.push(channel(x - .050, x + .050, .026, .063, .880, angle));
      for (const side of [-1, 1]) {
        const wheel = new THREE.CylinderGeometry(.017 * kr, .017 * kr, .012 * kr, 14)
          .rotateX(Math.PI / 2).translate(x * kx, .867 * kr, side * .031 * kr).rotateX(angle);
        rollers.push(wheel);
      }
    }
  }
  detail(guides, "guide-rails", "iron", 12);
  detail(carriages, "carriages", "steel", 16, travel);
  detail(rollers, "carriage-rollers", "dark", 32, travel);
  const barrels: THREE.BufferGeometry[] = [], rods: THREE.BufferGeometry[] = [], unions: THREE.BufferGeometry[] = [];
  for (const angle of [-.21, 2.01, 4.27]) {
    const r = .827;
    barrels.push(axial(2.30, 2.98, .040, r, angle), axial(2.30, 2.39, .050, r, angle),
      axial(2.92, 3.00, .050, r, angle));
    rods.push(axial(2.46, 3.12, .019, r, angle), axial(3.10, 3.19, .035, r, angle));
    unions.push(channel(2.42, 2.48, .045, .046, r + .042, angle),
      channel(2.62, 2.67, .044, .044, r + .041, angle));
  }
  detail(barrels, "hydraulic-barrels", "iron", 3);
  detail(rods, "hydraulic-rods", "steel", 3, travel);
  detail(unions, "hydraulic-unions", "brass", 3);

  // Rails terminate on stationary hoops. The pistons drive a separate
  // annular carrier, which translates with the external sleeve.
  const hoop = (x:number, inner:number, outer:number, width:number) =>
    nacelleShell([[x,inner],[x,outer],[x+width,outer],[x+width,inner],[x,inner]],kx,kr);
  detail([hoop(2.411,.792,.914,.026),hoop(3.616,.816,.872,.021)],"rail-end-rings","alloy",2);
  detail([hoop(3.164,.79,.825,.021)],"actuator-carrier","steel",1,travel);
  detail([hoop(2.545,.723,.772,.028)],"blocker-hinge-ring","iron",1,travel);

  const original = [...parts];
  for (const part of original) {
    const g = part.geometry, motion = g.userData.reverserMotion as ReverserMotion;
    if (motion.role === "cascade") {
      const index = Number(g.name.split("-").at(-1));
      const bankWidth = (Math.PI - .055 - .42) / 3;
      const start = index < 3 ? .42 : Math.PI + .055;
      const angle = start + (index % 3) * bankWidth;
      const ribs = [angle + .011, angle + bankWidth / 2, angle + bankWidth - .011]
        .map(position => nacelleShell([[2.577, 1.033], [2.941, .981], [2.955, .971],
          [2.955, .925], [2.577, .967], [2.577, 1.033]], kx, kr, position - .009, .018));
      const enriched = merge([g, ...ribs]);
      enriched.name = g.name;
      enriched.userData = { ...g.userData, apuFinish: "steel", ps90ReverserPart: "cascade-grid" };
      part.geometry = enriched;
    }
    if (motion.role !== "blocker") continue;
    const angle = Math.atan2(motion.pivot[2], motion.pivot[1]);
    // Taper the free edge so adjacent leaves still fit around the
    // smaller circumference at full deployment.
    const pos=g.getAttribute("position");
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i),z=pos.getZ(i),r=Math.hypot(y,z);
      const delta=Math.atan2(z*Math.cos(angle)-y*Math.sin(angle),y*Math.cos(angle)+z*Math.sin(angle));
      const a=angle+delta*(1-(pos.getX(i)-motion.pivot[0])/(.738*kr));
      pos.setY(i,r*Math.cos(a));
      pos.setZ(i,r*Math.sin(a));
    }
    g.computeVertexNormals();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const start = min.x / kx + .014, end = max.x / kx - .014;
    const reinforcement = [-.07, .07].map(offset => channel(start, end, .016, .025, .756, angle + offset));
    const enriched = merge([g, ...reinforcement]);
    enriched.name = g.name;
    enriched.userData = { ...g.userData, apuFinish: "dark", ps90ReverserPart: "blocker-leaf" };
    part.geometry = enriched;
    if (g.userData.leaf !== "large") continue;
    const pivot = radial(2.579, .734, angle);
    const endPoint = radial(2.695, .676, angle + .055);
    const vector = endPoint.clone().sub(pivot);
    const center = pivot.clone().lerp(endPoint, .5);
    const link = new THREE.CylinderGeometry(.015 * kr, .015 * kr, vector.length(), 12)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.normalize()))
      .translate(center.x, center.y, center.z);
    const eye = new THREE.CylinderGeometry(.026 * kr, .026 * kr, .030 * kr, 12)
      .rotateX(Math.PI / 2 + angle).translate(pivot.x, pivot.y, pivot.z);
    detail([link, eye], `blocker-link-${g.userData.linkIndex}`, "steel", 1, travel, motion);
  }
}
