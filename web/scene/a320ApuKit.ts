import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { type FuselageShape, fuselageSection, sectionUnit } from "./shapes.ts";

export type G=THREE.BufferGeometry;
export type V=THREE.Vector3;
export const v=(x:number,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const rad=THREE.MathUtils.degToRad;
export const shift=(p:V,x:number,y=0,z=0)=>p.clone().add(v(x,y,z));
export const ring=(x:number,r:number,a:number,y=0,z=0)=>v(x,y+r*Math.cos(a),z+r*Math.sin(a));
export const around=(n:number,fn:(a:number,i:number)=>G)=>Array.from({length:n},(_,i)=>fn(i*2*Math.PI/n,i));
export function rod(p:V,q:V,r:number,r2=r,n=16,open=false){
  const d=q.clone().sub(p),c=p.clone().lerp(q,.5);
  return new THREE.CylinderGeometry(r2,r,d.length(),n,1,open)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0,1),d.normalize())).translate(c.x,c.y,c.z);
}
export const shaft=(a:number,b:number,r:number,y=0,z=0,n=40)=>rod(v(a,y,z),v(b,y,z),r,r,n);
export const box=(p:V,x:number,y:number,z:number,r=.006)=>
  new RoundedBoxGeometry(x,y,z,1,r).translate(p.x,p.y,p.z);
export const pipe=(pts:V[],r:number,n=20)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),n,r,r>.03?32:10,false);
export const torus=(x:number,r:number,t:number,y=0,z=0,n=48)=>
  new THREE.TorusGeometry(r,t,8,n).rotateY(Math.PI/2).translate(x,y,z);
export function batch(parts:G[]){
  for(const g of parts){
    if(!g.index) g.setIndex(Array.from({length:g.getAttribute("position").count},(_,i)=>i));
    if(!g.getAttribute("uv")) g.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute("position").count*2),2));
  }
  const g=mergeGeometries(parts)!;
  parts.forEach(p=>p.dispose());
  return g;
}
// Revolve an axial section, keeping a continuous bore. Optional third
// coordinate lifts an individual exhaust station to follow the tail cone.
export function shell(profile:number[][],n=64) {
  const pos:number[]=[],idx:number[]=[],uv:number[]=[];
  for(const [i,[x,r,y=0,z=0]] of profile.entries()) for(let j=0;j<=n;j++){
    const a=2*Math.PI*j/n;
    pos.push(x,y+r*Math.cos(a),z+r*Math.sin(a));uv.push(j/n,x);
    const p=i*(n+1)+j,q=p+n+1;
    if(j<n && i<profile.length-1) idx.push(p,p+1,q,q,p+1,q+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}
export function collar(x:number,r:number,w=.014,h=.009,y=0,z=0) {
  return shell([[x-w*.5,r-.001,y,z],[x-w*.5,r+h*.7,y,z],[x-w*.35,r+h,y,z],
    [x+w*.35,r+h,y,z],[x+w*.5,r+h*.7,y,z],[x+w*.5,r-.001,y,z]],48);
}

export type ApuZone="case"|"compressors"|"core"|"gear"|"generator"|"accessory"|"line"|"support"|"bay"|"door"|"inlet"|"duct"|"silencer"|"outlet";
export interface Hinge {pivot:V;axis:V;angle:number}
export interface Link {base:V;tip:V;rod:boolean;hinge:Hinge}
export const socketEnd=v(.869,-.266,-.222);
export const apuFrames={front:2.818,rear:1.168,axisY:.842};

export function apuKit(f:FuselageShape) {
  // Local origin is the FR80 plane at shaft height. Frame spacing from
  // AMM 06-31-53 fig. 006A; absolute shaft height is a fitted dimension.
  const x0=f.lengthM-apuFrames.front,sy=f.heightM/4.14,sz=f.widthM/3.95;
  const origin=v(x0,apuFrames.axisY*sy);
  const world=(p:V)=>v(x0+p.x,origin.y+p.y*sy,p.z*sz);
  const surface=(x:number,deg:number,inset=0)=>{
    const s=fuselageSection(f,Math.min(f.lengthM-.02,x+x0));
    const [z,y]=sectionUnit(rad(deg));
    return v(x,(s.cy+s.hh*y)/sy-apuFrames.axisY+y*inset,s.hw*z/sz+z*inset);
  };
  const aperture=(front:number,rear:number,a:number,b:number)=>({
    x0:x0+front,x1:x0+rear,angle0:rad(a),angle1:rad(b),
  });
  const patch=(front:number,rear:number,a:number,b:number,offset:number,nx=16,na=16)=>{
    const pos:number[]=[],uv:number[]=[],idx:number[]=[];
    for(let i=0;i<=nx;i++) for(let j=0;j<=na;j++){
      const x=THREE.MathUtils.lerp(front,rear,i/nx),angle=THREE.MathUtils.lerp(a,b,j/na);
      pos.push(...surface(x,angle,offset).toArray());uv.push((x0+x)/f.lengthM,angle/360);
      const p=i*(na+1)+j,q=p+na+1;
      if(i<nx&&j<na) idx.push(p,q,p+1,q,q+1,p+1);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();
    return g;
  };
  const internal:G[]=[],external:G[]=[];
  let serial=0;
  const add=(geometry:G|G[],role:string,finish:string,zone:ApuZone,outside=false,installed=false)=>{
    const g=Array.isArray(geometry)?batch(geometry):geometry;
    if(!installed) g.scale(1,sy,sz).translate(x0,origin.y,0);
    g.name="apu-a320neo-"+(g.name||role)+"-"+(++serial);
    Object.assign(g.userData,{apuRole:role,apuFinish:finish,apuZone:zone,apuLayer:outside?"external":"internal",
      tone:finish==="dark"?"detailDark":finish==="paint"||finish==="skin"?"detailPanel":"detailSteel"});
    (outside?external:internal).push(g);
    return g;
  };
  return {x0,world,origin,surface,aperture,patch,internal,external,add};
}
export type ApuKit=ReturnType<typeof apuKit>;
