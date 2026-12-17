import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, MathUtils, Quaternion, Vector3 } from "three";
import type { SpoilerDrive } from "./a320SpoilerDrive.ts";
import type { BayOpening } from "./gearOpenings.ts";
import type { HighLiftHinge } from "./highLiftHinge.ts";
import { surfacePoint, type SurfaceShape } from "./shapes.ts";

// Airbus A320 Airport and Maintenance Planning, 2-2-0-991-004-A01, upper plan.
// Each pair gives distance aft of the nose and from the centerline in metres.
const panelOutlines = [
  [[17.7307, 4.9431], [17.7345, 6.3389], [18.3713, 6.3389], [18.3688, 4.9431]],
  [[17.9289, 7.0666], [18.5158, 8.7041], [19.1339, 8.4748], [18.5320, 6.8161]],
  [[18.5158, 8.7041], [19.1140, 10.3715], [19.7408, 10.1410], [19.1339, 8.4748]],
  [[19.1140, 10.3715], [19.6536, 11.8819], [20.2867, 11.6476], [19.7408, 10.1410]],
  [[19.6536, 11.8819], [20.1845, 13.3611], [20.8300, 13.1405], [20.2867, 11.6476]],
] as const;

const stowedSkinOffset = .010;
const panelThickness = .024;

type PlanPoint = { x: number; z: number };
type SpoilerPoint = (span: number, chord: number) => Vector3;
type SpoilerFinish = "spoiler" | "rail" | "steel" | "seal" | "recess" | "bracket";

const up = new Vector3(0, 1, 0);
const neoThickness = (chord: number) => MathUtils.lerp(.042, .010, chord);

function tube(a: Vector3, b: Vector3, radius: number, segments = 12) {
  const axis = b.clone().sub(a);
  const centre = a.clone().lerp(b, .5);
  return new CylinderGeometry(radius, radius, axis.length(), segments)
    .applyQuaternion(new Quaternion().setFromUnitVectors(up, axis.normalize()))
    .translate(centre.x, centre.y, centre.z);
}

function neoSpoilerHardware(wing: SurfaceShape, panel: BufferGeometry, point: SpoilerPoint, hinge: HighLiftHinge, twin: boolean, wear: boolean) {
  const side = wing.side ?? 1;
  const parts: BufferGeometry[] = [];
  const { axis, pivot } = hinge;
  const aft = new Vector3(side * axis.z, 0, -side * axis.x).normalize();
  const normal = axis.clone().cross(aft).multiplyScalar(side).normalize();
  const depthAt = (p: Vector3) => {
    const { y, midY } = skinAt(wing, p);
    return y - midY;
  };
  function part(geometry: BufferGeometry, name: string, finish: SpoilerFinish, movesWithPanel = false) {
    geometry.name = `${panel.name}-${name}`;
    geometry.userData.side = side;
    geometry.userData.wingFinish = finish;
    geometry.userData.spoilerHardware = panel.userData.spoilerNumber;
    if (movesWithPanel) geometry.userData.hinge = hinge;
    parts.push(geometry);
    return geometry;
  }
  function atAxis(reference: Vector3) {
    return pivot.clone().addScaledVector(axis, reference.clone().sub(pivot).dot(axis));
  }

  // Compact fixed clevises, pins and moving lugs share the same hinge axis.
  for (const [i, station] of [.18, .80].entries()) {
    const pin = atAxis(point(station, 0));
    const pinEnds = (width: number) => [pin.clone().addScaledVector(axis, -width), pin.clone().addScaledVector(axis, width)] as const;
    part(tube(...pinEnds(.047), .010), `hinge-${i + 1}-pin`, "steel");
    for (const [j, offset] of [-.030, .030].entries()) {
      const knuckle = pin.clone().addScaledVector(axis, offset);
      const foot = knuckle.clone().addScaledVector(aft, -.039).addScaledVector(normal, -.033);
      part(tube(foot, knuckle, .015, 8), `hinge-${i + 1}-clevis-${j + 1}`, "bracket");
    }
    const panelFoot = point(station, .091).addScaledVector(up, stowedSkinOffset - neoThickness(.091) + .008);
    part(tube(pin, panelFoot, .014, 8), `hinge-${i + 1}-panel-lug`, "bracket", true);
  }

  // The barrel bolts to the rear structure. The rod emerges at the fixed gland
  // and follows the panel eye. The secant of the eye's arc defines the barrel
  // centreline and keeps the small angular deviation inside the gland.
  for (const station of twin ? [.34,.68] : [.51]) {
    const centre = atAxis(point(station, 0));
    const depth = depthAt(centre);
    const eye = centre.clone().addScaledVector(aft, .41 * depth).addScaledVector(normal, -.53 * depth);
    const openEye = eye.clone().sub(pivot).applyAxisAngle(axis, hinge.angle).add(pivot);
    const driveAxis = openEye.clone().sub(eye).normalize();
    const gland = eye.clone().addScaledVector(driveAxis, -.34 * depth);
    const barrelBase = gland.clone().addScaledVector(driveAxis, -.67 * depth);
    const rodLength = gland.distanceTo(openEye) + .08 * depth;
    const rodBase = eye.clone().addScaledVector(driveAxis, -rodLength);
    const bodyRadius = .16 * depth;
    part(tube(barrelBase, gland, bodyRadius), "actuator-barrel", "rail");
    part(tube(gland.clone().addScaledVector(driveAxis, -.09 * depth), gland, .19 * depth), "actuator-gland", "bracket");
    part(tube(barrelBase.clone().addScaledVector(aft, -.20 * depth), barrelBase, .21 * depth, 8), "actuator-mount", "bracket");
    const rod = part(tube(rodBase, eye, .077 * depth), "actuator-rod", "steel");
    rod.userData.spoilerDrive = { hinge, gland, eye } satisfies SpoilerDrive;
    const panelFoot = point(station, .12).addScaledVector(up, stowedSkinOffset - neoThickness(.12) + .006);
    part(tube(eye, panelFoot, .13 * depth, 8), "actuator-panel-fitting", "bracket", true);
    part(tube(eye.clone().addScaledVector(axis, -.19 * depth), eye.clone().addScaledVector(axis, .19 * depth), .109 * depth),
      "actuator-eye-pin", "steel", true);

  }
  // The two inboard panels have a wear strip against the retracting flaps.
  if (wear && panel.userData.spoilerNumber <= 2) {
    const positions: number[] = [];
    function underside(span: number, chord: number) {
      return point(span, chord).addScaledVector(up, stowedSkinOffset - neoThickness(chord) - .0015);
    }
    for (let i = 0; i < 12; i++) {
      const a = underside(MathUtils.lerp(.018, .982, i / 12), .96);
      const b = underside(MathUtils.lerp(.018, .982, (i + 1) / 12), .96);
      const c = underside(MathUtils.lerp(.018, .982, (i + 1) / 12), 1);
      const d = underside(MathUtils.lerp(.018, .982, i / 12), 1);
      positions.push(...(side === 1 ? [...a, ...c, ...b, ...a, ...d, ...c] : [...a, ...b, ...c, ...a, ...c, ...d]));
    }
    const strip = new BufferGeometry();
    strip.setAttribute("position", new Float32BufferAttribute(positions, 3));
    strip.computeVertexNormals();
    part(strip, "trailing-edge-wear-strip", "seal", true);
  }
  return parts;
}

/** Sample the A320 wing at a projected point, accounting for the lateral
 * displacement of the upper skin due to dihedral and airfoil thickness. */
function skinAt(wing: SurfaceShape, { x, z }: PlanPoint) {
  const side = wing.side ?? 1;
  const dihedral = MathUtils.degToRad(wing.dihedralDeg);
  const horizontalSpan = wing.semiSpanM * Math.cos(dihedral);
  const midY = wing.root.y + side * (z - wing.root.z) * Math.tan(dihedral);
  let u = side * (z - wing.root.z) / horizontalSpan;
  let v = 0;
  let top = new Vector3();
  for (let step = 0; step < 3; step++) {
    const leading = surfacePoint(wing, u, 0, true).x;
    const trailing = surfacePoint(wing, u, 1, true).x;
    v = (x - leading) / (trailing - leading);
    top = surfacePoint(wing, u, v, true);
    u += side * (z - top.z) / horizontalSpan;
  }
  return { v, y: top.y, midY };
}

function spoilerRecess(wing: SurfaceShape, outline: PlanPoint[], fixedChord: number, panel: BufferGeometry, neo: boolean) {
  const side = wing.side ?? 1;
  const polygon: PlanPoint[] = [];
  // The simplified flap occupies part of the AC outline. Leave its hinge
  // clearance and keep the pocket entirely within the fixed wing skin.
  const distances = outline.map(p => fixedChord - .005 - skinAt(wing, p).v);
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    const a = outline[i], b = outline[j];
    const da = distances[i], db = distances[j];
    if (da >= 0) polygon.push(a);
    if (da * db < 0) {
      const t = da / (da - db);
      polygon.push({ x: MathUtils.lerp(a.x, b.x, t), z: MathUtils.lerp(a.z, b.z, t) });
    }
  }
  if (polygon.length < 3) return;

  const center = polygon.reduce((sum, p) => ({ x: sum.x + p.x / polygon.length, z: sum.z + p.z / polygon.length }), { x: 0, z: 0 });
  const stations = polygon.flatMap((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const segments = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .16);
    return Array.from({ length: segments }, (_, j) => ({
      x: MathUtils.lerp(a.x, b.x, j / segments), z: MathUtils.lerp(a.z, b.z, j / segments),
    }));
  });
  function section(p: PlanPoint) {
    const { y, midY } = skinAt(wing, p);
    // Let the rim overlap the tessellated skin, with the floor safely within
    // the local wing profile. The depth is illustrative.
    const depth = neo ? Math.min(.165, 1.17 * (y - midY)) : Math.min(.075, .7 * (y - midY));
    return { top: new Vector3(p.x, y + .0015, p.z), floor: new Vector3(p.x, y - depth, p.z) };
  }
  const rim = stations.map(section);
  const floor = section(center).floor;
  const positions: number[] = [];
  function triangle(a: Vector3, b: Vector3, c: Vector3) {
    const second = side === 1 ? b : c;
    const third = side === 1 ? c : b;
    positions.push(...a, ...second, ...third);
  }
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i], b = rim[(i + 1) % rim.length];
    triangle(floor, a.floor, b.floor);
    triangle(a.top, b.top, b.floor);
    triangle(a.top, b.floor, a.floor);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.name = `${panel.name}-recess`;
  geometry.userData.side = side;
  geometry.userData.spoilerRecess = panel.userData.spoilerNumber;
  geometry.userData.tone = "detailDark";
  if (neo) geometry.userData.wingFinish = "recess";

  const opening: BayOpening = {
    polygon,
    x0: Math.min(...polygon.map(p => p.x)), x1: Math.max(...polygon.map(p => p.x)),
    z0: Math.min(...polygon.map(p => p.z)), z1: Math.max(...polygon.map(p => p.z)),
    ceiling: (_x, y, z) => y - wing.root.y - side * (z - wing.root.z) * Math.tan(MathUtils.degToRad(wing.dihedralDeg)),
  };
  return { geometry, opening };
}

type Plan = readonly (readonly (readonly [number, number])[])[];
interface Layout {
  outlines: Plan;
  family: string;
  groundOnly: number[];
  angles: number[];
}

// Estimated plan stations in the fixed wing ahead of the actual flap hinge.
// The A320 uses digitised AC coordinates. These panels instead follow local
// chord and the part of the semispan available on each model.
export function fleetSpoilers(wing: SurfaceShape, id: string, start: number, end: number, fixed: number) {
  const tu = id.startsWith("tu214"), classic = id==="b737-300", large = id.startsWith("b757");
  const stations = tu ? [0,.12,.25,.40,.55,.70,.85,1]
    : classic ? [0,.22,.49,.76,1] : large ? [0,.16,.34,.51,.68,.84,1] : [0,.20,.36,.52,.68,.84,1];
  const groundOnly = tu ? [1,2] : large ? [] : [1,stations.length-1];
  const span = (t:number)=>MathUtils.lerp(start+.014,end-.008,t);
  const rear = fixed-.016;
  const front = (u:number)=>rear-MathUtils.lerp(.112,.176,u);
  const outlines: Plan = stations.slice(1).map((t,i)=>{
    const a=span(stations[i]), b=span(t);
    return [[a,front(a)],[b,front(b)],[b,rear],[a,rear]];
  });
  const angles=outlines.map((_,i)=>groundOnly.includes(i+1)?(tu?50:60): (large?45:40));
  return a320GroundSpoilers(wing,(u,v)=>[u,v],fixed,true,{outlines,groundOnly,angles,family:id});
}

export function a320GroundSpoilers(wing: SurfaceShape,
  toSurface: (x: number, z: number) => readonly [u: number, v: number], fixedChord = .74, neo = false, layout?: Layout): {
    panels: BufferGeometry[];
    recesses: BufferGeometry[];
    openings: BayOpening[];
    hardware: BufferGeometry[];
  } {
  const side = wing.side ?? 1;
  const spanSegments = 12;
  const chordSegments = 6;
  const row = chordSegments + 1;
  const faceVertices = (spanSegments + 1) * row;
  const { lerp } = MathUtils;
  const recesses: BufferGeometry[] = [], openings: BayOpening[] = [], hardware: BufferGeometry[] = [];

  const panels = (layout?.outlines ?? panelOutlines).map(([frontIn, frontOut, aftOut, aftIn], i) => {
    function panelUV(span: number, chord: number) {
      // The narrow end gaps keep successive panels visibly separate.
      const t = lerp(.01, .99, span);
      const x = lerp(lerp(frontIn[0], frontOut[0], t), lerp(aftIn[0], aftOut[0], t), chord);
      const z = lerp(lerp(frontIn[1], frontOut[1], t), lerp(aftIn[1], aftOut[1], t), chord);
      return toSurface(x, z);
    }

    const positions: number[] = [], uv: number[] = [], index: number[] = [], panelUVs: number[] = [];
    for (let face = 0; face < 2; face++) {
      for (let s = 0; s <= spanSegments; s++) {
        for (let c = 0; c <= chordSegments; c++) {
          const [u, v] = panelUV(s / spanSegments, c / chordSegments);
          const p = surfacePoint(wing, u, v, true);
          const thickness = neo ? neoThickness(c / chordSegments) : panelThickness;
          positions.push(p.x, p.y + stowedSkinOffset - face * thickness, p.z);
          uv.push(u, v);
          if (neo) panelUVs.push(s / spanSegments, c / chordSegments);
        }
      }
    }

    function quad(a: number, b: number, c: number, d: number) {
      if (side === 1) index.push(a, b, c, a, c, d);
      else index.push(a, c, b, a, d, c);
    }
    function rim(a: number, b: number) {
      quad(a, a + faceVertices, b + faceVertices, b);
    }
    for (let s = 0; s < spanSegments; s++) {
      for (let c = 0; c < chordSegments; c++) {
        const a = s * row + c;
        const b = a + row;
        quad(a, b, b + 1, a + 1);
        quad(a + faceVertices, a + 1 + faceVertices, b + 1 + faceVertices, b + faceVertices);
      }
      rim(s * row, (s + 1) * row);
      rim((s + 1) * row + chordSegments, s * row + chordSegments);
    }
    for (let c = 0; c < chordSegments; c++) {
      rim(c + 1, c);
      rim(spanSegments * row + c, spanSegments * row + c + 1);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();

    const pivot = surfacePoint(wing, ...panelUV(0, 0), true);
    const axis = surfacePoint(wing, ...panelUV(1, 0), true).sub(pivot).normalize();
    if (neo) {
      pivot.y -= .019;
      geometry.userData.wingFinish = "spoiler";
      geometry.setAttribute("panelUV", new Float32BufferAttribute(panelUVs, 2));
    }
    const spoilerNumber = i + 1;
    geometry.name = `${layout?.family ?? "a320"}-ground-spoiler-${spoilerNumber}-${side === 1 ? "left" : "right"}`;
    geometry.userData.side = side;
    geometry.userData.spoilerNumber = spoilerNumber;
    geometry.userData.groundOnly = layout?.groundOnly.includes(spoilerNumber);
    // Airbus A319/A320/A321 Flight Deck and Systems Briefing for Pilots, §5.32.
    const hinge = {
      kind: "spoiler", pivot, axis, angle: side * MathUtils.degToRad(layout?.angles[i] ?? 50), slide: new Vector3(),
    } satisfies HighLiftHinge;
    geometry.userData.hinge = hinge;

    const point: SpoilerPoint = (span, chord) => surfacePoint(wing, ...panelUV(span, chord), true);
    if (neo) hardware.push(...neoSpoilerHardware(wing, geometry, point, hinge, !!layout?.family.startsWith("tu214") && i===1, !layout));
    const outline = ([ [.035, .035], [.965, .035], [.965, .965], [.035, .965] ] as const).map(([s, c]) =>
      point(s, c));
    const recess = spoilerRecess(wing, outline, fixedChord, geometry, neo);
    if (recess) {
      recesses.push(recess.geometry);
      openings.push(recess.opening);
    }
    return geometry;
  });
  return { panels, recesses, openings, hardware };
}
