import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type ApuTone = "detailSteel" | "detailDark" | "detailPanel";
export type ApuFinish = "liner" | "paint" | "steel" | "alloy" | "iron" | "dark" | "brass" | "hot" | "ceramic" | "soot" | "blanket";
export type AddApuHardware = (g: THREE.BufferGeometry, name: string, role: string, tone?: ApuTone, finish?: ApuFinish) => void;

export const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function axle(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, sides = 24) {
  const delta = b.clone().sub(a);
  const mid = a.clone().lerp(b, .5);
  return new THREE.CylinderGeometry(r1, r0, delta.length(), sides)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), delta.normalize()))
    .translate(mid.x, mid.y, mid.z);
}

export function roundedCase(x: number, y: number, z: number, w: number, h: number, d: number, radius = .025) {
  return new RoundedBoxGeometry(w, h, d, 2, radius).translate(x, y, z);
}

export function batch(parts: THREE.BufferGeometry[]) {
  const inputs = parts.map(g => {
    g.clearGroups();
    if (g.index) {
      const converted = g.toNonIndexed();
      g.dispose();
      return converted;
    }
    return g;
  });
  const result = mergeGeometries(inputs);
  inputs.forEach(g=>g.dispose());
  // The merged geometry owns its buffers. Callers must supply the standard
  // position, normal and UV attributes emitted by the primitives here.
  if (!result) throw new Error("Cannot merge APU fittings");
  return result;
}

export function bentLine(points: THREE.Vector3[], radius: number) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, "centripetal"), 24, radius, 10, false);
}

export function generatorAssembly(
  add: AddApuHardware, x0: number, x1: number, y: number, z: number, r: number,
  finish: "axial-fins" | "smooth" | "banded" | "tau",
) {
  const at = (u: number) => vec(THREE.MathUtils.lerp(x0, x1, u), y, z);
  add(axle(at(.08), at(.87), r * .93, r), "generator", "generator", "detailPanel");
  add(batch([axle(at(0), at(.14), r * .61, r * .98), axle(at(.84), at(1), r, r * .72)]),
    "generator-end-bells", "generator-end-bells");
  const fittings: THREE.BufferGeometry[] = [];
  for (const u of [.13, .83]) {
    fittings.push(axle(at(u-.025), at(u+.025), r*1.065));
    for (let i=0;i<8;i++) {
      const angle=i*Math.PI/4;
      const offset=vec(0,r*Math.sin(angle),r*Math.cos(angle));
      fittings.push(axle(at(u-.03).add(offset), at(u+.03).add(offset), .0055, .0055, 6));
    }
  }
  add(batch(fittings), "generator-mount-collars", "generator-mount-collars");
  const length=x1-x0;
  if (finish==="axial-fins"||finish==="tau") {
    const n=finish==="tau"?12:18;
    const ribs=Array.from({length:n},(_,i)=>
      roundedCase(x0+length*.48,r*.99,0,length*.60,r*.16,.008,.003)
        .rotateX(i*2*Math.PI/n).translate(0,y,z));
    add(batch(ribs), "generator-fins", "generator-fins");
  } else if (finish==="banded") {
    add(batch([.29,.43,.57,.71].map(u=>axle(at(u-.012),at(u+.012),r*1.025))),
      "generator-band-rings","generator-band-rings");
  }
  const block=vec(x0+length*.35,y+r*.88,z+r*.39);
  add(roundedCase(block.x,block.y,block.z,length*.33,.079,r*.70,.011),
    "generator-terminal-block","generator-terminal-block","detailDark","iron");
  add(roundedCase(block.x,block.y+.041,block.z,length*.319,.009,r*.66,.004),
    "generator-terminal-cover","generator-terminal-cover","detailSteel","paint");
  boltedCover(add,"generator-terminal",block.clone().add(vec(0,.044,0)),length*.26,r*.51);
  const conductors:THREE.BufferGeometry[]=[];
  const insulators:THREE.BufferGeometry[]=[];
  const terminals:THREE.BufferGeometry[]=[];
  for(const [i,dz] of [-.022,0,.022].entries()){
    const origin=block.clone().add(vec(-length*.167,.009,dz));
    const connector=origin.clone().add(vec(-.030,.006,0));
    terminals.push(axle(origin,origin.clone().lerp(connector,.68),.009,.009,6));
    insulators.push(axle(origin.clone().lerp(connector,.68),connector,.006,.005));
    const fwd=vec(x0+length*.12+i*.005,y+r*.99,z+r*.67+dz);
    const loom=vec(x0+length*.31,y+r*.97,z+r*.91+dz);
    conductors.push(bentLine([connector,fwd,loom],.0042));
    terminals.push(axle(loom,loom.clone().add(vec(.015,-.007,.002)),.006,.006,8));
  }
  add(batch(terminals),"generator-terminal-fittings","generator-terminal-fittings","detailSteel","brass");
  add(batch(insulators),"generator-terminal-insulators","generator-terminal-insulators","detailPanel","ceramic");
  add(batch(conductors),"generator-terminal-leads","generator-terminal-leads","detailDark","dark");
  // The aft strain-relief comb is supported by a pair of flanged posts
  // seated in the generator housing, rather than suspended at the wire ends.
  const loomX=x0+length*.31+.015;
  const comb=vec(loomX,y+r*.97-.010,z+r*.91);
  add(roundedCase(comb.x,comb.y,comb.z,.031,.011,.078,.004),
    "generator-loom-comb","generator-loom-comb","detailSteel","iron");
  const posts=[];
  for(const dz of [-.028,.028]){
    const seat=vec(loomX,y+r*.64,z+r*.73+dz);
    const top=comb.clone().add(vec(0,0,dz));
    posts.push(axle(seat,top,.0065),axle(seat,seat.clone().lerp(top,.18),.010,.010,6));
  }
  add(batch(posts),"generator-loom-supports","generator-loom-supports","detailSteel","alloy");


}

export function mountAssembly(add: AddApuHardware, name: string, lug: THREE.Vector3, foot: THREE.Vector3, heavy: boolean) {
  const between = (t: number) => lug.clone().lerp(foot, t);
  const r = heavy ? .031 : .023;
  const body = axle(between(.14), between(.86), r * .68);
  const cross=foot.clone().sub(lug).normalize().cross(vec(1,0,0)).normalize();
  const joints = [.08,.92].flatMap(t=>{
    const point=between(t),a=point.clone().addScaledVector(cross,-r*.78),b=point.clone().addScaledVector(cross,r*.78);
    return [axle(a,b,r),axle(a.clone().addScaledVector(cross,-.004),b.clone().addScaledVector(cross,.004),r*.48,r*.48,6)];
  });
  add(batch([body,...joints]),name,"mount");
  add(batch([axle(between(.70),between(.88),r*1.36),axle(between(.76),between(.91),r*.78)]),
    name+"-isolator","mount-isolator","detailDark","blanket");
  add(batch([roundedCase(foot.x,foot.y,foot.z,.137,.040,.092,.008),
    roundedCase(lug.x,lug.y,lug.z,.079,.065,.053,.008)]),
    name+"-clevis","mount-clevis","detailPanel","alloy");
  boltedCover(add,name+"-foot",foot.clone().add(vec(0,.021,0)),.102,.067,"mount-bolts");
}

type Hinge = { pivot: THREE.Vector3; axis: THREE.Vector3; angle: number };

export function inletActuator(
  add: AddApuHardware, hinge: Hinge, base: THREE.Vector3, tip: THREE.Vector3, name: string,
) {
  const axis = tip.clone().sub(base).normalize();
  const gap = base.distanceTo(tip);
  const body = axle(base, base.clone().addScaledVector(axis,gap*.83), .020);
  const rod = axle(tip.clone().addScaledVector(axis,-gap*.73), tip, .009);
  for (const [part, isRod] of [[body,false],[rod,true]] as const) {
    part.userData.apuLink={hinge,base,tip,rod:isRod};
    add(part,name+(isRod?"-rod":"-body"),"intake-actuator",isRod?"detailSteel":"detailDark");
  }
}

/** Radial section of an axial shell. Its profile includes the return wall and
 * the two rims, leaving the center open for the adjoining gas path. */
export function shellProfile(x0:number,y:number,z:number,profile:readonly (readonly [number,number])[],wall=.009) {
  const section=[
    ...profile,
    ...profile.slice().reverse().map(([x,r])=>[x,Math.max(.002,r-wall)] as const),
    profile[0],
  ];
  return new THREE.LatheGeometry(section.map(([x,r])=>new THREE.Vector2(r,x)),64)
    .rotateZ(-Math.PI/2).translate(x0,y,z);
}

export function radialPoint(x:number,y:number,z:number,r:number,a:number){
  return vec(x,y+r*Math.cos(a),z+r*Math.sin(a));
}

export function sealRing(x:number,y:number,z:number,r:number,t=.004){
  return new THREE.TorusGeometry(r,t,8,56).rotateY(Math.PI/2).translate(x,y,z);
}

export function boltedCover(add:AddApuHardware,name:string,center:THREE.Vector3,spanX:number,spanZ:number,role="cover-bolts") {
  const bolts:THREE.BufferGeometry[]=[];
  for(const sx of [-1,1]) for(const sz of [-1,1]){
    const p=center.clone().add(vec(sx*spanX/2,0,sz*spanZ/2));
    bolts.push(axle(p.clone().add(vec(0,-.002,0)),p.clone().add(vec(0,.004,0)),.006,.006,12),
      axle(p.clone().add(vec(0,.002,0)),p.clone().add(vec(0,.009,0)),.0045,.0045,6));
  }
  add(batch(bolts),name+"-bolts",role,"detailSteel","steel");
}

export function routedLine(add:AddApuHardware,name:string,role:string,points:THREE.Vector3[],r:number,
  finish:ApuFinish="steel",clampStations:readonly number[]=[.29,.68]) {
  const curve=new THREE.CatmullRomCurve3(points,false,"centripetal");
  const tube=new THREE.TubeGeometry(curve,Math.max(28,points.length*7),r,12,false);
  tube.userData.apuRoute={points:points.map(p=>p.clone()),radius:r};
  add(tube,name,role,finish==="dark"?"detailDark":"detailSteel",finish);
  const hardware:THREE.BufferGeometry[]=[];
  for (const t of [0,1]) {
    const p=curve.getPoint(t),axis=curve.getTangent(t).multiplyScalar(t===0?1:-1);
    hardware.push(axle(p,p.clone().addScaledVector(axis,.025),r*1.41,r*1.41,6),
      axle(p.clone().addScaledVector(axis,.023),p.clone().addScaledVector(axis,.031),r*1.15));
  }
  add(batch(hardware),name+"-unions",role+"-unions","detailSteel","brass");
  if(!clampStations.length) return;
  const clips:THREE.BufferGeometry[]=[];
  for (const t of clampStations) {
    const p=curve.getPoint(t),axis=curve.getTangent(t);
    const a=p.clone().addScaledVector(axis,-.008),b=p.clone().addScaledVector(axis,.008);
    const foot=p.clone().add(vec(0,-r*1.55,0));
    clips.push(axle(a,b,r*1.27),roundedCase(foot.x,foot.y,foot.z,.032,.008,r*2.7,.003));
  }
  add(batch(clips),name+"-clamps",role+"-clamps","detailSteel","iron");
}

export function caseFittings(add:AddApuHardware,name:string,x:number,y:number,z:number,r:number,angles:readonly number[]){
  const seats=[],nuts=[],insulators=[];
  for(const a of angles){
    const p=(u:number)=>radialPoint(x,y,z,r+u,a);
    seats.push(axle(p(-.003),p(.011),.019,.014));
    nuts.push(axle(p(.008),p(.021),.013,.013,6));
    insulators.push(axle(p(.021),p(.027),.009,.007));
  }
  add(batch(seats),name+"-bosses","case-fitting-bosses","detailSteel","alloy");
  add(batch(nuts),name+"-unions","case-fitting-unions","detailSteel","brass");
  add(batch(insulators),name+"-insulators","case-fitting-insulators","detailPanel","ceramic");
}

// Route along the outside of an axial case. Dense stations preserve radial
// clearance across changes of clocking, instead of cutting chords through it.
export function skinRoute(x0:number,y:number,z:number,stations:readonly (readonly [number,number,number])[]){
  const route:THREE.Vector3[]=[];
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i];
    for(let j=0;j<5;j++){
      const t=j/5;
      route.push(radialPoint(x0+THREE.MathUtils.lerp(a[0],b[0],t),y,z,
        THREE.MathUtils.lerp(a[1],b[1],t),THREE.MathUtils.lerp(a[2],b[2],t)));
    }
  }
  const [x,r,a]=stations.at(-1)!;
  route.push(radialPoint(x0+x,y,z,r,a));
  return route;
}
