import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { a320NoseWheel } from "./a320NoseWheel.ts";
import { a320NoseBay } from "./a320NoseBay.ts";
import { airbusNoseDoors } from "./airbusGear.ts";
import { rake, parkedLength, legPoint, anchor, dragPin, elbow, retreat, rest, type Link } from "./a320NoseMotion.ts";
import type { Surface } from "./gearDoors.ts";
import type { ShapeSet } from "./shapeSet.ts";

type V = THREE.Vector3;
type G = THREE.BufferGeometry;
const v = (x:number,y:number,z=0) => new THREE.Vector3(x,y,z);
const yAxis = v(0,1), axisZ = v(0,0,1);
const offset = (a:V,z:number) => a.clone().addScaledVector(axisZ,z);
const sides = [-1,1] as const;
function rod(a:V,b:V,r:number,r2=r,n=16) {
  const d=b.clone().sub(a), m=a.clone().lerp(b,.5);
  return new THREE.CylinderGeometry(r2,r,d.length(),n)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(yAxis,d.normalize()))
    .translate(m.x,m.y,m.z);
}
function box(p:V,dx:number,dy:number,dz:number,r=.003) {
  return new RoundedBoxGeometry(dx,dy,dz,1,r).translate(p.x,p.y,p.z);
}
function tube(points:V[],r:number,n=18) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),n,r,7,false);
}
function bearing(p:V,half:number,r:number,n=20) {
  return rod(offset(p,-half),offset(p,half),r,r,n);
}
function pack(parts:G[]) {
  // Standardise the few non-indexed bevels before merging a moving part.
  const inputs = parts.map(g=>{
    if (!g.index) g.setIndex(Array.from({length:g.getAttribute("position").count},(_,i)=>i));
    return g;
  });
  const g=mergeGeometries(inputs)!;
  for (const p of parts) p.dispose();
  return g;
}
type Mount = "fixed"|"leg"|"slide"|"upper"|"lower"|Link;
const tones:Record<string,string> = {
  paint:"detailPanel",alloy:"detailSteel",steel:"detailSteel",chrome:"detailSteel",
  seal:"detailDark",hose:"detailDark",red:"detailPanel",amber:"detailPanel",
  brass:"detailSteel",glass:"detailSteel",reflector:"detailSteel",black:"detailDark",
};

export function a320NoseGear(g:ShapeSet["gear"],ground:number,lower:Surface) {
  const out:G[]=[];
  const L=parkedLength;
  const axle=legPoint(L);
  const pivot=v(g.noseX-axle.x,ground+g.noseR-axle.y);
  const attach=(geometry:G,mount:Mount) => {
    const data=geometry.userData;
    data.basePos=pivot;
    data.gearProfile="a320";
    if (mount==="leg" || mount==="slide") {
      data.retract=retreat;
      data.noseSlide=mount==="slide";
    } else if (mount==="upper" || mount==="lower") {
      data.gearBrace={anchor,pin:dragPin,downElbow:elbow,retraction:retreat,foldToward:v(0,1),upper:mount==="upper"};
    } else if (mount!=="fixed") data.noseLink=mount;
    out.push(geometry);
  };
  const add=(name:string,finish:string,parts:G[],mount:Mount="leg")=>{
    const mesh=pack(parts);
    mesh.name=name;
    mesh.userData={tone:tones[finish],noseFinish:finish};
    if(mount==="leg"||mount==="slide") mesh.rotateZ(-rake);
    attach(mesh,mount);
  };
  // On the rigid leg s is positive towards the wheels. +X is aft.
  const p=(s:number,x=0,z=0)=>v(x,-s,z);
  const barrel=(a:number,b:number,r:number,end=r)=>rod(p(a),p(b),r,end,36);
  const forging:G[]=[barrel(.04,.77,.128,.097),barrel(.725,1.14,.11),
    barrel(1.11,1.155,.124),barrel(.735,.781,.124),bearing(p(0),.445,.081,32),
    rod(p(.82,-.045),p(.83,-.14),.089,.065),bearing(p(.83,-.14),.091,.060)];
  for(const z of sides) {
    forging.push(rod(p(.455,0,z*.06),p(.005,0,z*.357),.071,.054),
      rod(p(.345,0,z*.085),p(.065,0,z*.235),.056,.045),
      rod(p(0,0,z*.325),p(0,0,z*.401),.098,.098,26));
  }
  add("nose-strut","paint",forging);
  add("nose-trunnion-seats","alloy",sides.flatMap(k=>[
    box(v(0,.022,k*.475),.214,.239,.063,.022),
    rod(v(0,0,k*.41),v(0,0,k*.485),.099,.105,24),
    box(v(anchor.x,anchor.y,k*.473),.18,.18,.082,.022),
    bearing(offset(anchor,k*.425),.055,.065),
  ]),"fixed");
  add("nose-barrel-rings","alloy",[barrel(.735,.747,.128),barrel(.915,.93,.113),barrel(1.147,1.17,.118),
    barrel(1.17,1.26,.092),barrel(1.26,1.39,.090,.079),barrel(1.39,1.416,.087)]);
  add("nose-wiper","seal",[barrel(1.415,1.426,.078),barrel(1.157,1.164,.12)]);
  add("nose-collar","paint",[barrel(1.175,1.25,.094),barrel(1.275,1.31,.091),
    rod(p(1.215,.06),p(1.215,.1),.04),bearing(p(1.215,.09),.069,.032)]);
  // The paint is interrupted on the forward face, below the orange index.
  const band=new THREE.CylinderGeometry(.093,.093,.023,48,1,true,-Math.PI/2+.42,2*Math.PI-.84)
    .translate(0,-1.2625,0);
  add("nose-index-band","red",[band]);
  add("nose-band-base","paint",[barrel(1.25,1.275,.0925)]);
  const marking=new THREE.BufferGeometry(), vertices:number[]=[];
  for(let i=0;i<12;i++){
    vertices.push(-.0946,-1.196,0);
    for(const j of [i,i+1]) {
      const theta=.29*(j-6)/6;
      vertices.push(-.0946*Math.cos(theta),-1.239,.0946*Math.sin(theta));
    }
  }
  marking.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  marking.computeVertexNormals();
  add("nose-oleo-index","amber",[marking]);
  add("nose-lower-fittings","steel",[
    rod(p(1.382,-.074),p(1.382,-.091),.012,.011,6),
    bearing(p(1.38),.089,.018),
    ...sides.flatMap(k=>[rod(p(1.28,-.056,k*.063),p(1.274,-.078,k*.082),.009,.008,6),
      rod(p(1.17,-.066,k*.06),p(1.167,-.085,k*.074),.009,.008,6)])]);
  add("oleo-piston","chrome",[barrel(L-.562,L-.112,.061)],"slide");
  const gap=g.noseWheelGap!, width=g.noseTireW!;
  add("axle-fork","paint",[barrel(L-.118,L-.04,.085,.098),bearing(p(L),gap,.082,28),
    bearing(p(L-.069,.085),.075,.035),rod(p(L-.075),p(L-.069,.085),.049),
    rod(p(L-.103),p(L-.142,-.082),.055,.042),
    ...sides.map(k=>rod(p(L-.12),p(L,0,k*.106),.053,.052))],"slide");
  add("nose-tow-pin","steel",[bearing(p(L-.146,-.081),.103,.026,24),...sides.map(k=>
    bearing(p(L-.146,-.081,k*.093),.009,.036))],"slide");
  add("nose-axle-bushings","seal",sides.map(k=>bearing(p(L,0,k*.129),.021,.096)),"slide");
  for(const k of sides) {
    for(const w of a320NoseWheel(g.noseR,width,offset(axle,k*gap),k)) attach(w,"slide");
  }

  // Scissors transmit steering through the back of the shock absorber.
  // Both link lengths remain fixed when the sliding tube extends.
  for (const key of ["upper","lower"] as const) {
    const a=rest[key], b=rest.scissor;
    const mount:Link={a:key,b:"scissor"};
    const start=key==="upper"?.071:.049, end=key==="upper"?.058:.032;
    add("torque-links-"+key,"alloy",[
      ...sides.map(k=>rod(offset(a,k*start),offset(b,k*end),.023,.017,12)),
      bearing(a,start+.011,.030),bearing(b,end+.011,.029),
      bearing(a.clone().lerp(b,.24),start-.003,.016)],mount);
    const pins=key==="upper"?[a,b]:[a];
    add("torque-pins-"+key,"steel",pins.flatMap(pin=>sides.flatMap(k=>[
      bearing(offset(pin,k*(pin===a?start+.014:end+.014)),.006,.022),
      bearing(offset(pin,k*(pin===a?start+.021:end+.021)),.005,.014,6)])),mount);
  }

  // Pinion housing and fore/aft rack cylinder, offset from the gear centreline.
  const ram=(x:number)=>p(1.048,x,.107);
  add("nose-steering-rack","alloy",[
    rod(ram(-.357),ram(.346),.050,.050,28),box(ram(0),.184,.145,.116,.022),
    ...sides.flatMap(k=>[rod(ram(k*.305),ram(k*.344),.06,.06,24),
      rod(ram(k*.09),ram(k*.105),.062,.062,24),
      rod(ram(k*.285),p(.982,k*.285,.107),.018)])]);
  add("nose-ram-end-caps","steel",sides.flatMap(k=>[
    rod(ram(k*.345),ram(k*.36),.047,.047,24),rod(ram(k*.36),ram(k*.364),.015,.015,6),
    rod(ram(k*.28),ram(k*.293),.054,.054,24)]));
  add("nose-servo","paint",[box(p(.945,.013,-.118),.172,.163,.085,.012),
    box(p(.953,-.028,.116),.12,.121,.052,.009),
    rod(p(.782,.142,-.057),p(.988,.142,-.057),.033,.035,22),
    rod(p(.81,.142,-.057),p(.834,.142,-.057),.041,.041,20)]);
  add("nose-control-box","alloy",[box(p(.698,.019,-.133),.117,.166,.057,.007),
    box(p(.714,.019,-.166),.104,.115,.011)]);
  add("nose-steering-selector","black",[rod(p(.687,.02,-.181),p(.65,.079,-.181),.01),
    bearing(p(.687,.02,-.169),.017,.017)]);
  const hose:G[]=[], hard:G[]=[], unions:G[]=[], bands:G[]=[];
  for(const k of sides) {
    for(let i=0;i<3;i++){
      const x=-.048+i*.032;
      const run=[p(.062,x-.1,k*.294),p(.204,x-.084,k*.201),p(.383,x-.022,k*.137),
        p(.53,x,k*.117),p(.715,x,k*.123),p(.824,x-.014,k*.124),p(.904,x-.016,k*.143)];
      hard.push(tube(run,.006,24));
      unions.push(rod(run[5],run[5].clone().lerp(run[6],.33),.010,.010,6));
    }
    for (const s of [.374,.56,.713]) bands.push(box(p(s,-.024,k*(s<.4?.135:.119)),.124,.016,.018));
    const stem=p(.979,k*.285,.107);
    unions.push(rod(stem,p(.951,k*.285,.107),.015,.015,6));
    hose.push(tube([p(.96,k*.05,.14),p(.918,k*.126,.157),p(.895,k*.22,.15),
      p(.91,k*.283,.128),p(.959,k*.285,.107)],.009));
    hard.push(tube([p(.865,.06,k*.099),p(.874,.114,k*.096),p(.93,.138,k*.08),p(1.008,.141,k*.055)],.006));
    bands.push(...[.847,.905,.967].map(s=>bearing(p(s,.041,k*.163),.006,.008,6)));
  }
  add("nose-hydraulic-lines","steel",hard);
  add("nose-flexible-lines","hose",hose);
  add("nose-hose-couplings","brass",unions);
  add("nose-clips","alloy",bands);

  // Two forward lamps above the steering assembly and two angled runway
  // turn-off lights below. Individual optics sit behind a circular lip.
  const cans:G[]=[],rings:G[]=[],reflectors:G[]=[],lenses:G[]=[],fixtures:G[]=[],looms:G[]=[];
  for(const k of sides) for(const upper of [true,false]){
    const c=upper?p(.544,-.097,k*.251):p(.922,-.041,k*.209);
    const dir=v(-1,.03,k*(upper?.025:1.04)).normalize(), right=v(dir.z,0,-dir.x).normalize();
    const radius=upper?(k>0?.089:.076):.064;
    const at=(d:number)=>c.clone().addScaledVector(dir,d);
    const shell=new THREE.CylinderGeometry(radius,radius,.024,32,1,true)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(yAxis,dir));
    const middle=at(.026);
    cans.push(rod(at(-.072),at(.018),radius*.65,radius,26),shell.translate(middle.x,middle.y,middle.z));
    const rim=new THREE.TorusGeometry(radius*.933,radius*.067,8,36)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axisZ,dir));
    const lip=at(.04);
    rings.push(rim.translate(lip.x,lip.y,lip.z));
    if(!upper || k<0) reflectors.push(rod(at(.041),at(.044),radius*.88,radius*.88,36));
    if(upper && k>0) {
      // The larger lamp uses a single faceted reflector on this installation.
      const cup=new THREE.CylinderGeometry(radius*.86,radius*.19,.027,18,1,true)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(yAxis,dir));
      const center=at(.036);
      reflectors.push(cup.translate(center.x,center.y,center.z),
        rod(at(.019),at(.023),radius*.86,radius*.86,32));
      lenses.push(rod(at(.023),at(.041),radius*.147,radius*.135,20));
    }
    const cells=upper?3:2;
    if (!upper || k<0) for(let i=-cells;i<=cells;i++) for(let j=-cells;j<=cells;j++){
      if(Math.abs(i+j)>cells)continue;
      const a=at(.047).addScaledVector(right,(i+j*.5)*radius*.70/cells);
      a.y+=j*radius*.606/cells;
      lenses.push(rod(a,a.clone().addScaledVector(dir,.004),radius*.28/cells,radius*.24/cells,10));
    }
    const root=p(upper?.525:.899,.002,k*.077);
    fixtures.push(rod(root,at(-.048),.023,.022),rod(root.clone().add(v(0,.055)),at(-.051),.015),
      bearing(c,.012,.014));
    looms.push(tube([root,root.clone().add(v(.028,-.049,k*.052)),at(-.116),at(-.065)],.007));
  }
  add("nose-light-housings","black",cans);
  add("nose-light-bezels","steel",rings);
  add("nose-light-reflectors","reflector",reflectors);
  add("nose-light-optics","glass",lenses);
  add("nose-light-brackets","paint",fixtures);
  add("nose-light-cables","hose",looms);

  // The upper drag stay is a fork, the lower one is a tubular arm.
  add("upper-stay","paint",[...sides.flatMap(k=>[
    rod(offset(anchor,k*.39),offset(elbow,k*.056),.057,.039),
    bearing(offset(anchor,k*.39),.057,.069),
    rod(offset(anchor.clone().lerp(elbow,.23),k*.313),offset(anchor.clone().lerp(elbow,.23),0),.026)]),
    bearing(elbow,.098,.064)],"upper");
  add("lower-stay","paint",[rod(elbow,dragPin,.049,.043,28),
    bearing(dragPin,.077,.061),bearing(elbow,.053,.075),
    rod(elbow.clone().lerp(dragPin,.10),elbow.clone().lerp(dragPin,.22),.056,.049)],"lower");
  add("nose-drag-pins","steel",[elbow,dragPin].flatMap(a=>sides.flatMap(k=>[
    bearing(offset(a,k*.101),.011,.036),bearing(offset(a,k*.116),.008,.026,6)])),"lower");
  add("nose-uplock-roller","seal",[bearing(offset(elbow,.14),.023,.042)],"upper");
  for (const [a,b,z] of [["top","lock",.111],["lock","knee",.086]] as const) {
    add("nose-lockstay-"+a,"alloy",sides.flatMap(k=>[
      rod(offset(rest[a],k*z),offset(rest[b],k*z),.024,.019),
      bearing(offset(rest[a],k*z),.024,.034),bearing(offset(rest[b],k*z),.021,.028)]),{a,b});
  }
  add("nose-lockstay-pin","steel",[bearing(rest.lock,.146,.014),
    ...sides.map(k=>bearing(offset(rest.lock,k*.143),.007,.019,6))],{a:"top",b:"lock"});
  for(const side of sides){
    const len=rest.springTop.distanceTo(rest.springBase);
    const path=Array.from({length:161},(_,i)=>{
      const t=i/160, a=2*Math.PI*20*t;
      return v(.015*Math.cos(a),t*len,side*.114+.015*Math.sin(a));
    });
    path.unshift(v(0,0,side*.114));path.push(v(0,len,side*.114));
    add("nose-downlock-spring-"+side,"steel",[tube(path,.0033,192)],{a:"springTop",b:"springBase",stretch:true});
  }
  add("nose-spring-pins","steel",[bearing(p(.28,-.109),.126,.013)]);
  add("nose-spring-anchors","steel",[bearing(rest.springBase,.124,.014)],"lower");
  // The barrel and rod pivot from opposite ends. Their overlap changes
  // as the leg moves, without stretching either rigid metal piece.
  const top=rest.jackTop, foot=rest.jackFoot;
  const along=(x:number)=>top.clone().lerp(foot,x/top.distanceTo(foot));
  add("nose-jack-anchor","alloy",[box(offset(top,-.092),.123,.133,.178),
    bearing(top,.052,.059)],"fixed");
  add("nose-jack-housing","paint",[rod(along(.042),along(.631),.044,.045,24),
    ...[.067,.54,.601].map(s=>rod(along(s),along(s+.025),.051,.051,24)),
    bearing(top,.035,.057)],{a:"jackTop",b:"jackFoot"});
  add("nose-jack-rod","chrome",[rod(foot,along(top.distanceTo(foot)-.59),.022,.022,24),
    bearing(foot,.042,.045)],{a:"jackFoot",b:"jackTop"});
  add("nose-jack-lug","paint",[rod(p(.45,-.04,-.07),p(.45,-.04,-.327),.045,.032),
    rod(p(.37,0,-.093),p(.45,-.04,-.31),.026),bearing(p(.45,-.04,-.325),.062,.026)]);
  const doors=airbusNoseDoors(g,pivot,lower,true);
  for(const door of doors) door.userData.noseFinish=door.userData.gearWell?"well":"door";
  const panel=doors.find(d=>d.name==="nose-leg-door")!;
  const skin=panel.getAttribute("position");
  const {nx,nz}=panel.userData.doorGrid;
  const brackets:G[]=[];
  for(const row of [Math.round(nx/6),Math.round(nx*5/6)]) {
    const dest=new THREE.Vector3().fromBufferAttribute(skin,(nx+1)*(nz+1)+row*(nz+1)+nz/2)
      .applyAxisAngle(axisZ,rake);
    for(const k of sides) brackets.push(rod(p(Math.max(.04,-dest.y),.052,k*.049),
      offset(dest,k*.073),.017,.014));
  }
  add("nose-leg-door-brackets","alloy",brackets);
  return [...out,...doors,...a320NoseBay(doors,pivot)];
}
