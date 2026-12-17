import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const up = point(0, 1, 0);
const spanwise = point(0, 0, 1);
const tones = {
  paint: "detailPanel", alloy: "detailSteel", steel: "detailSteel",
  well: "detailPanel", hose: "detailDark",
};
type Finish = keyof typeof tones;
type Parts = Partial<Record<Finish, THREE.BufferGeometry[]>>;
type DoorSurface = (u: number, v: number, height: number) => THREE.Vector3;

function detailGroups(name: string, parts: Parts, mount: Record<string, unknown>) {
  return (Object.entries(parts) as [Finish, THREE.BufferGeometry[]][]).map(([finish, pieces]) => {
    const geometry = mergeGeometries(pieces)!;
    for (const piece of pieces) piece.dispose();
    geometry.name = `${name}-${finish}`;
    Object.assign(geometry.userData, mount, { tone: tones[finish], noseFinish: finish });
    return geometry;
  });
}

function pin(center: THREE.Vector3, axis: THREE.Vector3, radius: number, length: number, sides = 12) {
  return new THREE.CylinderGeometry(radius, radius, length, sides)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis))
    .translate(center.x, center.y, center.z);
}

function box(center: THREE.Vector3, length: number, depth: number, width: number) {
  return new THREE.BoxGeometry(length, depth, width).translate(center.x, center.y, center.z);
}

// Read the installed inner face from panelShell in its own hinge or leg frame.
// Its cell triangles also define how fittings seat on the model's compound curvature.
function doorSurface(door: THREE.BufferGeometry, nx: number, nz: number, normal: THREE.Vector3): DoorSurface {
  const pos = door.getAttribute("position");
  const row = nz + 1, face = (nx + 1) * row;
  const sample = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i);
  return (u, v, height) => {
    const i = Math.min(nx - 1, Math.floor(u * nx)), j = Math.min(nz - 1, Math.floor(v * nz));
    const a = face + i * row + j;
    const s = u * nx - i, t = v * nz - j;
    const low = sample(a), high = sample(a + row + 1);
    const corner = s > t ? sample(a + row) : sample(a + 1);
    return low.multiplyScalar(1 - Math.max(s, t))
      .addScaledVector(high, Math.min(s, t)).addScaledVector(corner, Math.abs(s - t))
      .addScaledVector(normal, height);
  };
}

// A flared foot seats the shallow reinforcement into the shell; the raised
// face has enough draft to pick up a highlight as the door swings open.
function doorFlange(surface: DoorSurface, u: number, v: number, length: number, width: number,
  height: number, nx: number, nz: number) {
  const geometry = new THREE.BoxGeometry(1, 1, 1, nx, 1, nz);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const top = position.getY(i) > 0;
    const taper = top ? .74 : 1;
    const p = surface(u + length * taper * position.getX(i), v + width * taper * position.getZ(i),
      top ? height : -.004);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  // Opposite door grids run in opposite spanwise directions.
  const du = surface(.6, .5, 0).sub(surface(.4, .5, 0));
  const dv = surface(.5, .6, 0).sub(surface(.5, .4, 0));
  const dh = surface(.5, .5, .01).sub(surface(.5, .5, 0));
  if (du.cross(dh).dot(dv) < 0) {
    const index = geometry.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const first = index.getX(i);
      index.setX(i, index.getX(i + 1));
      index.setX(i + 1, first);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

function innerDoor(door: THREE.BufferGeometry, nx: number, nz: number) {
  const { basePos, gearDoor, retract, gearProfile, side } = door.userData;
  const leg = door.name === "nose-leg-door";
  const forward = door.name === "nose-forward-door";
  const normal = up.clone();
  if (leg) normal.applyAxisAngle(spanwise, -retract.angle);
  const surface = doorSurface(door, nx, nz, normal);
  const mount = leg ? { basePos, gearProfile, side, retract } : { basePos, gearProfile, side, gearDoor };
  const reinforcement: THREE.BufferGeometry[] = [], fasteners: THREE.BufferGeometry[] = [];
  const flange = (u: number, v: number, length: number, width: number, height: number) =>
    reinforcement.push(doorFlange(surface, u, v, length, width, height,
      Math.max(1, Math.ceil(nx * length * 3)), Math.max(1, Math.ceil(nz * width * 3))));
  const screw = (u: number, v: number, height: number) =>
    fasteners.push(pin(surface(u, v, height), normal, .0055, .003, 8));

  if (leg) {
    // ATA 32-20 identifies two rollers on the alloy leg door at the closing
    // interface with the forward pair. Keep them within the schematic panel.
    for (const v of [.18, .82]) {
      flange(.15, v, .12, .17, .013);
      const axis = surface(.2, v, 0).sub(surface(.1, v, 0)).normalize();
      fasteners.push(pin(surface(.15, v, .019), axis, .010, .019));
    }
    flange(.53, .5, .74, .16, .010);
    return detailGroups(`${door.name}-inner`, { alloy: reinforcement, steel: fasteners }, mount);
  }

  // The CCA photographs show smooth composite inner faces with shallow
  // reinforcement around the recessed fields and discrete metal fittings.
  const freeEdge = .84;
  flange(.5, .23, .86, .115, .018);
  flange(.5, freeEdge, .86, .07, .010);
  for (const u of forward ? [.08, .39, .70, .92] : [.10, .87]) {
    flange(u, .55, forward ? .036 : .055, .60, .013);
    for (const v of [.23, freeEdge]) screw(u, v, v === freeEdge ? .011 : .019);
  }

  // Inner pads travel with the door. Stationary hinge mounts stay on the sill.
  for (const u of forward ? [.22, .76] : [.19, .78]) {
    flange(u, .113, .068, .14, .025);
    const axis = gearDoor.axis as THREE.Vector3;
    fasteners.push(pin(surface(u, .085, .021), axis, .016, .070));
    for (const x of [u - .023, u + .023]) screw(x, .12, .026);
  }
  return detailGroups(`${door.name}-inner`, { paint: reinforcement, steel: fasteners }, mount);
}

function pipe(points: THREE.Vector3[], radius: number) {
  const path = new THREE.CatmullRomCurve3(points, false, "centripetal");
  return new THREE.TubeGeometry(path, 40, radius, 8, false);
}

function wellDetails(well: THREE.BufferGeometry, pivot: THREE.Vector3) {
  const positions = well.getAttribute("position");
  well.computeBoundingBox();
  const { min, max } = well.boundingBox!;
  const structure: THREE.BufferGeometry[] = [], pipes: THREE.BufferGeometry[] = [];
  const cables: THREE.BufferGeometry[] = [], brackets: THREE.BufferGeometry[] = [];
  const station = (fraction: number) => THREE.MathUtils.lerp(min.x, max.x, fraction);

  for (const side of [-1, 1] as const) {
    const wall = side < 0 ? min.z : max.z;
    // Read the installed lower edge to set the ends of the vertical flanges.
    const wallEdge = new Map<number, number>();
    for (let i = 0; i < positions.count; i++) {
      if (positions.getZ(i) !== wall) continue;
      const x = positions.getX(i), y = positions.getY(i);
      wallEdge.set(x, Math.min(y, wallEdge.get(x) ?? max.y));
    }
    const edge = [...wallEdge].sort(([a], [b]) => a - b);
    for (const fraction of [.025, .24, .45, .68, .87, .975]) {
      const x = station(fraction);
      const next = edge.findIndex(([station]) => station > x);
      const [x0, y0] = edge[next - 1], [x1, y1] = edge[next];
      const bottom = THREE.MathUtils.lerp(y0, y1, (x - x0) / (x1 - x0)) + .115;
      structure.push(box(point(station(fraction), (bottom + max.y) / 2, wall - side * .013),
        .042, max.y - bottom, .038));
    }
    // Carry the floor flange around the curved lower edge and up to the
    // fixed frames. Its inner edge stays outboard of the rotating panels.
    for(let i=1;i<edge.length;i++) {
      const [x0,y0]=edge[i-1], [x1,y1]=edge[i];
      const flange=box(point(0,0,0),Math.hypot(x1-x0,y1-y0)+.002,.048,.025);
      flange.rotateZ(Math.atan2(y1-y0,x1-x0));
      structure.push(flange.translate((x0+x1)/2,(y0+y1)/2+.023,wall-side*.006));
    }
    for (const lift of [.09, .31]) {
      structure.push(box(point(station(.5), max.y - lift, wall - side * .008),
        (max.x - min.x) * .96, .041, .023));
    }

    // Route the lines along the supported bay shoulders with the bends
    // kept off the swept space in the middle of the well.
    const line = (f: number, lift: number, inset: number) => point(station(f), max.y - lift, wall - side * inset);
    for (const lift of [.155, .192]) {
      pipes.push(pipe([line(.045, lift + .095, 0), line(.045, lift + .095, .037), line(.12, lift, .040), line(.36, lift, .040),
        line(.69, lift, .040), line(.85, lift, .040), line(.94, lift + .105, .041), line(.94, lift + .105, 0)], .007));
      for (const fraction of [.25, .48, .70, .83]) {
        const p = line(fraction, lift, .020);
        brackets.push(box(p, .018, .028, .043));
      }
    }
    cables.push(pipe([line(.14, .270, 0), line(.14, .270, .032), line(.22, .248, .035), line(.52, .248, .035),
      line(.77, .248, .035), line(.90, .346, .035), line(.90, .346, 0)], .010));
  }

  // The forward and aft frames cap the compartment. The flat panel at the
  // centre remains high over the gear, leaving the central mechanism free.
  const wellWidth = max.z - min.z;
  for (const fraction of [.022, .978]) {
    structure.push(box(point(station(fraction), max.y - .024, pivot.z), .044, .053, wellWidth * .95));
  }
  return detailGroups("nose-bay", { well: structure, alloy: pipes, steel: brackets, hose: cables },
    { basePos: new THREE.Vector3(), side: 0 });
}

/** Detail on the existing A320-family door shells and wheel-well panels.
 * Sources are Airbus AC 2-9-0 fig. 014-A01, ATA 32-20 and ATA 51 training,
 * and photographs of the CCA A320 nose doors. Fitting dimensions and
 * the layout of the exposed lines are illustrative. */
export function a320NoseBay(doors: THREE.BufferGeometry[], pivot: THREE.Vector3): THREE.BufferGeometry[] {
  return doors.flatMap(door => {
    const grid = door.userData.doorGrid;
    if (grid) return innerDoor(door, grid.nx, grid.nz);
    if (door.name === "nose-wheel-well") return wellDetails(door, pivot);
    return [];
  });
}
