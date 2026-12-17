import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { a320MainBay } from "./a320MainBay.ts";
import { a320MainWheel } from "./a320MainWheel.ts";
import { a320MainPanels } from "./a320MainPanels.ts";
import { mainRig, type MainLink, type MainStations } from "./a320MainMotion.ts";
import type { ShapeSet } from "./shapeSet.ts";

type G = THREE.BufferGeometry;
type V = THREE.Vector3;
type Side = -1 | 1;
type Mount = "frame" | "leg" | "slider" | MainLink;
type Key = keyof MainStations;
const v = (x:number,y:number,z=0) => new THREE.Vector3(x,y,z);
const shift = (p:V,x:number,y:number,z=0) => p.clone().add(v(x,y,z));
const Y = v(0,1);
const both = [-1,1] as const;
const phases = (count:number) => Array.from({length:count},(_,i)=>i*Math.PI*2/count);
function rod(a:V,b:V,r:number,r2=r,n=20) {
  const d=b.clone().sub(a), m=a.clone().lerp(b,.5);
  return new THREE.CylinderGeometry(r2,r,d.length(),n)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y,d.normalize())).translate(m.x,m.y,m.z);
}
function box(p:V,x:number,y:number,z:number,r=.004) {
  return new RoundedBoxGeometry(x,y,z,1,r).translate(p.x,p.y,p.z);
}
function pipe(points:V[],r:number,n=20) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),n,r,8,false);
}
function boss(p:V,r:number) {
  return new THREE.SphereGeometry(r,16,10).translate(p.x,p.y,p.z);
}
const cross = (p:V,h:number,r:number,n=22) => rod(shift(p,0,0,-h),shift(p,0,0,h),r,r,n);
function merge(parts:G[]) {
  for (const g of parts) if (!g.index) g.setIndex(Array.from({length:g.getAttribute("position").count},(_,i)=>i));
  const result = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  return result;
}
const tone:Record<string,string> = {
  paint:"detailPanel",door:"detailPanel",well:"detailPanel",alloy:"detailSteel",steel:"detailSteel",
  chrome:"detailSteel",brass:"detailSteel",seal:"detailDark",hose:"detailDark",black:"detailDark",red:"detailPanel",
};

export function a320MainGear(g:ShapeSet["gear"], side:Side, pivot:V, ground:number, doors:G[]) {
  const parked=pivot.y-ground-g.mainR;
  const angle=side*THREE.MathUtils.degToRad(g.retractDeg);
  const retract={axis:"x",angle};
  const main=doors.find(d=>d.name==="main-body-door")!;
  const grid=main.userData.doorGrid;
  const pos=main.getAttribute("position");
  const doorPin=new THREE.Vector3().fromBufferAttribute(pos,pos.count/2+(grid.nz+1)+Math.round(grid.nz*.24));
  doorPin.y+=.047;
  const rig=mainRig({parked,side,angle,doorPin,doorOrigin:main.userData.basePos.clone().sub(pivot),door:main.userData.gearDoor});
  const p=rig.rest;
  const out:G[]=[];
  const attach=(geometry:G,mount:Mount)=>{
    const data=geometry.userData;
    Object.assign(data,{side,basePos:pivot,gearProfile:"a320"});
    if (mount==="leg" || mount==="slider") data.retract=retract;
    if (mount==="slider") Object.assign(data,{mainSlide:true,mainRig:rig});
    if (typeof mount==="object") Object.assign(data,{mainLink:mount,mainRig:rig});
    out.push(geometry);
  };
  function add(name:string,finish:string,parts:G[],mount:Mount="leg") {
    const geometry=merge(parts);
    geometry.name=name;
    Object.assign(geometry.userData,{noseFinish:finish,tone:tone[finish]});
    attach(geometry,mount);
    return geometry;
  }
  const station=(s:number,x=0,z=0)=>v(x,-s,z*side);
  const shaft=(a:number,b:number,r:number,end=r)=>rod(station(a),station(b),r,end,40);
  const trunnion=(a:number,b:number,r:number)=>rod(v(a,0),v(b,0),r,r,28);
  const bolts=(s:number,r:number,n:number)=>phases(n).map(a=>{
    const foot=station(s,Math.cos(a)*r,Math.sin(a)*r);
    return rod(foot,shift(foot,0,-.013),.010,.010,6);
  });

  // One-piece main fitting with a forward drag strut, trunnions and lower gland.
  add("main-strut","paint",[
    trunnion(-.81,.268,.092),shaft(.015,.33,.15,.13),shaft(.30,1.12,.13,.12),
    shaft(1.09,1.28,.144),shaft(1.26,1.764,.122,.138),shaft(1.71,1.80,.151),
    rod(station(.02,-.765),station(1.12,-.055),.079,.096),
    rod(station(.075,-.48),station(.63,-.072),.05,.072),
    rod(station(.18,-.067),station(.20,-.63),.055,.052),
    rod(station(.85,-.092),station(1.01,-.34,-.125),.07,.050),
    rod(station(1.11,-.048),p.lockBase,.059,.044),
    rod(station(.61,.054),p.jackRod,.083,.051),
    rod(station(.80,.058),p.jackRod,.065,.044),
    rod(station(1.18,0,-.05),p.pin,.096,.071),
    rod(station(1.76,-.07),p.upper,.061),rod(station(1.76,.075),p.aftTop,.054),
  ]);
  add("main-bearing-seats","alloy",[
    trunnion(-.887,-.79,.105),trunnion(.23,.323,.097),
    ...[-.842,.278].map(x=>box(v(x,.037),.096,.195,.221,.023)),
    box(shift(p.spar,0,.048),.19,.18,.17,.025),boss(p.spar,.097),
    box(shift(p.jackTop,0,.047),.122,.132,.107,.013),boss(p.jackTop,.056),
  ],"frame");
  add("main-gland","alloy",[
    shaft(.284,.318,.142),shaft(1.09,1.116,.149),shaft(1.26,1.284,.146),
    shaft(1.783,1.82,.157),shaft(1.82,1.866,.137,.118),shaft(1.865,1.881,.122),
  ]);
  add("main-hardware","steel",[
    ...bolts(1.819,.145,14),...bolts(1.281,.135,10),
    trunnion(-.902,-.887,.062),trunnion(.323,.341,.061),
    cross(p.upper,.106,.032),cross(p.aftTop,.083,.028),
  ]);
  add("main-wiper","seal",[shaft(1.88,1.895,.11),shaft(1.642,1.668,.14),shaft(.56,.58,.135)]);
  add("oleo-piston","chrome",[shaft(1.39,parked-.088,.094)],"slider");
  add("axle","paint",[cross(p.axle,g.mainWheelGap+.055,.079,36),boss(p.axle,.121),
    shaft(parked-.175,parked-.031,.106,.119),
    rod(shift(p.axle,0,.107),p.lower,.046),rod(shift(p.axle,0,.124),p.aftBase,.039),
    cross(p.lower,.089,.038),cross(p.aftBase,.072,.028),
  ],"slider");
  add("main-axle-shoulders","steel",both.flatMap(k=>[
    rod(shift(p.axle,0,0,.10*k),shift(p.axle,0,0,.135*k),.105,.096),
    cross(shift(p.lower,0,0,.091*k),.009,.026,6),
  ]),"slider");

  for (const face of both) {
    const center=shift(p.axle,0,0,face*g.mainWheelGap);
    for(const piece of a320MainWheel(g.mainR,g.mainTireW,center,face)) {
      piece.userData.wheelFace=face;
      attach(piece,"slider");
    }
  }

  // Tubes on the fixed leg feed flexible lines carried by the two folding
  // assemblies. The forward torque links and rear slave links are distinct.
  for (const forward of [true,false]) {
    const top=forward?"upper":"aftTop", tip=forward?"apex":"aftApex", bottom=forward?"lower":"aftBase";
    const prefix=forward?"main-torque":"main-slave", scale=forward?1:.73;
    const link=(a:Key,b:Key,upper:boolean)=>{
      const mount={a,b,onStrut:true};
      const root=p[a], end=p[b], hand=forward?-1:1;
      const struts:G[]=[], lines:G[]=[], clamps:G[]=[];
      for (const k of both) {
        const start=shift(root,0,0,k*.074*scale), stop=shift(end,0,0,k*(upper ? .061 : .034)*scale);
        struts.push(rod(start,stop,.025*scale,.019*scale,12),
          rod(start.clone().lerp(stop,.14),root.clone().lerp(end,.31),.018*scale));
        const hose=(t:number)=>shift(start.clone().lerp(stop,t),hand*.019,0,k*.027);
        lines.push(pipe([hose(0),hose(.25),hose(.76),hose(1)],.009,10));
        for (const t of [.22,.72]) clamps.push(rod(hose(t-.022),hose(t+.022),.013));
      }
      struts.push(cross(root,.083*scale,.036*scale),cross(end,(upper ? .075 : .042)*scale,.035*scale));
      if (upper) struts.push(cross(root.clone().lerp(end,.66),.07*scale,.016*scale));
      const id=prefix+(upper?"-upper":"-lower");
      add(id,"paint",struts,mount);
      add(id+"-lines","hose",lines,mount);
      add(id+"-clamps","alloy",clamps,mount);
    };
    link(top,tip,true);
    link(bottom,tip,false);
    const at=p[tip];
    const m:MainLink={a:tip,b:top,onStrut:true};
    // The short crossover on each side connects the moving pair of pipe
    // clamps at the hinge instead of terminating the hoses in mid-air.
    const hand=forward?-1:1;
    add(prefix+"-elbows","hose",both.map(k=>pipe([
      shift(at,hand*.019,0,k*(.061*scale+.027)),shift(at,hand*.049,.013,k*(.061*scale+.027)),
      shift(at,hand*.060,.002,k*(.047*scale+.027)),shift(at,hand*.049,-.013,k*(.034*scale+.027)),
      shift(at,hand*.019,0,k*(.034*scale+.027)),
    ],.008,12)),m);
    add(prefix+"-pin","steel",[cross(at,.10*scale,.024*scale),...both.map(k=>
      cross(shift(at,0,0,k*.103*scale),.007,.03*scale,6))],m);
    if (forward) {
      add("main-torque-damper","alloy",[rod(shift(at,0,0,.066*side),shift(at,0,0,.162*side),.042,.038),
        cross(shift(at,0,0,.159*side),.013,.044)],m);
      add("main-damper-cap","black",[cross(shift(at,0,0,.178*side),.008,.03)],m);
    }
  }

  // Both cardan joints, a two-piece sidestay and its independent lock links.
  function stay(id:string,a:Key,b:Key,r:number) {
    const start=p[a], end=p[b], at=(f:number)=>start.clone().lerp(end,f);
    const link={a,b};
    add(id,"paint",[boss(start,r*1.35),boss(end,r*1.22),
      rod(at(.045),at(.16),r*1.12,r*.78),rod(at(.16),at(.83),r*.78,r*.67),
      rod(at(.82),at(.97),r*.67,r*1.13)],link);
    add(id+"-bushes","alloy",[rod(at(.104),at(.131),r*1.06),rod(at(.88),at(.908),r*.985)],link);
  }
  stay("upper-stay","spar","knee",.065);
  stay("lower-stay","knee","pin",.060);
  stay("main-lock-upper","lockBase","lock",.036);
  stay("main-lock-lower","lock","knee",.036);
  function journal(name:string,a:Key,b:Key,r:number) {
    const center=p[a], shaft=v(0,.70,-.71*side).normalize();
    const at=(d:number)=>center.clone().addScaledVector(shaft,d*r);
    const m={a,b};
    add(name+"-clevis","paint",both.map(k=>rod(at(.60*k),at(1.04*k),r*.86)),m);
    add(name+"-bolt","steel",[rod(at(-1.22),at(1.22),r*.42),
      ...both.map(k=>rod(at(k*1.055),at(k*1.28),r*.58,r*.58,6))],m);
  }
  journal("main-knee","knee","pin",.069);
  journal("main-lock-pivot","lock","lockBase",.05);
  add("main-stay-journal","steel",[boss(p.knee,.082),boss(p.pin,.075),boss(p.springBase,.059)],{a:"pin",b:"knee"});
  add("main-lock-journal","alloy",[boss(p.lock,.057),boss(p.lockBase,.054)],{a:"lock",b:"lockBase"});
  // Separate rod and barrel halves both remain rigid. Reversing the endpoints
  // on the rod locates its eye at the moving pin without scaling the metal.
  function cylinder(id:string,a:Key,b:Key,barrel:number,stroke:number,r:number) {
    const base=p[a], end=p[b], axis=end.clone().sub(base).normalize();
    const at=(s:number)=>base.clone().addScaledVector(axis,s);
    const link={a,b}, reverse={a:b,b:a};
    add(id+"-body","alloy",[boss(base,r*1.2),rod(at(.025),at(barrel),r),
      rod(at(.047),at(.069),r*1.08),rod(at(barrel-.034),at(barrel),r*1.12)],link);
    const offset=axis.clone().cross(v(1,0)).normalize().multiplyScalar(r*1.17);
    add(id+"-supply","steel",[
      rod(at(.071).add(offset),at(barrel-.056).add(offset),.006),
      ...[.071,barrel-.056].map(t=>rod(at(t),at(t).addScaledVector(offset,1.14),.012,.011,6)),
    ],link);
    add(id+"-seal","seal",[rod(at(barrel),at(barrel+.008),r*.86),
      ...[.12,barrel-.098].map(t=>rod(at(t),at(t+.009),r*1.031))],link);
    add(id+"-rod","chrome",[rod(end.clone().addScaledVector(axis,-stroke),end,r*.56)],reverse);
    add(id+"-eye","steel",[boss(end,r*1.05),rod(end.clone().addScaledVector(axis,-.044),end,r*.70)],reverse);
  }
  cylinder("main-retraction","jackTop","jackRod",.51,.445,.051);
  cylinder("main-unlock","lockRam","lock",.423,.411,.031);
  const springLength=p.springBase.distanceTo(p.lock);
  const coils=both.map(k=>pipe(Array.from({length:193},(_,i)=>{
    const a=2*Math.PI*24*i/192;
    return v(.028*k+.017*Math.cos(a),springLength*i/192,.017*Math.sin(a));
  }),.004,192));
  add("main-lock-springs","steel",coils,{a:"lock",b:"springBase",flexible:true});

  // Door actuator in the forward edge pocket, forward of the tyre section.
  cylinder("main-door-jack","doorTop","doorEye",.91,.90,.039);
  add("main-door-anchor","alloy",[box(shift(p.doorTop,-.065,0),.126,.165,.141,.02),
    rod(shift(p.doorTop,-.07,0),p.doorTop,.056)],"frame");
  // Hydraulic pipes with paired clamps along the fitting and at the brakes.
  const lines:G[]=[], couplings:G[]=[], supports:G[]=[], tails:G[]=[];
  for (const k of both) {
    for(const hand of both) {
      const along=(s:number)=>station(s,.102*hand,.114*k);
      const elbow=hand<0?shift(p.upper,-.019,0,.101*k*side):shift(p.aftTop,.019,0,.081*k*side);
      lines.push(pipe([station(.05,.13*hand,.113*k),along(.33),along(.92),along(1.48),
        along(1.625),station(1.71,.161*hand,.099*k),elbow],.009));
      for (const s of [.312,.958,1.37,1.65]) {
        couplings.push(rod(along(s-.018),along(s+.018),.013,.013,8));
        supports.push(rod(station(s,.065*hand,.067*k),along(s),.013));
      }
      const forward=hand<0;
      const lug=forward?p.lower:p.aftBase;
      const port=shift(p.axle,.054*g.mainR*hand,.269*g.mainR,(g.mainWheelGap-.69*g.mainTireW)*k);
      const entry=shift(lug,.019*hand,0,(forward ? .101 : .081)*k);
      tails.push(pipe([entry,shift(p.axle,.155*hand,.092,.103*k),
        shift(p.axle,.122*hand,.142,.118*k),shift(port,0,0,-.031*k),port],.009,16));
    }
  }
  add("main-hydraulic-lines","steel",lines);
  add("main-line-unions","brass",couplings);
  add("main-line-clamps","black",supports);
  add("main-brake-hoses","hose",tails,"slider");

  // Pick up the inside of the actual fixed leg fairing at two stations.
  const fixed=doors.find(d=>d.name==="main-strut-door")!;
  const {nx,nz}=fixed.userData.doorGrid;
  const skin=fixed.getAttribute("position");
  const arms:G[]=[];
  for (const row of [.25,.75]) {
    const point=v(0,0).fromBufferAttribute(skin,skin.count/2+Math.round(.5*nx)*(nz+1)+Math.round(nz*row));
    arms.push(rod(point,station(-point.y,-.11,.07),.022),
      rod(point,station(-point.y-.13,-.09,.07),.018));
  }
  add("main-door-brackets","paint",arms);
  for (const d of doors) {
    if (d.userData.gearWell) d.userData.noseFinish="well";
    if (d.userData.doorGrid) d.userData.noseFinish="door";
  }
  const foot=doorPin.clone().add(v(0,-.045,0));
  const eye=merge([box(foot,.135,.015,.11),...both.map(k=>
    rod(shift(foot,k*.042,0),shift(doorPin,k*.042,0),.023))]);
  eye.name="main-door-jack-saddle";
  eye.userData={side,gearProfile:"a320",mainPanel:main.name,gearDoor:main.userData.gearDoor,
    basePos:main.userData.basePos,noseFinish:"alloy",tone:"detailSteel"};
  const liner=doors.find(d=>d.userData.gearWell)!;
  return [...out,...doors,...a320MainPanels(doors),eye,...a320MainBay(liner,pivot,side,p)];
}
