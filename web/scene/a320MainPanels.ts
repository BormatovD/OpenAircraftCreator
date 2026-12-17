import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DoorMotion } from "./gearDoors.ts";

const doorNames = new Set(["main-body-door", "main-strut-door", "main-wing-door"]);
const up = new THREE.Vector3(0, 1, 0);
const chordwise = new THREE.Vector3(1, 0, 0);
type InnerFace = (u: number, v: number, depth: number) => THREE.Vector3;

// Follow the two triangles of each shell cell. The wheel blister and the
// narrow fairings retain different curvatures in their respective mount frames.
function innerFace(door: THREE.BufferGeometry, nx: number, nz: number, inward: THREE.Vector3): InnerFace {
  const position = door.getAttribute("position");
  const row = nz + 1, innerStart = (nx + 1) * row;
  const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i);
  return (u, v, depth) => {
    const ix = Math.min(nx - 1, Math.floor(u * nx)), iz = Math.min(nz - 1, Math.floor(v * nz));
    const s = u * nx - ix, t = v * nz - iz;
    const i = innerStart + ix * row + iz;
    return vertex(i).multiplyScalar(1 - Math.max(s, t))
      .addScaledVector(vertex(i + row + 1), Math.min(s, t))
      .addScaledVector(vertex(i + (s > t ? row : 1)), Math.abs(s - t))
      .addScaledVector(inward, depth);
  };
}

function addPanelDetails(door: THREE.BufferGeometry, nx: number, nz: number) {
  const { basePos, side, retract, gearProfile } = door.userData;
  const hinge = door.userData.gearDoor as DoorMotion | undefined;
  const normal = up.clone();
  if (retract) normal.applyAxisAngle(chordwise, -retract.angle);
  const surface = innerFace(door, nx, nz, normal);
  const uAxis = surface(.6, .5, 0).sub(surface(.4, .5, 0));
  const vAxis = surface(.5, .6, 0).sub(surface(.5, .4, 0));
  const reversed = uAxis.cross(normal).dot(vAxis) < 0;
  const structure: THREE.BufferGeometry[] = [], hardware: THREE.BufferGeometry[] = [];
  const body = door.name === "main-body-door";

  function relief(u: number, v: number, length: number, width: number, depth: number, screw = false) {
    const part = screw ? new THREE.CylinderGeometry(.5, .5, 1, 8)
      : new THREE.BoxGeometry(1, 1, 1, Math.ceil(nx * length * 2), 1, Math.ceil(nz * width * 2));
    const position = part.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      const top = position.getY(i) > 0;
      // Bound the offset on long ribs so side faces follow the curved blister.
      const inset = top && !screw ? .004 : 0;
      const p = surface(u + position.getX(i) * (length-inset), v + position.getZ(i) * (width-inset),
        depth - (top ? 0 : screw ? .004 : depth + .002));
      position.setXYZ(i, p.x, p.y, p.z);
    }
    const index = part.getIndex()!;
    if (reversed) for (let i = 0; i < index.count; i += 3) {
      const first = index.getX(i);
      index.setX(i, index.getX(i + 1));
      index.setX(i + 1, first);
    }
    part.computeVertexNormals();
    (screw ? hardware : structure).push(part);
  }

  // Keep the returns and shallow stiffeners inside the edges. On the curved
  // main door, reinforcement over the wheel blister stays especially shallow.
  const edgeWidth = body ? .022 : .048;
  const edgeStations = [body ? .065 : .105, body ? .935 : .895];
  for (const v of edgeStations) relief(.5, v, .88, edgeWidth, .008);
  for (const u of [.072, .928]) relief(u, .5, .024, edgeStations[1] - edgeStations[0], .008);
  for (const u of body ? [.24, .50, .76] : [.32, .68]) {
    relief(u, .5, .026, edgeStations[1] - edgeStations[0], .007);
    for (const v of edgeStations) relief(u, v, .007, body ? .004 : .013, .011, true);
  }

  if (hinge) {
    // Bolt-on feet and pin barrels near the hinge side. The fixed brackets
    // and the moving actuators belong to the aircraft and bay assemblies.
    const v = body ? .065 : .105;
    for (const u of [.16, .84]) {
      relief(u, v, .084, body ? .058 : .133, .013);
      const p = surface(u, v, .013);
      hardware.push(new THREE.CylinderGeometry(.008, .008, .062, 10)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, hinge.axis))
        .translate(p.x, p.y, p.z));
      for (const offset of [-.025, .025]) relief(u + offset, v + edgeWidth, .007, body ? .004 : .013, .013, true);
    }
  } else {
    // Recessed attachment pads on the bolted leg fairing follow the leg.
    for (const v of [.25, .75]) {
      relief(.50, v, .19, .23, .011);
      for (const u of [.445, .555]) relief(u, v, .007, .019, .014, true);
    }
  }

  return ([["paint", "detailPanel", structure], ["steel", "detailSteel", hardware]] as const).map(([finish, tone, parts]) => {
    const geometry = mergeGeometries(parts)!;
    for (const part of parts) part.dispose();
    geometry.name = `${door.name}-inner-${finish}`;
    Object.assign(geometry.userData, {
      mainPanel: door.name, basePos, side, gearProfile,
      ...(hinge ? { gearDoor: hinge } : { retract }), tone, noseFinish: finish,
    });
    return geometry;
  });
}

/** Inner skins and attachment fittings for the three A320 main gear panels.
 * See Airbus AC 2-9-0 fig. 010-A01 for the separate door and fairings, and
 * SB A320-52A1086 for the main door forward fitting. Rib positions and
 * fitting dimensions are illustrative and follow the existing model skins.
 */
export function a320MainPanels(doors: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  return doors.flatMap(door => {
    const grid = door.userData.doorGrid;
    return grid && doorNames.has(door.name) ? addPanelDetails(door, grid.nx, grid.nz) : [];
  });
}
