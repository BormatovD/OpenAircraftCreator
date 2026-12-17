import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { TailDrive,TailJoint } from "./a320TailMotion.ts";

type G=THREE.BufferGeometry;
type V=THREE.Vector3;
type Station=(s:number)=>number;
interface Section {
  fin:boolean;
  first:number;
  tip:number;
  hinge:Station;
  edge:Station;
  spar:Station;
  radius:Station;
  joint:TailJoint;
  at:(s:number,x:number,h?:number)=>V;
  attach:(geometry:G,name:string,moving?:boolean,finish?:string,drive?:TailDrive)=>G;
}
const {lerp}=THREE.MathUtils;
const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const shift=(p:V,d:V,k:number)=>p.clone().addScaledVector(d,k);
const up=v(0,1,0);
function rod(a:V,b:V,r:number,r2=r,n=16) {
  const offset=b.clone().sub(a),center=a.clone().lerp(b,.5);
  return new THREE.CylinderGeometry(r2,r,offset.length(),n)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,offset.normalize()))
    .translate(center.x,center.y,center.z);
}
function casting(p:V,d:V,n:V,width:number,height:number,length:number) {
  const localZ=new THREE.Vector3().crossVectors(d,n).normalize();
  const localY=new THREE.Vector3().crossVectors(localZ,d).normalize();
  return new RoundedBoxGeometry(length,height,width,1,width*.11)
    .applyMatrix4(new THREE.Matrix4().makeBasis(d,localY,localZ).setPosition(p));
}
const cross=(p:V,d:V,half:number,r:number,n=16)=>rod(shift(p,d,-half),shift(p,d,half),r,r,n);
function batch(parts:G[]) {
  for(const g of parts) if(!g.index) g.setIndex(Array.from({length:g.getAttribute("position").count},(_,i)=>i));
  const result=mergeGeometries(parts)!;
  for(const g of parts) g.dispose();
  return result;
}

// ATA 55, rear-spar fittings. Counts follow the family structural training
// manual. Stations, fork dimensions and rod-end offsets are fitted estimates.
export function tailHardware({fin,first,tip,hinge,edge,spar,radius,at,joint,attach}:Section) {
  const axis=joint.axis, forward=v(-1,0,0);
  const forks:G[]=[],pins:G[]=[],lugs:G[]=[],stops:G[]=[];
  const span=(fraction:number)=>lerp(first,tip,fraction);
  const hinges=fin?[.052,.208,.36,.509,.658,.812,.957]:[.052,.234,.423,.617,.794,.947];
  for(const t of hinges) {
    const s=span(t), pin=at(s,hinge(s)),r=Math.min(.042,radius(s)*.54);
    const root=at(s,spar(s));
    const socket=at(s,hinge(s)+radius(s)*.62);
    for(const dir of [-1,1]) {
      const ear=shift(pin,axis,dir*r*.95);
      const base=shift(root,axis,dir*r*1.05);
      forks.push(rod(base,ear,1.02*r,.63*r,8),cross(ear,axis,r*.36,r*.95));
      pins.push(cross(shift(ear,axis,dir*r*.45),axis,r*.135,r*.58,6));
      stops.push(cross(shift(ear,axis,dir*r*.36),axis,r*.065,r*.70));
    }
    pins.push(cross(pin,axis,r*1.55,r*.42));
    lugs.push(cross(pin,axis,r*.56,r*.93),rod(pin,socket,r*.74,r*.93,8));
  }
  attach(batch(forks),"forks",false,"bracket").userData.hingeCount=hinges.length;
  attach(batch(pins),"hinge-pins",false,"steel");
  attach(batch(stops),"bushings",false,"seal");
  attach(batch(lugs),"hinge-eyes",true,"rail");

  const drives=fin?[.239,.286,.332]:[.308,.371];
  drives.forEach((t,index)=>{
    const s=span(t),r=radius(s);
    const pivot=at(s,hinge(s)),base=at(s,spar(s)+.034);
    const eye=at(s,hinge(s)-r*.79,r*.48);
    const a=base.clone().lerp(eye,.07),b=base.clone().lerp(eye,.675);
    const along=(f:number)=>base.clone().lerp(eye,f);
    const size=Math.min(.036,.202*r);
    const barrel=Math.min(.048,r*.395);
    const dir=eye.clone().sub(base).normalize();
    const normal=fin?v(0,0,1):v(0,1,0);
    const across=dir.clone().cross(normal).normalize();
    const block=shift(along(.34),normal,barrel*.98);
    const length=base.distanceTo(eye);
    const valve=[casting(block,dir,normal,barrel*1.52,barrel*.83,length*.32),
      casting(shift(block,normal,barrel*.47),dir,normal,barrel*1.33,barrel*.18,length*.28)];
    const fittings:G[]=[],lines:G[]=[];
    for(const sign of [-1,1]){
      const root=shift(block,across,sign*barrel*.48);
      for(const end of [-1,1]) {
        const screw=shift(shift(root,dir,end*length*.115),normal,barrel*.60);
        fittings.push(cross(screw,normal,.12*barrel,.155*barrel,6));
      }
      const inlet=shift(block,across,sign*barrel*.79);
      const port=shift(shift(along(.08),normal,.39*barrel),across,sign*barrel*.82);
      fittings.push(cross(inlet,across,.30*barrel,.26*barrel,6),cross(port,across,.24*barrel,.26*barrel,6));
      const bend=new THREE.CatmullRomCurve3([inlet,shift(inlet,across,sign*barrel*.59),
        shift(shift(port,across,sign*barrel*.65),dir,.82*barrel),shift(port,across,sign*barrel*.51),port]);
      lines.push(new THREE.TubeGeometry(bend,18,barrel*.123,8,false));
    }
    const mount=(g:G,name:string,metal:string,rod:boolean)=>{
      const part=attach(g,name,false,metal,{base,eye,rod});
      part.userData.tailDrive=index+1;
    };
    attach(batch([rod(eye,pivot,size*.70,size*1.25,8),cross(eye,axis,size*.60,size*.84)]),
      "horn",true,"bracket");
    attach(batch([casting(shift(base,forward,.025),v(1,0,0),normal,barrel*2.36,barrel*2.16,.045),
      cross(base,axis,size*1.41,size*1.06),rod(shift(base,forward,.054),base,size*1.48,size)]),
      "servo-mount",false,"rail");
    mount(batch([...valve,rod(a,b,barrel),rod(base,a,size*.68,barrel),
      rod(along(.10),along(.16),barrel*1.12),rod(along(.56),along(.61),barrel*1.09),
      rod(along(.64),b,barrel*1.07,barrel*.86)]),"servo","bracket",false);
    mount(batch([...lines,cross(base,axis,size*1.6,size*.51,6),rod(b,along(.705),barrel*.73,size*.65),
      rod(along(.17),along(.195),barrel*1.02)]),"gland","seal",false);
    mount(batch(fittings),"fittings","steel",false);
    const piston=[rod(along(.42),along(.944),size*.52),rod(along(.905),along(.945),size*.65),
      cross(eye,axis,size*1.28,size*.39,6)];
    for(const sign of [-1,1]) {
      const p=shift(eye,axis,size*.88*sign);
      piston.push(cross(p,axis,size*.21,size*.73),rod(along(.933),p,size*.38));
    }
    mount(batch(piston),"piston","steel",true);
  });

  // One tip discharger on the fixed surface, four on the control.
  // Mounts follow their own surfaces through trim and deflection.
  for(const moving of [false,true]) {
    const bases:G[]=[],whips:G[]=[];
    const wick=(p:V,d:V)=>{
      bases.push(rod(shift(p,d,-.052),shift(p,d,.019),.009,.0075,10));
      whips.push(rod(shift(p,d,.018),shift(p,d,.049),.0076,.005,10),
        rod(shift(p,d,.048),shift(p,d,.214),.0045,.0031,8),
        rod(shift(p,d,.211),shift(p,d,.224),.0048,.004,8));
    };
    if(moving) for(const t of [.72,.826,.928]) {
      const s=span(t);
      wick(at(s,edge(s)-.004),v(1,0,0));
    }
    const p=at(tip,hinge(tip)+(moving ? .14:-.15));
    const direction=p.clone().sub(at(tip-.05,hinge(tip-.05)+(moving ? .14:-.15))).normalize();
    wick(p,direction);
    attach(batch(bases),"static-base",moving,"rail");
    attach(batch(whips),"static-wick",moving,"seal").userData.wickCount=moving?4:1;
  }
}
