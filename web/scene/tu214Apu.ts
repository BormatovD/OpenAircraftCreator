import { apuFlange } from "./apuFlange.ts";
import { axle, batch, bentLine, generatorAssembly, inletActuator, mountAssembly, roundedCase, shellProfile, sealRing, skinRoute, routedLine, caseFittings, boltedCover, type ApuFinish } from "./apuInstallationHardware.ts";
// Passenger Tu-214 / TA-12-60 inspection envelope. See docs/aggregates/tu214-apu.md.
// The package is deliberately independent of the aircraft mass estimator.
import * as THREE from "three";
import { type FuselageShape, fuselageHalfWidthAt, fuselageSection } from "./shapes.ts";

export interface ApuDoorMotion {
  pivot: THREE.Vector3;
  axis: THREE.Vector3;
  /** Full inspection opening, radians; not a certified actuator limit. */
  angle: number;
}

export interface Tu214ApuOpening {
  x0: number; x1: number; y0: number; y1: number; side: -1 | 1;
}

export interface Tu214ApuPackage {
  internal: THREE.BufferGeometry[];
  external: THREE.BufferGeometry[];
  variant: string;
  intakeOpenings: Tu214ApuOpening[];
  exhaustX: number;
  camera: { target: THREE.Vector3; direction: THREE.Vector3; distanceM: number };
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Published legacy TA-12-60 delivery envelope; contour and installed plumbing are estimates. */
export const TU214_APU_ENVELOPE = { lengthM: 1.588, widthM: .682, heightM: .718 } as const;

function tagged(g: THREE.BufferGeometry, role: string, layer: "internal" | "external", tone = "detailSteel") {
  g.name = `tu214-apu-${role}`;
  Object.assign(g.userData, { apuRole: role, apuLayer: layer, apuVariant: "TA-12-60", tone });
  return g;
}

function cylinder(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, open = false) {
  const delta = b.clone().sub(a), center = a.clone().lerp(b, .5);
  const g = new THREE.CylinderGeometry(r1, r0, delta.length(), 32, 1, open);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), delta.normalize()));
  return g.translate(center.x, center.y, center.z);
}

function faces(points: THREE.Vector3[][]) {
  const coords: number[] = [];
  for (const q of points) for (let i = 1; i + 1 < q.length; i++) coords.push(...q[0].toArray(), ...q[i].toArray(), ...q[i + 1].toArray());
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
  g.computeVertexNormals();
  return g;
}

function layout(f: FuselageShape) {
  // Both barrel inserts precede this complete, unscaled tail package.
  const startX = f.lengthM - 3.35, endX = startX + TU214_APU_ENVELOPE.lengthM;
  const axisY = fuselageSection(f, startX + .8).cy;
  const x0 = startX + .10, x1 = startX + .94;
  const y0 = axisY + .10, y1 = axisY + .61;
  return { startX, endX, axisY, exhaustX: f.lengthM - .32,
    openings: ([-1, 1] as const).map(side => ({ x0, x1, y0, y1, side })) };
}

function skinPoint(f: FuselageShape, x: number, y: number, side: number, offset = 0) {
  return v(x, y, side * (fuselageHalfWidthAt(f, x, y) + offset));
}

/** A curved closed panel, with its real fuselage surface in the closed pose. */
function intakePanel(f: FuselageShape, o: Tu214ApuOpening, inset = .012) {
  const quads: THREE.Vector3[][] = [];
  const point = (i: number, j: number, offset: number) => skinPoint(f,
    THREE.MathUtils.lerp(o.x0 + inset, o.x1 - inset, i / 12),
    THREE.MathUtils.lerp(o.y0 + inset, o.y1 - inset, j / 8), o.side, offset);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) {
    quads.push([point(i, j, .008), point(i + 1, j, .008), point(i + 1, j + 1, .008), point(i, j + 1, .008)]);
    quads.push([point(i, j, -.012), point(i, j + 1, -.012), point(i + 1, j + 1, -.012), point(i + 1, j, -.012)]);
  }
  for (const i of [0, 12]) for (let j = 0; j < 8; j++)
    quads.push([point(i, j, .008), point(i, j + 1, .008), point(i, j + 1, -.012), point(i, j, -.012)]);
  for (const j of [0, 8]) for (let i = 0; i < 12; i++)
    quads.push([point(i, j, .008), point(i + 1, j, .008), point(i + 1, j, -.012), point(i, j, -.012)]);
  return faces(o.side===1 ? quads : quads.map(q=>q.reverse()));
}

/** Rectangular-to-round duct wall; open at both ends so the inlet is inspectable. */
function intakeDuct(f: FuselageShape, o: Tu214ApuOpening, end: THREE.Vector3) {
  const cx=(o.x0+o.x1)/2,cy=(o.y0+o.y1)/2;
  const halfX=(o.x1-o.x0)/2,halfY=(o.y1-o.y0)/2;
  const rings=Array.from({length:7},(_,i)=>Array.from({length:40},(_,j)=>{
    const a=2*Math.PI*(j+.5)/40;
    const c=Math.cos(a),s=Math.sin(a), square=1/Math.max(Math.abs(c),Math.abs(s));
    const x=cx+halfX*c*square, y=cy+halfY*s*square;
    const start=skinPoint(f,x,y,o.side,-.012);
    const target=v(end.x+.19*c,end.y+.17*s,end.z);
    const depth=i/6,progress=THREE.MathUtils.smoothstep(depth,0,1);
    return v(THREE.MathUtils.lerp(start.x,target.x,progress),
      THREE.MathUtils.lerp(start.y,target.y,progress),THREE.MathUtils.lerp(start.z,target.z,depth));
  }));
  const quads:THREE.Vector3[][]=[];
  for(let i=1;i<rings.length;i++)
    for(let j=0;j<rings[i].length;j++){
      const k=(j+1)%rings[i].length;
      const quad=[rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]];
      quads.push(o.side===1?quad:quad.reverse());
    }
  return faces(quads);

}

/** Build only with the Tu-214 shape set selected, as with fuselageGeometry(). */
export function tu214Apu(f: FuselageShape): Tu214ApuPackage {
  const { startX: x, endX, axisY: y, exhaustX, openings } = layout(f);
  const internal: THREE.BufferGeometry[] = [], external: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, role: string, tone = "detailSteel", finish?: ApuFinish) => {
    const part=tagged(g,role,"internal",tone);
    if(finish)part.userData.apuFinish=finish;
    internal.push(part);
  };
  const addDetail: Parameters<typeof generatorAssembly>[0]=(g,name,role,tone,finish)=>{
    const part=tagged(g,name,"internal",tone);
    part.userData.apuRole=role;
    if(finish)part.userData.apuFinish=finish;
    internal.push(part);
  };
  // External outline reconstructed within the legacy TA-12-60 catalogue
  // envelope (1588 × 682 × 718 mm). Installed services can extend beyond it.
  add(shellProfile(x,y,0,[[.29,.214],[.312,.226],[.352,.231],[.378,.223],[.464,.226],[.566,.236],
    [.601,.244],[.626,.249],[.666,.249],[.688,.243],[.76,.245]]),"compressor-case","detailSteel","alloy");
  add(shellProfile(x,y,0,[[.755,.247],[.773,.269],[.798,.282],[.833,.285],[.856,.276],
    [.998,.271],[1.034,.282],[1.076,.276],[1.124,.258],[1.16,.245]]),"combustor-case","detailPanel","hot");
  add(shellProfile(x,y,0,[[1.16,.245],[1.178,.248],[1.213,.240],[1.251,.225],[1.286,.228],
    [1.328,.216],[1.401,.203],[1.447,.199],[1.474,.200],[1.513,.193],[endX-x,.19]]),"turbine-case","detailSteel","hot");
  add(shellProfile(x,y-.03,0,[[.04,.201],[.052,.216],[.079,.217],[.102,.203],[.238,.207],
    [.248,.216],[.278,.226],[.305,.225],[.32,.219]]),"accessory-gearbox","detailPanel","alloy");
  add(roundedCase(x+.196,y-.215,-.009,.231,.081,.278,.022),"accessory-sump","detailPanel","iron");
  boltedCover(addDetail,"accessory-sump",v(x+.196,y-.173,-.009),.187,.237);
  const tieRods=[];
  for(let i=0;i<12;i++){
    const a=2*Math.PI*i/12;
    tieRods.push(bentLine(skinRoute(x,y,0,[[.82,.287,a],[.93,.281,a],[1.035,.285,a],[1.14,.258,a]]),.0046));
  }
  add(batch(tieRods),"combustor-shell-tie-rods","detailSteel","iron");
  add(batch([sealRing(x+.397,y,0,.228),sealRing(x+.684,y,0,.248),sealRing(x+1.106,y,0,.270),
    sealRing(x+1.412,y,0,.209)]),"transport-case-seams","detailDark","iron");
  caseFittings(addDetail,"compressor-monitor",x+.618,y,0,.249,[.81,2.50,4.76]);
  caseFittings(addDetail,"combustor-injector",x+1.044,y,0,.280,[.12,1.08,2.03,3.04,4.13,5.17]);
  generatorAssembly(addDetail,x,x+.54,y-.225,.155,.112,"tau");
  add(cylinder(v(x + .05, y - .135, -.19), v(x + .42, y - .135, -.19), .09), "starter");
  add(batch([cylinder(v(x+.052,y-.135,-.19),v(x+.084,y-.135,-.19),.101),
    cylinder(v(x+.35,y-.135,-.19),v(x+.392,y-.135,-.19),.100)]),"starter-collars");
  add(roundedCase(x+.22,y-.064,-.237,.116,.061,.092,.008),"starter-terminal","detailDark","iron");
  boltedCover(addDetail,"starter-terminal",v(x+.22,y-.032,-.237),.089,.061);
  routedLine(addDetail,"starter-loom","starter-loom",[v(x+.173,y-.038,-.246),v(x+.146,y-.017,-.284),
    v(x+.186,y+.017,-.298),v(x+.318,y+.047,-.291)],.006,"dark");
  // Generic supported oil service volume; not a named oil-tank installation.
  add(roundedCase(x+.57,y+.235,-.09,.24,.18,.21,.036),"oil-service-volume","detailPanel","paint");
  add(roundedCase(x+.57,y+.323,-.09,.201,.012,.163,.006),"oil-service-cover","detailSteel","alloy");
  boltedCover(addDetail,"oil-service",v(x+.57,y+.331,-.09),.169,.126);
  add(axle(v(x+.525,y+.321,-.071),v(x+.525,y+.342,-.071),.026,.028,12),"oil-filler-cap","detailSteel","brass");
  for (const [i,dx] of [.31,.74,1.16,1.51].entries()){
    const g=apuFlange(x+dx,y,[.236,.266,.268,.218][i],.027);
    addDetail(g,`case-flange-${i}`,"case-flange","detailSteel","steel");
  }
  for (const dx of [.38, 1.32]) for (const side of [-1, 1]) {
    const base = v(x + dx, y - .42, side * .37);
    mountAssembly(addDetail,`cradle-${dx}-${side}`,v(x+dx+.10,y-.14,side*.18),base,false);
  }
  const p=(u:number,dy:number,z:number)=>v(x+u,y+dy,z);
  routedLine(addDetail,"bleed-duct","bleed-duct",[p(.82,.285,0),p(.83,.348,.09),p(.66,.407,.115),p(.24,.407,.115),p(.07,.37,.11)],.049,"steel",[]);
  add(axle(p(.34,.407,.115),p(.53,.407,.115),.067),"bleed-shutoff-valve","detailPanel");
  add(roundedCase(x+.43,y+.388,.184,.094,.081,.072,.012),"bleed-valve-actuator","detailDark");
  routedLine(addDetail,"oil-supply-line","oil-supply-line",skinRoute(x,y,0,
    [[.23,.298,-2.14],[.37,.282,-2.19],[.62,.294,-2.19],[.89,.313,-2.46]]),.010,"steel");
  routedLine(addDetail,"oil-scavenge-line","oil-scavenge-line",skinRoute(x,y,0,
    [[1.37,.241,-2.38],[1.19,.282,-2.48],[.92,.309,-2.50],[.62,.294,-2.19]]),.010,"steel");
  add(roundedCase(x+.58,y-.15,.231,.142,.118,.10,.019),"fuel-metering-block","detailPanel","iron");
  const fuelClock=1.08;
  routedLine(addDetail,"fuel-manifold","fuel-manifold",
    [p(.56,-.13,.277),p(.63,-.06,.290),...skinRoute(x,y,0,[[.67,.297,1.74],[.83,.329,1.36],[1.044,.311,fuelClock]])],
    .008,"brass");
  for(const [i,clock] of [2.03,4.13,5.17].entries()){
    const trace=skinRoute(x,y,0,[[1.044,.306,clock],[.91,.307,clock],[.75,.274,clock+.095],
      [.618,.275,clock+.14],[.481,.263,clock+.12]]);
    routedLine(addDetail,`case-signal-loom-${i}`,"routed-sensor-lead",trace,.0045,"dark");
  }
  caseFittings(addDetail,"starter-loom-anchor",x+.318,y,0,.275,[-1.42]);
  const collectorY=y+.08;
  add(shellProfile(x,collectorY,0,[[.332,.218],[.357,.234],[.407,.236],[.45,.220]]),
    "intake-collector","detailSteel","iron");
  add(batch([sealRing(x+.351,collectorY,0,.231,.009),sealRing(x+.443,collectorY,0,.222,.008)]),
    "intake-collector-bands","detailSteel","steel");
  for (const o of openings) {
    const side = o.side;
    add(intakeDuct(f, o, v(x + .34, y + .08, side * .22)), `intake-duct-${side}` , "detailDark");
    const door = tagged(intakePanel(f, o), `intake-door-${side}`, "external", "detailPanel");
    const motion: ApuDoorMotion = { pivot: skinPoint(f, o.x1 - .012, (o.y0 + o.y1) / 2, side), axis: v(0, 1, 0), angle: side * Math.PI / 3 };
    door.userData.apuDoor = motion;
    external.push(door);
    for(const dy of [-.123,.123]){
      const position=motion.pivot.clone().addScaledVector(motion.axis,dy);
      external.push(tagged(axle(position.clone().addScaledVector(motion.axis,-.027),
        position.clone().addScaledVector(motion.axis,.027),.015),`intake-hinge-${side}-${dy}`,"external"));
    }
    inletActuator((g,name,role,tone)=>{
      const part=tagged(g,name,"external",tone);
      part.userData.apuRole=role;
      external.push(part);
    },motion,skinPoint(f,o.x1+.067,o.y0+.13,side,-.21),
      skinPoint(f,o.x1-.203,o.y0+.13,side,-.021),`intake-actuator-${side}`);
    // A thin visible reveal follows the aperture; no black decal over intact skin.
    const rim = faces([[skinPoint(f, o.x0, o.y0, side, .006), skinPoint(f, o.x1, o.y0, side, .006), skinPoint(f, o.x1, o.y0, side, -.035), skinPoint(f, o.x0, o.y0, side, -.035)],
      [skinPoint(f, o.x0, o.y1, side, .006), skinPoint(f, o.x1, o.y1, side, .006), skinPoint(f, o.x1, o.y1, side, -.035), skinPoint(f, o.x0, o.y1, side, -.035)],
      [skinPoint(f, o.x0, o.y0, side, .006), skinPoint(f, o.x0, o.y1, side, .006), skinPoint(f, o.x0, o.y1, side, -.035), skinPoint(f, o.x0, o.y0, side, -.035)],
      [skinPoint(f, o.x1, o.y0, side, .006), skinPoint(f, o.x1, o.y1, side, .006), skinPoint(f, o.x1, o.y1, side, -.035), skinPoint(f, o.x1, o.y0, side, -.035)]]);
    external.push(tagged(rim, `intake-reveal-${side}`, "external"));
  }
  const outletY = fuselageSection(f, exhaustX).cy, r = .175;
  add(cylinder(v(endX, y, 0), v(endX + .23, y + .04, 0), .19, .23, true), "exhaust-transition");
  // Open wall, with its opposite inner surface: no solid cylinder across the gas path.
  const pipeA = v(endX + .23, y + .04, 0), pipeB = v(exhaustX + .018, outletY, 0);
  add(cylinder(pipeA, pipeB, .23, r, true), "exhaust-pipe", "detailDark","hot");
  const pipeAxis=pipeB.clone().sub(pipeA).normalize(), couplings=[];
  for(const t of [.18,.47,.77]){
    const center=pipeA.clone().lerp(pipeB,t);
    const outer=THREE.MathUtils.lerp(.23,r,t)+.008;
    const ring=new THREE.TorusGeometry(outer,.008,8,56)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0,0,1),pipeAxis))
      .translate(center.x,center.y,center.z);
    couplings.push(ring);
  }
  add(batch(couplings),"exhaust-wall-band-clamps","detailSteel","steel");
  const innerPipe = cylinder(pipeA, pipeB, .22, r - .009, true);
  // Reverse the inner wall normals so it remains visible through the open lip.
  const ix = innerPipe.getIndex()!;
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); }
  innerPipe.computeVertexNormals();
  const linerUV=innerPipe.getAttribute("uv");
  for(let i=0;i<linerUV.count;i++) linerUV.setY(i,1.95+linerUV.getY(i)*.82);
  add(innerPipe, "exhaust-inner-wall", "detailDark","soot");
  // The final hull nose is replaced with an annular aft face around the outlet.
  const sec = fuselageSection(f, exhaustX), annulus: THREE.Vector3[][] = [];
  for (let i = 0; i < 64; i++) {
    const a = 2 * Math.PI * i / 64, b = 2 * Math.PI * (i + 1) / 64;
    const outer = (t: number) => v(exhaustX, sec.cy + sec.hh * Math.sin(t), sec.hw * Math.cos(t));
    const inner = (t: number) => v(exhaustX + .02, outletY + r * Math.sin(t), r * Math.cos(t));
    annulus.push([outer(a), outer(b), inner(b), inner(a)]);
  }
  external.push(tagged(faces(annulus), "exhaust-lip", "external"));
  const throat = faces(Array.from({ length: 48 }, (_, i) => {
    const a = Math.PI * 2 * i / 48, b = Math.PI * 2 * (i + 1) / 48;
    return [v(exhaustX - .20, outletY, 0), v(exhaustX - .20, outletY + (r - .01) * Math.sin(a), (r - .01) * Math.cos(a)), v(exhaustX - .20, outletY + (r - .01) * Math.sin(b), (r - .01) * Math.cos(b))];
  }));
  // Place the depth screen aft of the engine rather than at the visible lip.
  external.push(tagged(throat, "exhaust-depth", "external", "detailDark"));
  return { internal, external, variant: "ТА-12-60 · пассажирский Ту-214", intakeOpenings: openings, exhaustX,
    camera: { target: v(x + 1.25, y + .12, 0), direction: v(1, .35, 1).normalize(), distanceM: 5.7 } };
}

type Vertex = { index: number; p: THREE.Vector3; n: THREE.Vector3; uv: THREE.Vector2 };
type Plane = (p: THREE.Vector3) => number;
function split(poly: Vertex[], plane: Plane): [Vertex[], Vertex[]] {
  const inside: Vertex[] = [], outside: Vertex[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = plane(a.p), db = plane(b.p);
    if (da >= 0) inside.push(a);
    if (da <= 0) outside.push(a);
    if (da * db < 0) {
      const t = da / (da - db), cut = { index: -1, p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(), uv: a.uv.clone().lerp(b.uv, t) };
      inside.push(cut); outside.push(cut);
    }
  }
  return [inside, outside];
}

/** Cut only this package's paired side apertures and terminal aft opening.
 * Clip triangles instead of deleting entire faces; preserve the original vertex
 * indices/radial-ring layout and append only the intersections with interpolated UVs.
 * Call once after fuselageGeometry(), before material assignment. */
export function cutTu214ApuOpenings(hull: THREE.BufferGeometry, f: FuselageShape) {
  const { openings, exhaustX } = layout(f);
  const p = hull.getAttribute("position"), n = hull.getAttribute("normal"), uv = hull.getAttribute("uv"), index = hull.getIndex();
  const pos: number[] = [], normals: number[] = [], tex: number[] = [], indices: number[] = [];
  const read = (i: number): Vertex => ({ index: i, p: v(p.getX(i), p.getY(i), p.getZ(i)), n: v(n.getX(i), n.getY(i), n.getZ(i)), uv: new THREE.Vector2(uv?.getX(i) ?? 0, uv?.getY(i) ?? 0) });
  const id = (vertex: Vertex) => {
    if (vertex.index >= 0) return vertex.index;
    vertex.index = p.count + pos.length / 3;
    pos.push(...vertex.p.toArray()); normals.push(...vertex.n.toArray()); tex.push(...vertex.uv.toArray());
    return vertex.index;
  };
  for (let i = 0; i < (index?.count ?? p.count); i += 3) {
    let polys = [[0, 1, 2].map(j => read(index ? index.getX(i + j) : i + j))];
    polys = polys.map(poly => split(poly, pt => exhaustX - pt.x)[0]).filter(poly => poly.length >= 3);
    for (const o of openings) {
      const planes: Plane[] = [pt => pt.x - o.x0, pt => o.x1 - pt.x, pt => pt.y - o.y0, pt => o.y1 - pt.y, pt => o.side * pt.z - .5];
      polys = polys.flatMap(poly => {
        if (planes.some(plane => poly.every(vertex => plane(vertex.p) <= 0))) return [poly];
        const remain: Vertex[][] = [];
        let portion = poly;
        for (const plane of planes) {
          const [inside, outside] = split(portion, plane);
          if (outside.length >= 3) remain.push(outside);
          portion = inside;
          if (inside.length < 3) break;
        }
        return remain;
      });
    }
    for (const poly of polys) for (let j = 1; j + 1 < poly.length; j++) indices.push(id(poly[0]), id(poly[j]), id(poly[j + 1]));
  }
  hull.setIndex(indices);
  hull.setAttribute("position", new THREE.Float32BufferAttribute([...p.array, ...pos], 3));
  hull.setAttribute("normal", new THREE.Float32BufferAttribute([...n.array, ...normals], 3));
  if (uv) hull.setAttribute("uv", new THREE.Float32BufferAttribute([...uv.array, ...tex], 2));
  hull.clearGroups(); hull.computeBoundingBox(); hull.computeBoundingSphere();
  hull.userData.tu214ApuOpenings = true;
}
