import * as THREE from "three";
import type { AircraftDefinition } from "../../src/definition.ts";
import { drawingSide, cabinOpenings, cargoOpenings } from "./features.ts";
import { fuselageHalfWidthAt, fuselageSection, sectionV, type FuselageShape } from "./shapes.ts";
import type { Feature } from "./shapeSet.ts";

export type Side=1|-1;
export type DoorTravel="carrier"|"plug-swing"|"lift-swing"|"remove-in"|"remove-out"|"hinge-up"|"hinge-down"|"hinge-in"|"bulk-in";
export type DoorKind="front"|"rear"|"first"|"second"|"forward"|"aft"|"bulk";
export type Row=[y:number,left:number,right:number];
export type Outline=Row[];
export interface Door {
  id:string; kind:DoorKind; side:Side; cx:number; cy:number;
  outline:Outline; width:number; height:number; sill:number;
  exit:boolean; cargo:boolean; travel:DoorTravel; pivot:THREE.Vector3;
}
export const v=(x:number,y=0,z=0)=>new THREE.Vector3(x,y,z);
const lerp=THREE.MathUtils.lerp;

// Slice the traced AC 2-2-0 outlines horizontally. The aft jamb is swept
// and the front one has a small waist. Neither is a rounded rectangle.
function traced(points:number[][]):Outline {
  const rows:Outline=[];
  const levels=Array.from(new Set(points.map(p=>p[1]))).sort((a,b)=>a-b);
  for(const y of levels){
    const hits:number[]=[];
    points.forEach(([x0,y0],i)=>{
      const [x1,y1]=points[(i+1)%points.length];
      if(y0===y) hits.push(x0);
      if((y0-y)*(y1-y)<0) hits.push(lerp(x0,x1,(y-y0)/(y1-y0)));
    });
    rows.push([y,Math.min(...hits),Math.max(...hits)]);
  }
  return rows;
}
export function rounded(cx:number,cy:number,width:number,height:number,radius:number):Outline {
  const r=Math.min(width/2,height/2,radius),rows:Outline=[];
  for(const sign of [-1,1]) for(let i=0;i<=8;i++){
    const a=(sign===1?i:8-i)*Math.PI/16;
    const w=width/2-r+r*Math.cos(a);
    const y=cy+sign*(height/2-r+r*Math.sin(a));
    if(!rows.length||y>rows.at(-1)![0]+1e-8) rows.push([y,cx-w,cx+w]);
  }
  return rows;
}
export function inset(rows:Outline,dx:number,dy=dx):Outline {
  const lo=rows[0][0],hi=rows.at(-1)![0];
  const a=Math.min(...rows.map(p=>p[1])),b=Math.max(...rows.map(p=>p[2]));
  const x=(u:number)=>lerp(a+dx,b-dx,(u-a)/(b-a));
  return rows.map(([y,l,r])=>[lerp(lo+dy,hi-dy,(y-lo)/(hi-lo)),x(l),x(r)]);
}
export function subdivide(rows:Outline,step=.046):Outline {
  const out:Outline=[rows[0]];
  for(let i=1;i<rows.length;i++){
    const lo=rows[i-1],hi=rows[i];
    const n=Math.max(1,Math.ceil(Math.max(...hi.map((x,k)=>Math.abs(x-lo[k])))/step));
    for(let j=1;j<=n;j++) out.push(lo.map((x,k)=>lerp(x,hi[k],j/n)) as Row);
  }
  return out;
}

export function doorPlan(def:AircraftDefinition):Door[] {
  const doors:Door[]=[];
  const boeing737=def.shapeSet==="b737",boeing757=def.shapeSet==="b757",tupolev=def.shapeSet==="tu214";
  const add=(q:Feature,side:Side,kind:DoorKind,id:string,travel:DoorTravel)=>{
    const cx=(q.x0+q.x1)/2;
    const edgeSections=[q.x0,cx,q.x1].map(x=>fuselageSection(def.fuselage,x));
    // Keep an approximate side-view hatch away from the crown and keel if
    // the local body contour or a fuselage dimension changes.
    const lowerLimit=Math.max(...edgeSections.map(({cy,hh})=>cy-hh+.035));
    const upperLimit=Math.min(...edgeSections.map(({cy,hh})=>cy+hh-.035));
    const fittedHeight=Math.min(q.y1-q.y0,Math.max(.06,upperLimit-lowerLimit));
    const bottom=Math.max(lowerLimit,Math.min(q.y0,upperLimit-fittedHeight));
    const top=bottom+fittedHeight;
    const cy=(bottom+top)/2,width=q.x1-q.x0,height=top-bottom;
    const outline=q.poly?.length?traced(q.poly):rounded(cx,cy,width,height,kind==="bulk" ? .089 : .122);
    const cargo=q.kind==="cargo",exit=q.kind==="exit";
    const topHinge=travel==="hinge-up"||travel==="hinge-in"||travel==="bulk-in";
    const y=travel==="remove-out"||travel==="hinge-down"?bottom:topHinge?top:cy;
    const insetM=travel==="bulk-in"?.144:travel==="hinge-up"?-.023:travel==="hinge-in"?.096:.058;
    const hingeX=travel==="plug-swing" ? (tupolev?q.x1+.012:q.x0-.012) : cx;
    const pivot=v(hingeX,y-(travel==="bulk-in"?.037:0),side*(fuselageHalfWidthAt(def.fuselage,hingeX,y)-insetM));
    doors.push({id,kind,side,cx,cy,outline,width,height,sill:bottom,cargo,exit,travel,pivot});
  };
  for(const side of [1,-1] as const){
    const featureSide=drawingSide(side);
    const openings=cabinOpenings(def,featureSide).sort((a,b)=>a.x0-b.x0);
    const overwing=openings.filter(q=>q.kind==="exit"&&q.y1-q.y0<1.46);
    const suffix=side===1?"L":"R";
    openings.forEach((q,i)=>{
      const first=i===0,last=i===openings.length-1,overwingIndex=overwing.indexOf(q);
      const kind=first?"front":last?"rear":i===1?"first":"second";
      const doorNumber=first?"1":last?"4":tupolev?String(i+1):String(i+1-overwing.filter(h=>h.x0<q.x0).length+(def.id==="a321neo"&&overwing.length?1:0));
      const id=tupolev ? doorNumber+suffix
        : overwingIndex>=0 ? (overwingIndex===0?"FWD-":"AFT-")+suffix
        : boeing737&&q.kind==="exit" ? "MID-"+suffix : doorNumber+suffix;
      // Boeing ARFF 737 and 757 distinguish removable panels from the
      // spring-loaded 737 NG/MAX overwing exit. The Ulyanovsk Tu-214
      // training manual describes the outward-separating lower-edge hatch.
      const travel=tupolev ? (q.kind==="exit"?"remove-out":"plug-swing")
        : overwingIndex>=0 ? ((boeing737&&def.id!=="b737-300")||def.id==="a321neo"?"hinge-up":"remove-in")
        : boeing737&&q.kind==="exit"?"hinge-down"
        : boeing737||boeing757 ? "plug-swing" : q.kind==="exit"?"lift-swing":"carrier";
      add(q,side,kind,id,travel);
    });
  }
  cargoOpenings(def).forEach((q,i)=>{
    const kind=(["forward","aft","bulk"] as const)[i];
    const travel=boeing737?"hinge-in":kind==="bulk"&&!tupolev?"bulk-in":"hinge-up";
    add(q,-1,kind,["FWD","AFT","BULK"][i],travel);
  });
  return doors;
}
export type Surface=(x:number,y:number)=>number;
export type G=THREE.BufferGeometry;
function surfaceGeometry(points:number[],indices:number[],uv?:number[]){
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  if(uv) g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

export function sheet(rows:Outline,z:Surface,side:Side,f?:FuselageShape,n=10){
  const pos:number[]=[],idx:number[]=[],uv:number[]=[];
  rows.forEach(([y,l,r],i)=>{
    for(let j=0;j<=n;j++){
      const x=lerp(l,r,j/n);
      pos.push(x,y,z(x,y));
      if(f){
        const t=sectionV(f,y,side,x);
        uv.push(x/f.lengthM,side===1&&t>.75?t-1:t);
      }else uv.push(j/n,i/(rows.length-1));
      const a=i*(n+1)+j,b=a+n+1;
      if(j<n && i<rows.length-1) {
        if(r>l+1e-9) idx.push(a,a+1,b);
        if(rows[i+1][2]>rows[i+1][1]+1e-9) idx.push(b,a+1,b+1);
      }
    }
  });
  if(side<0) idx.reverse();
  return surfaceGeometry(pos,idx,uv);
}
export function band(rows:Outline,z:Surface,other:Outline,back:Surface){
  const pos:number[]=[],idx:number[]=[];
  const pair=(a:Row,b:Row,t:number)=>{
    const x=lerp(a[1],a[2],t),xx=lerp(b[1],b[2],t);
    const p=pos.length/3;
    pos.push(x,a[0],z(x,a[0]),xx,b[0],back(xx,b[0]));
    if(p)idx.push(p-2,p-1,p,p,p-1,p+1);
  };
  for(let i=0;i<rows.length;i++) pair(rows[i],other[i],0);
  const end=rows.length-1;
  for(let i=1;i<16;i++)pair(rows[end],other[end],i/16);
  for(let i=end;i>=0;i--)pair(rows[i],other[i],1);
  for(let i=15;i>=0;i--)pair(rows[0],other[0],i/16);
  return surfaceGeometry(pos,idx);
}

// Split original triangles in side elevation. Intersection vertices use
// exactly the same interpolation for position, normal, UV and other attributes.
// A sequence of trapezoids also handles nonconvex jambs and the +Z UV seam.
export function cutProfiles(g:G,holes:{rows:Outline,side:Side}[]) {
  const attr=g.getAttribute("position"),index=g.index;
  const attrs=Object.entries(g.attributes),out=attrs.map(([,a])=>Array.from(a.array as Float32Array));
  const pos=out[attrs.findIndex(([key])=>key==="position")],ids:number[]=[];
  const eps=1e-8;
  function split(poly:number[],axis:number,a:number,slope=0){
    const low:number[]=[],high:number[]=[];
    const d=(i:number)=>pos[3*i+axis]-a-slope*pos[3*i+1];
    let last=poly.at(-1)!,dl=d(last);
    for(const i of poly){
      const di=d(i);
      if((dl>eps&&di< -eps)||(dl< -eps&&di>eps)){
        const t=dl/(dl-di),next=pos.length/3;
        attrs.forEach(([,attr],j)=>{
          const dst=out[j],n=attr.itemSize;
          for(let k=0;k<n;k++) dst.push(lerp(dst[last*n+k],dst[i*n+k],t));
        });
        low.push(next);high.push(next);
      }
      if(di<=eps) low.push(i);
      if(di>=-eps) high.push(i);
      dl=di;last=i;
    }
    return [low,high];
  }
  const clips=holes.map(({rows,side})=>({rows,side,
    min:Math.min(...rows.map(r=>r[1])),max:Math.max(...rows.map(r=>r[2])),
    lo:rows[0][0],hi:rows.at(-1)![0]}));
  const keep=(poly:number[])=>{
    for(let i=2;i<poly.length;i++) ids.push(poly[0],poly[i-1],poly[i]);
  };
  function difference(poly:number[],rows:Outline,kept:number[][]){
    let rest=poly;
    const [below,above]=split(rest,1,rows[0][0]);
    if(below.length>2) kept.push(below);
    rest=above;
    for(let i=1;i<rows.length && rest.length>2;i++){
      const p=rows[i-1],q=rows[i];
      if(rest.every(j=>pos[j*3+1]>=q[0]-eps))continue;
      const [strip,next]=split(rest,1,q[0]);
      rest=next;
      if(strip.length<3)continue;
      for(const k of [1,2]){
        const m=(q[k]-p[k])/(q[0]-p[0]);
        const outside=split(strip,0,p[k]-m*p[0],m)[k-1];
        if(outside.length>2) kept.push(outside);
      }
    }
    if(rest.length>2) kept.push(rest);
  }
  for(let i=0;i<(index?.count??attr.count);i+=3){
    const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
    const x0=Math.min(pos[3*a],pos[3*b],pos[3*c]),x1=Math.max(pos[3*a],pos[3*b],pos[3*c]);
    const y0=Math.min(pos[3*a+1],pos[3*b+1],pos[3*c+1]),y1=Math.max(pos[3*a+1],pos[3*b+1],pos[3*c+1]);
    const z=(pos[3*a+2]+pos[3*b+2]+pos[3*c+2])/3;
    let fragments:number[][]|undefined;
    for(const clip of clips){
      if(z*clip.side<=0||x0>=clip.max||x1<=clip.min||y0>=clip.hi||y1<=clip.lo)continue;
      const kept:number[][]=[];
      for(const poly of fragments??[[a,b,c]]) difference(poly,clip.rows,kept);
      fragments=kept;
    }
    if(fragments) fragments.forEach(keep);
    else ids.push(a,b,c);
  }
  attrs.forEach(([key,attr],j)=>g.setAttribute(key,new THREE.Float32BufferAttribute(out[j],attr.itemSize,attr.normalized)));
  g.setIndex(ids);
  if(g.hasAttribute("normal")) g.normalizeNormals();
  return g;
}
