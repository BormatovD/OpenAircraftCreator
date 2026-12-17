import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { EnginePiece } from "./shapes.ts";
import { nacelleShell, type Profile } from "./fleetEngine.ts";

/** Stationary engine structure. Inozemtsev et al., figs. 4.56–4.58 define
 * the separator and bearing frames: https://djvu.online/file/ab4NpVBGHoXq1
 * The three suspension stations match the scene pylon datums. Case
 * thickness, fittings and pipe routes are fitted to the scene. */
export function ps90aStructures(length: number, coreRadius: number,
  { spinnerX, lengthK, radiusK }: { spinnerX: number; lengthK: number; radiusK: number }): EnginePiece[] {
  const x = (station: number) => station * lengthK - spinnerX;
  const r = (radius: number) => radius * radiusK;
  const separator = x(1.87), compressor = x(2.77), rear = x(4.49);
  const parts: EnginePiece[] = [];
  const add = (geometry: THREE.BufferGeometry, tone: EnginePiece["tone"], label: string, count?: number) => {
    geometry.name = label;
    if (label === "PS-90A-compressor-case" || label.startsWith("PS-90A-compressor-joint"))
      geometry.userData.ps90Stage = "hpc";
    if (count !== undefined) geometry.userData.componentCount = count;
    parts.push({ geometry, tone, label, spin: null, offset: new THREE.Vector3(.12, 0, 0) });
  };
  const annulus = (station: number, inner: number, outer: number, width: number) => {
    const a = station - width / 2, b = station + width / 2;
    return nacelleShell([[a, inner], [a, outer], [b, outer], [b, inner], [a, inner]], 1, 1);
  };
  const shell = (profile: Profile) => {
    const inner = [...profile].reverse().map(([at, radius]) => [at, radius - r(.015)] as const);
    // Keep an open sector toward +Z for the compressor, chamber and turbine.
    return nacelleShell([...profile, ...inner, profile[0]], 1, 1, Math.PI * .72, Math.PI * 1.36);
  };
  const merge = (pieces: THREE.BufferGeometry[]) => {
    const geometry = mergeGeometries(pieces)!;
    for (const piece of pieces) piece.dispose();
    return geometry;
  };
  add(shell([[x(1.23), r(.975)], [x(1.35), r(.977)], [x(1.46), r(.988)], [x(1.73), r(.987)], [x(1.92), r(.985)]]),
    "detailSteel", "PS-90A-fan-case");
  parts[parts.length-1].geometry.userData.ps90Fan = true;
  // Split flanges follow the same open sector as the casing. Fastener
  // spacing is illustrative, independent of the number of rotor blades.
  const joint = (station: number, radius: number, name: string) => {
    const outer = radius + r(.034);
    const flange = nacelleShell([[station-.018,radius-.006],[station-.018,outer],
      [station-.002,outer],[station,outer-.006],[station+.002,outer],
      [station+.018,outer],[station+.018,radius-.006],[station-.018,radius-.006]],
      1,1,.72*Math.PI,1.36*Math.PI);
    const count = Math.round(radius*1.36*Math.PI/r(.097));
    const heads: THREE.BufferGeometry[] = [];
    for (let k=0;k<count;k++) {
      const angle = Math.PI*(.72+1.36*(k+.5)/count);
      heads.push(new THREE.CylinderGeometry(r(.011),r(.011),.055,6)
        .rotateZ(Math.PI/2).translate(station,radius+r(.017),0).rotateX(angle));
    }
    flange.userData.apuFinish = "iron";
    const bolts=merge(heads);
    bolts.userData.apuFinish = "steel";
    if(name==="fan")flange.userData.ps90Fan=bolts.userData.ps90Fan=true;
    add(flange,"detailSteel","PS-90A-"+name+"-joint");
    add(bolts,"detailSteel","PS-90A-"+name+"-joint-fasteners");
  };
  joint(x(1.46),r(.988),"fan");
  joint(x(2.46),coreRadius*.87,"compressor");
  joint(length*.619,coreRadius*.77,"hpt");
  joint(length*.674,coreRadius*.81,"lpt");
  add(shell([[separator, r(.62)], [x(2.14), coreRadius * .96],
    [x(2.46), coreRadius * .87], [compressor, coreRadius * .78],
    [length * .522, coreRadius * .75]]), "detailSteel", "PS-90A-compressor-case");
  add(shell([[length * .526, coreRadius * .73], [length * .584, coreRadius * .75],
    [length * .619, coreRadius * .77], [length * .674, coreRadius * .81],
    [length * .77, coreRadius * .93], [rear, r(.531)]]), "detailSteel", "PS-90A-hot-section-case");

  const rings = [
    { station: separator, inner: r(.594), outer: r(.629), width: .075, name: "separator-suspension-flange" },
    { station: compressor, inner: Math.max(coreRadius * .69, r(.347)), outer: Math.max(coreRadius * .79, r(.391)), width: .058, name: "compressor-suspension-flange" },
    { station: rear, inner: r(.503), outer: r(.541), width: .065, name: "rear-suspension-flange" },
  ];
  for (const { station, inner, outer, width, name } of rings) {
    add(annulus(station, inner, outer, width * lengthK), "detailSteel", "PS-90A-" + name);
  }

  const frameRib = (station: number, start: number, end: number, azimuth: number, lean: number) => {
    const chord = .135 * lengthK;
    const profile = new THREE.Shape();
    profile.moveTo(-chord / 2, 0);
    profile.quadraticCurveTo(-chord * .4, r(.018), 0, r(.022));
    profile.quadraticCurveTo(chord * .28, r(.018), chord / 2, 0);
    profile.quadraticCurveTo(chord * .32, -r(.017), 0, -r(.020));
    profile.quadraticCurveTo(-chord * .4, -r(.018), -chord / 2, 0);
    const rib = new THREE.ExtrudeGeometry(profile, { depth: end - start, bevelEnabled: false, curveSegments: 3 });
    const pos = rib.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + lean * pos.getZ(i) / (end - start));
    rib.computeVertexNormals();
    return rib.rotateX(-Math.PI / 2).translate(station, start, 0).rotateX(azimuth);
  };
  const bypass: THREE.BufferGeometry[] = [], core: THREE.BufferGeometry[] = [], exhaust: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    bypass.push(frameRib(separator, r(.62), r(.975), a, 0));
    for (const side of [-1, 1]) bypass.push(frameRib(separator, r(.62), r(.975), a + side * .24, side * r(.075)));
  }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    core.push(frameRib(separator - .074 * lengthK, r(.31), r(.57), a, 0));
    exhaust.push(frameRib(rear, r(.26), r(.51), a, 0));
  }
  add(merge(bypass), "detailSteel", "PS-90A-separator-bypass-struts", bypass.length);
  add(merge(core), "detailSteel", "PS-90A-separator-core-struts", core.length);
  add(merge(exhaust), "detailSteel", "PS-90A-rear-bearing-struts", exhaust.length);
  add(annulus(rear, r(.153), r(.267), .146 * lengthK), "detailSteel", "PS-90A-rear-bearing-carrier");

  // A single lower gearbox serves the engine accessories (RTE 072.33).
  const cover = new THREE.CylinderGeometry(r(.125), r(.125), .057 * lengthK, 24)
    .rotateZ(Math.PI / 2).translate(separator - .17 * lengthK, -r(.82), 0);
  add(merge([
    new THREE.BoxGeometry(.29 * lengthK, r(.20), r(.43)).translate(separator, -r(.84), 0),
    new THREE.BoxGeometry(.31 * lengthK, r(.155), r(.408)).translate(separator, -r(.90), 0),
    new THREE.BoxGeometry(.124 * lengthK, r(.103), r(.23)).translate(separator, -r(.705), 0),
    cover,
  ]), "detailSteel", "PS-90A-lower-accessory-gearbox");
  const pipe = (points: [number, number, number][], radius: number) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map(([at, y, z]) => new THREE.Vector3(x(at), r(y), r(z)))), 30, r(radius), 8, false);
  add(merge([
    pipe([[1.88,-.73,.19],[2.05,-.647,.225],[2.25,-.46,.24],[2.54,-.27,.295],[2.77,-.18,.347]],.012),
    pipe([[1.85,-.71,-.18],[2.09,-.60,-.23],[2.29,-.45,-.22],[2.59,-.34,-.24],[2.79,-.23,-.33]],.011),
    pipe([[4.45,-.39,.31],[4.32,-.48,.29],[4.17,-.455,.20],[4.02,-.43,.19]],.009),
  ]), "detailFuel", "PS-90A-oil-lines-schematic");
  return parts;
}
