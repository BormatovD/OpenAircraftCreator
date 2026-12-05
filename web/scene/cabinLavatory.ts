import * as THREE from "three";
import type { CabinServicePiece } from "./cabinServiceGeometry.ts";

type RimSection = [height: number, halfWidth: number, halfDepth: number, offsetX?: number, offsetZ?: number];

// A path through the section can run up the outside and back down the inside.
// This keeps the visible cavities open and gives the moulded edges a real radius.
function moulding(sections: RimSection[], exponent = 1, close = false): THREE.BufferGeometry {
  const sides = 16;
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (const [ring, [y, rx, rz, x = 0, z = 0]] of sections.entries()) {
    for (let side = 0; side < sides; side++) {
      const angle = 2 * Math.PI * side / sides;
      const u = Math.cos(angle), v = Math.sin(angle);
      positions.push(x + rx * Math.sign(u) * Math.abs(u) ** exponent, y,
        z + rz * Math.sign(v) * Math.abs(v) ** exponent);
      uv.push(side / sides, ring / (sections.length - 1));
      if (ring === 0) continue;
      const a = (ring - 1) * sides + side;
      const b = (ring - 1) * sides + (side + 1) % sides;
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  if (close) {
    for (const ring of [0, sections.length - 1]) {
      const [y, , , x = 0, z = 0] = sections[ring];
      const center = positions.length / 3;
      positions.push(x, y, z);
      uv.push(.5, .5);
      for (let side = 0; side < sides; side++) {
        const a = ring * sides + side, b = ring * sides + (side + 1) % sides;
        if (ring === 0) indices.push(center, a, b);
        else indices.push(center, b, a);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Schematic lavatory. Local x is longitudinal and local z starts at the aisle. */
export function cabinLavatory(width: number, depth: number, height: number): CabinServicePiece[] {
  const pieces: CabinServicePiece[] = [];
  const add = (geometry: THREE.BufferGeometry, tone: CabinServicePiece["tone"], feature: string) => {
    pieces.push({ geometry, tone, feature });
  };
  const box = (feature: string, tone: CabinServicePiece["tone"], x0: number, x1: number,
    y0: number, y1: number, z0: number, z1: number) => {
    add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0)
      .translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), tone, feature);
  };
  const pin = (feature: string, tone: CabinServicePiece["tone"], radius: number, length: number,
    x: number, y: number, z: number, turnX = 0) => {
    add(new THREE.CylinderGeometry(radius, radius, length, 10).rotateX(turnX).translate(x, y, z), tone, feature);
  };
  const scaleY = height / 1.94;
  const y = (m: number) => m * scaleY;

  // Keep the aisle opening, roof, and the forward end of the left partition clear.
  const section = depth * .71;
  box("enclosure", "detailDark", 0, width, 0, y(.026), 0, depth);
  box("enclosure", "detailPanel", 0, .034, y(.026), y(.36), .035, section);
  box("enclosure", "detailPanel", 0, .034, y(.026), height, section, depth - .034);
  box("enclosure", "detailPanel", width - .034, width, y(.026), height, .035, depth - .034);
  // Sample the rear panel through its height so it follows the hull instead
  // of leaning into the fixtures between its bottom and top corners.
  const backWallHeight = height - y(.026);
  add(new THREE.BoxGeometry(width, backWallHeight, .034, 3, 10, 1)
    .translate(width / 2, height - backWallHeight / 2, depth - .017), "detailPanel", "enclosure");
  box("door", "detailSteel", .018, .075, y(.026), y(1.9), 0, .036);
  box("door", "detailPanel", width - .084, width, y(.026), y(1.9), 0, .036);
  box("door", "detailSteel", width - .084, width - .072, y(.026), y(1.86), 0, .049);
  box("door", "detailSteel", .075, width - .084, y(.026), y(.034), .012, .049);

  // Two leaves stowed inside the frame in a fixed folded position.
  const leafHeight = y(1.83);
  const leafCenterY = y(.048) + leafHeight / 2;
  add(new THREE.BoxGeometry(.023, leafHeight, .125).rotateY(-.1).translate(.062, leafCenterY, .102), "detailPanel", "door");
  add(new THREE.BoxGeometry(.023, leafHeight, .125).rotateY(.1).translate(.063, leafCenterY, .231), "detailPanel", "door");
  pin("door", "detailSteel", .009, leafHeight, .065, leafCenterY, .166);
  box("door", "detailDark", .073, .082, y(.88), y(1.038), .245, .281);
  box("door", "detailSteel", .080, .101, y(.924), y(1.002), .248, .272);
  box("door", "detailDark", width - .065, width - .016, y(1.55), y(1.603), .001, .037);
  box("door", "detailAir", width - .059, width - .022, y(1.561), y(1.592), 0, .003);

  const toiletX = .458 * width;
  const toiletZ = depth - .382;
  const toilet = (sections: RimSection[], tone: CabinServicePiece["tone"]) => {
    add(moulding(sections).scale(1, scaleY, 1).translate(toiletX, 0, toiletZ), tone, "toilet");
  };
  toilet([
    [.026, .116, .117, 0, .042], [.054, .131, .134, 0, .042], [.176, .126, .124, 0, .053],
    [.259, .132, .155, 0, .042], [.348, .174, .204], [.406, .186, .218], [.422, .176, .217],
  ], "detailPanel");
  toilet([
    [.422, .176, .217], [.429, .184, .222], [.447, .184, .222], [.459, .171, .207],
    [.459, .139, .171], [.45, .126, .156], [.424, .124, .153],
  ], "detailPanel");
  toilet([
    [.424, .124, .153], [.403, .121, .147], [.351, .096, .112, 0, .014],
    [.314, .059, .070, 0, .026], [.302, .028, .035, 0, .033],
  ], "detailSteel");
  pin("toilet", "detailDark", .029, y(.008), toiletX, y(.301), toiletZ + .033);
  // Raised lid and hinge leave the rim and bowl visible from the doorway.
  add(moulding([[-.011, .129, .151], [-.005, .150, .168], [.009, .150, .168], [.016, .137, .155]], 1, true)
    .rotateX(Math.PI * .44).translate(toiletX, y(.591), toiletZ + .178), "detailPanel", "toilet");
  box("toilet", "detailSteel", toiletX - .102, toiletX + .102, y(.42), y(.447), toiletZ + .163, toiletZ + .214);
  box("toilet", "detailPanel", toiletX - .154, toiletX + .154, y(.026), y(.422), toiletZ + .168, depth - .050);
  box("flush", "detailDark", toiletX - .065, toiletX + .065, y(.84), y(.929), depth - .050, depth - .033);
  pin("flush", "detailSteel", .028, .010, toiletX, y(.882), depth - .053, Math.PI / 2);

  const sinkX = width - .211;
  const sinkZ = .31 * depth;
  const sink = (sections: RimSection[], tone: CabinServicePiece["tone"], exponent = 1) => {
    add(moulding(sections, exponent).scale(1, scaleY, 1).translate(sinkX, 0, sinkZ), tone, "sink");
  };
  box("sink", "detailPanel", sinkX - .135, width - .034, y(.124), y(.743), sinkZ - .151, sinkZ + .188);
  box("waste", "detailDark", sinkX - .143, sinkX - .134, y(.622), y(.721), sinkZ - .086, sinkZ + .088);
  box("waste", "detailSteel", sinkX - .144, sinkX - .142, y(.634), y(.700), sinkZ - .071, sinkZ + .072);
  sink([
    [.741, .143, .188], [.770, .144, .190], [.787, .167, .219], [.823, .168, .222], [.842, .150, .209],
    [.842, .106, .138, -.029], [.828, .099, .132, -.029],
  ], "detailAir", .53);
  sink([
    [.828, .099, .132, -.029], [.791, .083, .109, -.029],
    [.755, .043, .063, -.029], [.747, .016, .022, -.029],
  ], "detailPanel", .53);
  pin("sink", "detailSteel", .019, y(.007), sinkX - .029, y(.745), sinkZ);
  pin("sink", "detailDark", .008, y(.004), sinkX - .029, y(.750), sinkZ);

  const tapPoints = [
    [sinkX + .112, y(.850)], [sinkX + .112, y(.967)], [sinkX + .102, y(.987)],
    [sinkX + .069, y(.995)], [sinkX + .024, y(.995)], [sinkX + .005, y(.973)],
  ].map(([x, h]) => new THREE.Vector3(x, h, sinkZ));
  pin("faucet", "detailDark", .030, y(.014), sinkX + .112, y(.848), sinkZ);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tapPoints), 10, .016, 8, false), "detailSteel", "faucet");
  pin("faucet", "detailDark", .015, y(.008), sinkX + .005, y(.970), sinkZ);

  const mirror = (features: RimSection[], tone: CabinServicePiece["tone"]) => {
    add(moulding(features, .32, true).rotateZ(Math.PI / 2).scale(1, scaleY, 1)
      .translate(width - .038, y(1.327), sinkZ), tone, "mirror");
  };
  mirror([[0, .254, .180], [.014, .251, .178]], "detailDark");
  mirror([[.014, .222, .155], [.017, .222, .155]], "detailAir");
  box("mirror", "detailPanel", width - .060, width - .040, y(1.552), y(1.574), sinkZ - .122, sinkZ + .122);
  return pieces;
}
