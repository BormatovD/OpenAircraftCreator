import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { annularBurner, nacellePart, nacelleShell, type Profile } from "./fleetEngine.ts";
import type { EnginePiece, NacelleSegment } from "./shapes.ts";
import type { ReverserMotion } from "./reverser757.ts";

export const cfm7bTravelM = .46;
const bridge = Math.PI / 12;
const innerLip = .13;

function merge(parts: THREE.BufferGeometry[]) {
  const mesh = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return mesh;
}

// Partition the actual installed outer skin rather than refitting it. This
// preserves both the analyzed lower contour and every triangle at closure.
function splitOuter(source: THREE.BufferGeometry) {
  const points = source.getAttribute("position");
  const groups: number[][] = [[], [], []];
  const index = source.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const y = ids.reduce((n, k) => n + points.getY(k), 0);
    const z = ids.reduce((n, k) => n + points.getZ(k), 0);
    const angle = Math.atan2(z, y);
    groups[Math.abs(angle) < bridge ? 0 : z > 0 ? 1 : 2].push(...ids);
  }
  return groups.map(ids => {
    const distinct = [...new Set(ids)];
    const remap = new Map(distinct.map((id, i) => [id, i]));
    const out = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(source.attributes)) {
      const values = distinct.flatMap(i => Array.from({ length: attr.itemSize }, (_, j) => attr.getComponent(i, j)));
      out.setAttribute(name, new THREE.Float32BufferAttribute(values, attr.itemSize));
    }
    out.setIndex(ids.map(id => remap.get(id)!));
    return out;
  });
}

/** NTSB powerplants factual report, CFM56-7B installation. Each half has a
 * translating sleeve, six cascades, five blocker doors, three hydraulic
 * actuators and two synchronizing shafts. Positions and travel are schematic.
 * https://data.ntsb.gov/Docket/Document/docBLOB?ID=40260753 */
export function cfm7bNacelleDetail(segments: NacelleSegment[], kx: number, kr: number): NacelleSegment[] {
  const outer = segments.find(part => part.id === "reverser")!.geometry;
  const output = segments.filter(part => part.id !== "reverser");
  const slide = cfm7bTravelM * kx;
  type Pivot = [number, number, number];
  function add(geometry: THREE.BufferGeometry, role: ReverserMotion["role"], name: string,
    finish?: string, travel = 0, pivot: Pivot = [0, 0, 0], axis: Pivot = [1, 0, 0], angleRad = 0) {
    // The style is consumed as a router key by the scene. The shared motion
    // remains the same pivot plus translation transform used by other engines.
    geometry.userData.reverserMotion = { style: "cfm56-7b", role, pivot, axis, angleRad, slide: [travel, 0, 0] };
    if (finish) geometry.userData.apuFinish = finish;
    output.push(nacellePart("reverser", geometry, "cfm56-7b-" + name));
  }
  const [bridgeSkin, firstSleeve, secondSleeve] = splitOuter(outer);
  outer.dispose();
  add(bridgeSkin, "frame", "fixed-upper-beam-skin");
  add(firstSleeve, "sleeve", "translating-sleeve-1", undefined, slide);
  add(secondSleeve, "sleeve", "translating-sleeve-2", undefined, slide);
  const x = (unscaled: number) => unscaled * kx;
  const r = (unscaled: number) => unscaled * kr;
  const section = (profile: Profile, from: number, span: number) => nacelleShell(profile, kx, kr, from, span);
  const box = (a: number, b: number, height: number, width: number, radial: number, theta: number) =>
    new THREE.BoxGeometry(x(b - a), r(height), r(width)).translate(x((a + b) / 2), r(radial), 0).rotateX(theta);
  const axial = (a: number, b: number, radius: number, radial: number, theta: number) =>
    new THREE.CylinderGeometry(r(radius), r(radius), x(b - a), 14).rotateZ(-Math.PI / 2)
      .translate(x((a + b) / 2), r(radial), 0).rotateX(theta);
  for (const [half, start] of [bridge, Math.PI + innerLip].entries()) {
    const end = half ? 2 * Math.PI - bridge : Math.PI - innerLip;
    const span = end - start;
    const bankWidth = span / 6;
    for (let bank = 0; bank < 6; bank++) {
      const angle = start + bankWidth * bank;
      const vanes: THREE.BufferGeometry[] = [];
      for (let row = 0; row < 5; row++) {
        const a = 2.153 + .081 * row;
        const rad = 1.15 - .018 * row;
        vanes.push(section([[a, rad], [a + .038, rad - .068], [a + .046, rad - .068],
          [a + .009, rad], [a, rad]], angle + .012, bankWidth - .024));
      }
      vanes.push(box(2.15, 2.58, .096, .022, 1.076, angle + .012),
        box(2.15, 2.58, .096, .022, 1.076, angle + bankWidth - .012));
      add(merge(vanes), "cascade", `cascade-${half + 1}-${bank + 1}`, "steel");
    }
    const doorWidth = span / 5;
    for (let door = 0; door < 5; door++) {
      const theta = start + doorWidth * (door + .5);
      const pivot: Pivot = [x(2.30), r(1.02) * Math.cos(theta), r(1.02) * Math.sin(theta)];
      const axis: Pivot = [0, -Math.sin(theta), Math.cos(theta)];
      const panel = section([[2.30,1.016],[2.76,.950],[2.76,.970],[2.30,1.036],[2.30,1.016]],
        theta - doorWidth * .45, doorWidth * .90);
      const link = axial(2.23, 2.55, .013, 1.047, theta + doorWidth * .24);
      add(merge([panel, link]), "blocker", `blocker-and-link-${half + 1}-${door + 1}`,
        "dark", slide, pivot, axis, -THREE.MathUtils.degToRad(62));
    }
    for (const [i, fraction] of [.08, .5, .92].entries()) {
      const theta = start + fraction * span;
      add(merge([axial(1.89, 2.63, .039, .932, theta), axial(2.57, 2.67, .049, .932, theta)]),
        "frame", `barrel-${half + 1}-${i + 1}`, "iron");
      add(axial(2.17, 2.85, .017, .932, theta), "frame", `rod-${half + 1}-${i + 1}`, "steel", slide);
    }
    for (const [i, fraction] of [.28, .72].entries()) {
      add(axial(2.01, 2.50, .014, .903, start + span * fraction), "frame", `synchronizing-shaft-${half + 1}-${i + 1}`, "dark");
    }
    for (const theta of [start + .039, end - .039]) {
      add(box(2.11, 3.54, .032, .063, .928, theta), "frame", `guide-${half + 1}-${theta.toFixed(2)}`, "steel");
    }
  }
  return output;
}

const piece = (g: THREE.BufferGeometry, name: string, tone: EnginePiece["tone"], finish: string, offset: number): EnginePiece => {
  g.name = "CFM56-7B-" + name;
  g.userData.apuFinish = finish;
  return { geometry: g, label: g.name, tone, spin: null, offset: new THREE.Vector3(offset, 0, 0) };
};

/** Baseline CFM56-7B26 SAC, twenty nozzles, without the /2 DAC option. */
export function cfm7bCombustor(length: number, coreRadius: number): EnginePiece[] {
  const burner = annularBurner(length, coreRadius, { style: "cfm56-7b", injectors: 20, separateHeads: true, fuelInlets: true });
  for (const part of burner) {
    const nozzle = part.geometry.userData.injectorNumber;
    part.label = nozzle ? `CFM56-7B SAC injector ${nozzle}` : "CFM56-7B SAC annular liner";
    part.geometry.userData.apuFinish = nozzle ? "brass" : "hot";
  }
  const manifold = new THREE.TorusGeometry(.78 * coreRadius, .014 * coreRadius, 10, 64)
    .rotateY(Math.PI / 2).translate(length * .537, 0, 0);
  const diffuser = nacelleShell([[.518,.670],[.523,.723],[.529,.748],[.529,.720],[.523,.687],[.518,.650]], length, coreRadius, Math.PI * .72, Math.PI * 1.36);
  return [...burner, piece(manifold, "SAC-manifold", "detailFuel", "brass", .25),
    piece(diffuser, "SAC-diffuser", "detailSteel", "steel", .25)];
}

/** Internal straight separate-flow exhaust. Exterior nozzle and centerbody
 * retain the existing 737-800 installation geometry. */
export function cfm7bExhaust(length: number, coreRadius: number,
  { spinnerX, lengthK, radiusK }: { spinnerX: number; lengthK: number; radiusK: number }): EnginePiece[] {
  const x = (station: number) => station * lengthK - spinnerX;
  const r = (radius: number) => radius * radiusK;
  const tail = Math.min(.86 * length, x(3.43));
  const shroud = nacelleShell([[tail,coreRadius * 1.041],[x(3.50),r(.565)],[x(3.78),r(.548)],
    [x(4.01),r(.522)],[x(4.20),r(.431)],[x(4.20),r(.416)],[x(4.01),r(.507)],
    [x(3.78),r(.53)],[x(3.50),r(.55)],[tail,coreRadius * 1.025]], 1, 1, Math.PI * .65, Math.PI * 1.45);
  const carrier = nacelleShell([[tail, coreRadius * .57],[x(3.48),r(.252)],[x(3.76),r(.270)],
    [x(4.02),r(.281)],[x(4.08),r(.275)],[x(4.08),r(.256)],[tail,coreRadius * .535]], 1, 1);
  const rim = nacelleShell([[x(4.19),r(.434)],[x(4.22),r(.438)],[x(4.22),r(.415)],
    [x(4.19),r(.419)],[x(4.19),r(.434)]], 1, 1);
  return [piece(shroud, "separate-core-duct", "hot", "hot", 1.2),
    piece(carrier, "centerbody-support-liner", "casing", "iron", 1.2),
    piece(rim, "exhaust-nozzle-inner-rim", "detailSteel", "steel", 1.2)];
}
