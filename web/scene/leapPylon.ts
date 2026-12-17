import * as THREE from "three";
import type { NacelleSegment } from "./shapes.ts";

export type PylonWingSkin = (chord: number, localZ: number, upper: boolean) => THREE.Vector3;

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** External fit to the installed LEAP-1A surfaces, in metres aft of the inlet.
 * Airbus AC 2-12-0 describes the nacelle envelope. The aft fairing over the
 * primary exhaust follows the arrangement in Airbus ISI 54.56.00008. The
 * cross-sections and blends are visual estimates. */
export function leapPylon(segments: NacelleSegment[], kx: number, kr: number,
  nose: number, width: number, wingSkin: PylonWingSkin) {
  const wingNose = wingSkin(0, 0, true);
  const wingChord = wingSkin(1, 0, true).x - wingNose.x;
  const core = segments.find(seg => seg.id === "coreCowl")!;
  core.geometry.computeBoundingBox();
  const coreEnd = core.geometry.boundingBox!.max.x;
  const skinMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const skins = segments.filter(seg => seg.id === "inlet" || seg.id === "fanCowl" ||
    seg.id === "coreCowl" || seg.geometry.userData.reverserMotion?.role === "frame");
  const skinMeshes = skins.map(seg => new THREE.Mesh(seg.geometry, skinMaterial));
  // Offset from the lathe seam so the ray meets the crown inside a face.
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 5 * kr, .001 * kr), new THREE.Vector3(0, -1, 0));
  const crown = (x: number) => {
    ray.ray.origin.x = x;
    return ray.intersectObjects(skinMeshes).find(hit => hit.point.y > 0)?.point.y ?? .47 * kr;
  };
  // Fade the trailing edge inside the fixed wing box. A bounded chord fraction
  // keeps the tail in the box when wing area, span or engine size are edited.
  const end = clamp(coreEnd + .45 * kx, wingNose.x + .26 * wingChord, wingNose.x + .53 * wingChord);
  const tailStart = Math.min(coreEnd, lerp(wingNose.x, end, .64));
  const reverserFrame = skins.find(seg => seg.geometry.userData.reverserMotion?.role === "frame")!;
  reverserFrame.geometry.computeBoundingBox();
  const bypassEnd = reverserFrame.geometry.boundingBox!.max.x;
  const bypassRadius = crown(bypassEnd - .001 * kx);
  const foreLength = Math.max(.05 * kx, wingNose.x - nose);
  const shoulder = nose + .45 * foreLength;
  const upperBury = .024 * kr;
  const lowerBury = .014 * kr;
  const noseCrown = crown(nose);
  const shoulderCrown = crown(shoulder);
  const positions: number[] = [], indices: number[] = [];
  const count = 112, sides = 48;

  function boxAt(x: number, z: number) {
    const le = wingSkin(0, z, true);
    const te = wingSkin(1, z, true);
    const f = clamp((x - le.x) / (te.x - le.x), 0, 1);
    const lower = wingSkin(f, z, false).y;
    const upper = wingSkin(f, z, true).y;
    return lerp(lower, upper, .38);
  }

  for (let i = 0; i <= count; i++) {
    const t = .5 - .5 * Math.cos(Math.PI * i / count);
    const x = lerp(nose, end, t);
    const r = crown(x);
    const foreT = clamp((x - nose) / foreLength, 0, 1);
    const noseBlend = smoothstep(foreT,0,.33);
    const tailBlend = smoothstep(x, tailStart, end);
    const halfWidth = width * lerp(.035, 1, noseBlend) * lerp(1, .055, tailBlend);
    // The aft lower surface passes behind the fixed bypass lip to the
    // core-side fairing and then rounds up into the wing.
    const aftFloor = lerp(bypassRadius, r, smoothstep(x, bypassEnd, bypassEnd + .42 * kx));
    const baseFloor = (x < bypassEnd ? r : aftFloor) - lowerBury;
    const fairingRoof = lerp(noseCrown - .002 * kr, shoulderCrown + .19 * kr, smoothstep(foreT, 0, .45));
    for (let j = 0; j < sides; j++) {
      const a = 2 * Math.PI * j / sides;
      const vertical = Math.cos(a), lateral = Math.sin(a);
      const height = .5 + .5 * Math.sign(vertical) * Math.abs(vertical) ** .61;
      const z = halfWidth * Math.sign(lateral) * Math.abs(lateral) ** .76 * lerp(.88, 1.15, height);
      const le = wingSkin(0, z, true);
      const seatStart = le.x + .065 * kx;
      const seat = boxAt(Math.max(x, seatStart), z);
      const intoWing = smoothstep(x, nose + .53 * foreLength, seatStart);
      const radialInset = Math.hypot(baseFloor, z) - baseFloor;
      const roof = lerp(fairingRoof - radialInset*(1-smoothstep(foreT,0,.33)), seat, intoWing);
      const floor = Math.min(roof - .012 * kr,
        lerp(baseFloor - radialInset, seat - upperBury, tailBlend));
      positions.push(x, lerp(floor, roof, height), z);
      if (i < count) {
        const a = i * sides + j, b = i * sides + (j + 1) % sides;
        indices.push(a, b, b + sides, a, b + sides, a + sides);
      }
    }
  }
  for (const end of [0, count]) {
    const base = end * sides, center = positions.length / 3;
    const roof = positions[3 * base + 1], floor = positions[3 * (base + sides / 2) + 1];
    positions.push(positions[3 * base], (roof + floor) / 2, 0);
    for (let j = 0; j < sides; j++) {
      const a = base + j, b = base + (j + 1) % sides;
      if (end === 0) indices.push(center, b, a);
      else indices.push(center, a, b);
    }
  }
  skinMaterial.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.userData.fairingProfile = "leap1a";
  return geometry;
}
