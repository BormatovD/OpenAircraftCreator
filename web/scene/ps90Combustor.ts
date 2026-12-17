import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { nacelleShell, type Profile } from "./fleetEngine.ts";
import type { EnginePiece } from "./shapes.ts";

type Finish = "hot" | "steel" | "brass" | "iron" | "dark";
const tubeCount = 12;

/** PS-90A §5.3, figs. 5.3–5.7. Counts and connections follow the
 * designer's description. Profiles and fitting dimensions are schematic. */
export function ps90Combustor(length: number, radius: number): EnginePiece[] {
  const x = (fraction: number) => fraction * length;
  const r = (fraction: number) => fraction * radius;
  const around = (index: number) => index * 2 * Math.PI / tubeCount;
  const station = (at: number, radial: number, angle: number) =>
    new THREE.Vector3(x(at), r(radial) * Math.cos(angle), r(radial) * Math.sin(angle));
  const parts: EnginePiece[] = [];
  function add(meshes: THREE.BufferGeometry[], tone: EnginePiece["tone"], finish: Finish, label: string, count?: number) {
    const geometry = meshes.length === 1 ? meshes[0] : mergeGeometries(meshes)!;
    if (meshes.length > 1) for (const mesh of meshes) mesh.dispose();
    geometry.name = label;
    geometry.userData.ps90Chamber = true;
    geometry.userData.apuFinish = finish;
    if (count !== undefined) geometry.userData.componentCount = count;
    parts.push({ geometry, tone, spin: null, offset: new THREE.Vector3(.25, 0, 0), label });
  }
  function shell(profile: Profile, from = 0, span = Math.PI * 2, resolution = 64) {
    return nacelleShell(profile, length, radius, from, span, resolution);
  }
  function wall(profile: Profile, thickness: number, from = 0, span = Math.PI * 2, resolution = 64) {
    const reverse = [...profile].reverse().map(([at, radial]) => [at, radial - thickness] as const);
    return shell([...profile, ...reverse, profile[0]], from, span, resolution);
  }
  function stem(a: THREE.Vector3, b: THREE.Vector3, radiusStart: number, radiusEnd = radiusStart, segments = 12) {
    const vector = b.clone().sub(a);
    const center = a.clone().lerp(b, .5);
    return new THREE.CylinderGeometry(r(radiusEnd), r(radiusStart), vector.length(), segments)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.normalize()))
      .translate(center.x, center.y, center.z);
  }

  const bodies: THREE.BufferGeometry[] = [], couplings: THREE.BufferGeometry[] = [];
  const injectors: THREE.BufferGeometry[] = [], feed: THREE.BufferGeometry[] = [];
  const canRadius = .51;
  for (let i = 0; i < tubeCount; i++) {
    const angle = around(i);
    // Telescoping neck, flared primary zone, stepped cooling liners and
    // reduced rear section. The inner contour leaves both ends open.
    const tube = wall([[.533,.044],[.539,.048],[.545,.092],[.553,.112],
      [.557,.112],[.558,.119],[.564,.119],[.565,.111],[.569,.111],
      [.570,.116],[.573,.116],[.574,.106],[.581,.106],[.587,.090]],
    .006, 0, Math.PI * 2, 32);
    bodies.push(tube.translate(0, r(canRadius), 0).rotateX(angle));
    const a = station(.565, canRadius, angle), b = station(.565, canRadius, around(i + 1));
    couplings.push(stem(a.clone().lerp(b, .36), a.clone().lerp(b, .64), .023));
    couplings.push(stem(a.clone().lerp(b, .47), a.clone().lerp(b, .53), .029));
    injectors.push(shell([[.522,.038],[.526,.038],[.526,.023],[.543,.018],
      [.548,.012],[.548,.005],[.536,.005],[.522,.013],[.522,.038]], 0, Math.PI * 2, 16)
      .translate(0, r(canRadius), 0).rotateX(angle));
    for (const [at, radial] of [[.527,.681],[.539,.695]]) {
      feed.push(stem(station(at, radial, angle), station(.529, canRadius + .015, angle), .008));
    }
  }
  add(bodies, "hot", "hot", "PS-90A-tubular-annular-flame-tubes", tubeCount);
  add(couplings, "hot", "iron", "PS-90A-crossfire-sleeves");
  add(injectors, "detailFuel", "brass", "PS-90A-12-fuel-injectors", tubeCount);

  // The stepped diffuser surrounds the burner entries. Both annular walls
  // of the gas collector receive the tube ends and taper toward the HPT.
  add([
    wall([[.519,.625],[.522,.625],[.522,.651],[.526,.651],[.529,.646]], .013),
    wall([[.519,.355],[.525,.355],[.527,.386],[.532,.386]], .011),
  ], "casing", "steel", "PS-90A-combustor-front-ring");
  add([
    wall([[.581,.655],[.586,.655],[.591,.633],[.597,.627],[.599,.630]], .009),
    wall([[.581,.405],[.588,.407],[.592,.421],[.599,.432]], .009),
  ], "hot", "hot", "PS-90A-annular-gas-collector");
  add([
    wall([[.525,.715],[.533,.719],[.552,.724],[.574,.726],[.590,.719],[.598,.696]], .010, Math.PI * .72, Math.PI * 1.36),
    wall([[.531,.353],[.558,.354],[.581,.372],[.595,.398]], .012),
  ], "casing", "iron", "PS-90A-combustor-casings");
  for (const [at, radial] of [[.527,.681],[.539,.695]]) {
    feed.push(new THREE.TorusGeometry(r(radial), r(.009), 10, 64).rotateY(Math.PI / 2).translate(x(at), 0, 0));
  }
  add(feed, "detailFuel", "brass", "PS-90A-two-circuit-fuel-manifold");

  const igniters: THREE.BufferGeometry[] = [], boots: THREE.BufferGeometry[] = [];
  for (const index of [2, 9]) {
    const angle = around(index);
    igniters.push(stem(station(.555,.57,angle), station(.555,.715,angle), .013,.021));
    igniters.push(stem(station(.555,.685,angle), station(.555,.712,angle), .029,.029,6));
    boots.push(stem(station(.555,.712,angle), station(.555,.744,angle), .019,.013));
  }
  add(igniters, "detailSteel", "steel", "PS-90A-two-igniters", 2);
  add(boots, "detailDark", "dark", "PS-90A-igniter-terminal-boots");
  return parts;
}
