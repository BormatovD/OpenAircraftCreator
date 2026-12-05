import * as THREE from "three";
import { compactDetails, type DetailTone } from "./systemDetails.ts";

export interface CabinSeatPiece { geometry: THREE.BufferGeometry; tone: DetailTone }
type ProfileRing = [station: number, center: number, depth: number, halfWidth: number];

/** Shape the cushion and backrest with tapered, rounded upholstery sections. */
function upholstered(axis: "x" | "y", rings: ProfileRing[], sides = 12): THREE.BufferGeometry {
  const position: number[] = [], uv: number[] = [], indices: number[] = [];
  const rounded = (n: number) => Math.sign(n) * Math.sqrt(Math.abs(n));
  const point = (station: number, center: number, z: number) => {
    if (axis === "x") position.push(station, center, z);
    else position.push(center, station, z);
  };
  const triangle = (a: number, b: number, c: number) => {
    if (axis === "x") indices.push(a, b, c);
    else indices.push(a, c, b);
  };
  for (const [i, [station, center, depth, width]] of rings.entries()) {
    for (let j = 0; j < sides; j++) {
      const angle = j * 2 * Math.PI / sides;
      point(station, center + depth * rounded(Math.cos(angle)), width * rounded(Math.sin(angle)));
      uv.push(j / sides, i / (rings.length - 1));
      if (i === 0) continue;
      const a = (i - 1) * sides + j, b = (i - 1) * sides + (j + 1) % sides;
      triangle(a, b, a + sides);
      triangle(b, b + sides, a + sides);
    }
  }
  for (const end of [0, rings.length - 1]) {
    const [station, center] = rings[end];
    const cap = position.length / 3;
    point(station, center, 0);
    uv.push(.5, end === 0 ? 0 : 1);
    for (let j = 0; j < sides; j++) {
      const a = end * sides + j, b = end * sides + (j + 1) % sides;
      if (end === 0) triangle(cap, b, a);
      else triangle(cap, a, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function moulding(x: number, y: number, z: number, radius: number): THREE.BufferGeometry {
  return upholstered("y", [
    [-y / 2, 0, x / 2 - radius, z / 2 - radius],
    [-y / 2 + radius, 0, x / 2, z / 2],
    [y / 2 - radius, 0, x / 2, z / 2],
    [y / 2, 0, x / 2 - radius, z / 2 - radius],
  ], 8);
}

function seatTemplate(pieces: CabinSeatPiece[]): CabinSeatPiece[] {
  const tagged = pieces.map(({ geometry, tone }) => {
    geometry.userData.tone = tone;
    return geometry;
  });
  return compactDetails(tagged, true).map(geometry => ({ geometry, tone: geometry.userData.tone }));
}

/** Coordinates are relative to the row's front and the floor. The lateral
 * coordinate is scaled by the measured space per seat when laying out a row. */
export function cabinSeatTemplate(roomier: boolean): CabinSeatPiece[] {
  const height = roomier ? .04 : 0;
  const cushion = upholstered("x", [
    [.046, .409, .018, .32], [.071, .414, .039, .426], [.125, .417, .046, .457],
    [.325, .406, .043, .45], [.438, .402, .039, .416], [.477, .409, .022, .36],
  ]);
  const back = upholstered("y", [
    [.42, .442, .024, .340], [.487, .459, .043, .431], [.62, .472, .048, .447],
    [.81 + height, .493, .044, .453], [.965 + height, .511, .041, .421],
    [1.052 + height, .532, .036, .340], [1.083 + height, .538, .021, .255],
  ]);
  const shell = upholstered("y", [
    [.44, .477, .019, .33], [.56, .495, .026, .40], [.79 + height, .525, .024, .435],
    [.965 + height, .543, .025, .413], [1.062 + height, .561, .019, .32],
    [1.083 + height, .563, .012, .255],
  ]);
  const headrest = upholstered("y", [
    [.925 + height, .482, .020, .231], [.955 + height, .489, .032, .306],
    [1.054 + height, .504, .035, .31], [1.111 + height, .521, .023, .26],
    [1.123 + height, .526, .012, .202],
  ]);
  const lumbar = upholstered("y", [
    [.486, .423, .009, .20], [.555, .424, .019, .291],
    [.637, .435, .014, .293], [.725, .450, .008, .22],
  ]);
  const tray = moulding(.020, .210, .729, .008).rotateZ(-.125).translate(.555, .768 + height / 2, 0);
  const latch = new THREE.BoxGeometry(.015, .034, .113).translate(.582, .884 + height / 2, 0);
  const pocket = moulding(.025, .137, .674, .012).rotateZ(-.10).translate(.534, .541, 0);
  const belt = new THREE.BoxGeometry(.041, .011, .724).rotateY(-.1).translate(.285, .455, 0);
  const buckle = new THREE.BoxGeometry(.049, .014, .106).translate(.285, .465, .02);
  return seatTemplate([
    { geometry: cushion, tone: "detailSeatFabric" }, { geometry: back, tone: "detailSeatFabric" },
    { geometry: lumbar, tone: "detailSeatFabric" },
    { geometry: headrest, tone: "detailSeatAccent" }, { geometry: shell, tone: "detailDark" },
    { geometry: tray, tone: "detailPanel" }, { geometry: latch, tone: "detailSteel" },
    { geometry: pocket, tone: "detailDark" }, { geometry: belt, tone: "detailDark" },
    { geometry: buckle, tone: "detailSteel" },
  ]);
}

export function cabinArmrest(): CabinSeatPiece[] {
  return [
    { geometry: upholstered("x", [
      [.115, .603, .009, .014], [.14, .613, .019, .022], [.336, .621, .022, .022],
      [.464, .617, .020, .020], [.490, .610, .011, .015],
    ], 8), tone: "detailDark" },
    { geometry: moulding(.049, .179, .036, .009).rotateZ(-.14).translate(.435, .515, 0), tone: "detailSteel" },
  ];
}

/** Two floor attachments carry the shared seat-bank frame and cross tubes. */
export function cabinBankFrame(from: number, to: number): CabinSeatPiece[] {
  const pieces: CabinSeatPiece[] = [];
  const bar = (a: THREE.Vector3, b: THREE.Vector3, radius: number) => {
    const length = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(radius, radius, length, 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    pieces.push({ geometry: g, tone: "detailSteel" });
  };
  for (const z of [from, to]) {
    bar(new THREE.Vector3(.100, .034, z), new THREE.Vector3(.177, .365, z), .017);
    bar(new THREE.Vector3(.470, .034, z), new THREE.Vector3(.383, .365, z), .017);
    bar(new THREE.Vector3(.118, .096, z), new THREE.Vector3(.383, .365, z), .012);
    pieces.push({ geometry: moulding(.432, .028, .048, .006).translate(.285, .025, z), tone: "detailDark" });
  }
  for (const x of [.177, .383]) {
    bar(new THREE.Vector3(x, .365, from), new THREE.Vector3(x, .365, to), .019);
  }
  return seatTemplate(pieces);
}
