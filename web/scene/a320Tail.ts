import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AircraftDefinition } from "../../src/definition.ts";
import { A320NEO } from "../../src/aircraft/a320.ts";
import { nacaHalfThickness } from "./shapes.ts";
import type { TailJoint,TailDrive,TailMount } from "./a320TailMotion.ts";
import { tailHardware } from "./a320TailHardware.ts";

type G = THREE.BufferGeometry;
type Side = -1 | 0 | 1;
const v = (x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const {lerp,clamp,smoothstep}=THREE.MathUtils;
const spaced=(a:number,b:number,n:number)=>Array.from({length:n+1},(_,i)=>lerp(a,b,i/n));

// AC 2-2-0, neo_top and neo_side polylines in data/ac/a320-ac.json.
// Stations are horizontal projection or height, in metres. Include the
// rounded leading edge at each tip and the curved dorsal fillet at the root.
const horizontal=[
  [0,31.499],[1.21,32.01],[1.3317,32.0619],[1.4301,32.3061],[1.5111,32.427],
  [1.6083,32.5367],[1.7192,32.6289],[1.8426,32.7061],[5.8703,35.2982],
  [5.9812,35.3829],[6.0647,35.4739],[6.1295,35.5749],[6.1756,35.687],
  [6.2018,35.8066],[6.214,35.905],[6.223,35.9928],[6.2254,36.025],
];
const vertical=[
  [1.76,28.32],[2.072,28.44],[2.095,28.6501],[2.1148,28.803],[2.1406,28.954],
  [2.1722,29.103],[2.2097,29.2497],[2.253,29.3942],[2.302,29.5362],
  [2.3567,29.6757],[2.4172,29.8126],[2.4832,29.9467],[2.5549,30.0779],
  [2.6627,30.2536],[2.7805,30.4229],[2.9082,30.5855],[3.0457,30.7411],
  [3.192,30.8899],[7.5848,34.6581],[7.7057,34.784],[7.7892,34.9049],
  [7.849,35.0408],[7.8877,35.1842],[7.9064,35.3711],
];
function leading(table:number[][],s:number) {
  const i=table.findIndex(([station])=>station>=s);
  if(i<0) return table[table.length-1][1];
  if(!i) return table[0][1];
  const [a,x]=table[i-1],[b,y]=table[i];
  return lerp(x,y,(s-a)/(b-a));
}

// Independent fin UV islands avoid an interpolation across the two sides at
// the leading edge. The neutral aircraft artwork stays attached to the rudder.
export const neoFinXY=(u:number,w:number):[number,number]=>[27.5+10*w,1.4+6.8*u];

function panel(def:AircraftDefinition,side:Side) {
  const fin=!side, table=fin?vertical:horizontal;
  const [root,tip]=fin?[1.76,7.9064]:[0,6.2254];
  const first=fin?1.995:1.1672;
  const type=fin?"vtail":"htail", part=def[type], ref=A320NEO[type];
  const span=part.spanM/ref.spanM;
  const chord=(part.areaM2/ref.areaM2)/span;
  const dx=def.fuselage.lengthM-A320NEO.fuselage.lengthM;
  const yScale=def.fuselage.heightM/A320NEO.fuselage.heightM;
  const rise=Math.tan(Math.PI/30);
  const xReference=fin?30:31.499;
  const xMap=(x:number,s:number)=>xReference+dx+span*(leading(table,s)-xReference)+chord*(x-leading(table,s));
  const hinge=(s:number)=>fin ? 33.555+(s-1.9293)*(36.1353-33.555)/(7.9064-1.9293)
    : 34.5667+(s-1.1672)*(36.33-34.5667)/(6.2379-1.1672);
  const edge=(s:number)=>fin ? 35.3824+(s-1.781)*(36.7361-35.3824)/(7.9064-1.781)
    : 35.5213+(s-.802)*(36.7326-35.5213)/(6.2254-.802);
  // One straight, swept axis even after a planform resize. Scale chords
  // about that axis so the hinge and the cutout cannot drift apart.
  const hinge0=xMap(hinge(first),first),hinge1=xMap(hinge(tip),tip);
  const at=(s:number,x:number,h=0)=>{
    const xx=lerp(hinge0,hinge1,(s-first)/(tip-first))+chord*(x-hinge(s));
    return fin?v(xx,2*yScale+(s-2)*span,-h*chord):v(xx,.70*yScale+s*rise*span+h*chord,side*s*span);
  };
  const axial=(s:number)=>at(s,hinge(s));
  const joint:TailJoint={
    control:fin?"rudder":"elevator",pivot:axial(first),
    axis:axial(tip).sub(axial(first)).normalize().multiplyScalar(side||1),
    trim:fin?undefined:v(33.83+dx,.70*yScale,0),
  };
  const geometries:G[]=[];
  const attach=(geometry:G,name:string,moving=false,finish?:string,drive?:TailDrive)=>{
    geometry.name=(fin?"fin-":"ths-")+name;
    const mount:TailMount={joint,moving,drive};
    geometry.userData={side,tailMount:mount,wingFinish:finish};
    if(moving || drive?.rod) geometry.userData.offset=v(.82,0,0);
    geometries.push(geometry);
    return geometry;
  };
  const thickness=(s:number,x:number)=>{
    const nose=leading(table,s),te=edge(s);
    const profileLE=fin?28.1129+.862*s:31.499+.646*s;
    const c=te-profileLE;
    const crown=clamp(profileLE+.30*c,nose+(te-nose)*.12,te-(te-nose)*.40);
    const t=x<crown ? .30*(x-nose)/(crown-nose):.30+.7*(x-crown)/(te-crown);
    const taper=1-.1*(s-root)/(tip-root);
    const round=1-(fin ? .48:.73)*smoothstep(s,tip-(fin ? .22:.18),tip);
    return Math.max(.0018,nacaHalfThickness(clamp(t,0,1),part.thicknessPct/100*taper)*c*round);
  };
  const radius=(s:number)=>thickness(s,hinge(s));
  const noseRadius=(s:number)=>radius(s)*.926;
  const slope=(hinge(tip)-hinge(first))/(tip-first);
  const sweep=Math.hypot(1,slope);
  const spar=(s:number)=>hinge(s)-Math.min((hinge(s)-leading(table,s))*.55,(edge(s)-hinge(s))*.56);
  // The cut at the elevator's inboard end follows the diagonal in plan.
  // Leave clearance to the cone under the root of the rudder.
  const start=(x:number)=> fin ? first-.077*clamp(x-hinge(first),0,1.84)
    : first-.143*clamp(x-hinge(first),0,1.01);
  const rows=(lo:number,hi:number,n:number)=>{
    const stations=[...spaced(lo,hi,n),...table.map(p=>p[0]).filter(s=>s>lo&&s<hi)];
    return stations.sort((a,b)=>a-b).filter((s,i,a)=>!i||s-a[i-1]>.0001);
  };
  type Sample={s:number;x:number;h:number};
  const sheet=(ss:number[],cols:number,face:number,point:(s:number,t:number)=>Sample)=>{
    const pos:number[]=[],uv:number[]=[],idx:number[]=[];
    for(const station of ss) for(let j=0;j<=cols;j++){
      const {s,x,h}=point(station,j/cols);
      const p=at(s,x,h);
      pos.push(p.x,p.y,p.z);
      if(fin) uv.push((s-1.4)/6.8,(face===1?0:.5)+clamp((x-27.5)/10,0,1)*.5);
      else uv.push(s/tip,(x-leading(table,s))/(edge(s)-leading(table,s)));
    }
    const stride=cols+1;
    for(let i=0;i<ss.length-1;i++) for(let j=0;j<cols;j++){
      const a=i*stride+j,b=a+stride;
      if(face*(side||1)>0) idx.push(a,b,a+1,a+1,b,b+1);
      else idx.push(a,a+1,b,a+1,b+1,b);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const fixedRows=rows(root,tip,54),mobileRows=rows(first,tip,50);
  const noseEnd=(s:number)=>leading(table,s)+(spar(s)-leading(table,s))*.18;
  const lip=(s:number)=>hinge(s)-.34*radius(s)*sweep-.005;
  const movable=(s:number,t:number,face:number):Sample=>{
    // Blend the root cut back to ordinary span stations, preserving the
    // exact hinge direction and the outermost station.
    const delta=start(lerp(hinge(first),edge(first),t))-first;
    s+=delta*(1-smoothstep(s,first,first+.64));
    const x=lerp(hinge(s),edge(s),t);
    const height=thickness(s,x)*(1-.074*(1-smoothstep(t,0,.24)));
    return {s,x,h:face*height};
  };
  const orient=[1,-1] as const;
  const shell=(ss:number[],count:number,from:(s:number)=>number,to:(s:number)=>number,face:number,front=false)=>
    sheet(ss,count,face,(s,t)=>{
      const x=lerp(from(s),to(s),front?t*t:t);
      return {s,x,h:face*(front && t===0 ? 0 : thickness(s,x))};
    });
  for (const face of orient) {
    attach(shell(fixedRows,16,s=>leading(table,s),noseEnd,face,true),"leading-edge",false,fin?undefined:"steel");
    attach(shell(fixedRows,24,noseEnd,spar,face),"box");
    const shroud=attach(shell(fixedRows,12,spar,lip,face),"shroud");
    shroud.userData.cover=face;
    const seal=sheet(fixedRows,1,-face,(s,t)=>{
      const x=lip(s)-t*.008;
      return {s,x,h:face*(thickness(s,x)+.001)};
    });
    attach(seal,"seal",false,"seal").userData.cover=face;
    attach(sheet(mobileRows,20,face,(s,t)=>movable(s,t,face)),joint.control,true);
    // Rolled bullnose, concentric with the hinge. Shroud ends are separate
    // upper and lower skins so inspection can expose the rear spar.
    const nose=attach(sheet(mobileRows,12,face,(s,t)=>{
      const a=Math.PI*.5*(1-t),r=noseRadius(s);
      return {s,x:hinge(s)-r*sweep*Math.sin(a),h:face*r*Math.cos(a)};
    }),"bullnose",true,"rail");
    nose.userData.cover=face;
  }
  const wall=(ss:number[],xAt:(s:number)=>number)=>sheet(ss,1,-1,(s,t)=>{
    const x=xAt(s);
    return {s,x,h:(2*t-1)*(xAt===hinge?noseRadius(s):thickness(s,x))};
  });
  attach(wall(fixedRows,spar),"rear-spar",false,"bracket");
  attach(wall(mobileRows,hinge),"front-spar",true,"bracket");
  attach(wall(mobileRows,edge),"trailing-edge",true,"rail");
  // Each tip and root has its own cap. Never fan triangles across the UV
  // boundary between opposite faces of the vertical fin.
  for(const end of [0,1]){
    const s=end?tip:root;
    const cap=(lo:(s:number)=>number,hi:(s:number)=>number,name:string,cover=false)=>{
      const g=sheet([0,1],36,end?-1:1,(h,t)=>{
        const x=lerp(lo(s),hi(s),t);
        return {s,x,h:(2*h-1)*(t===0 && !cover ? 0:thickness(s,x))};
      });
      const piece=attach(g,name);
      if(cover) piece.userData.cover=2;
    };
    cap(q=>leading(table,q),spar,"box-end");
    cap(spar,lip,"shroud-end",true);
    const station=end?tip:first;
    const endPlate=sheet([0,1],28,end?-1:1,(h,t)=>movable(station,t,2*h-1));
    attach(endPlate,"control-end",true,fin?undefined:"rail");
    attach(sheet([0,1],12,end?-1:1,(h,t)=>{
      const a=(1-t)*Math.PI*.5,r=noseRadius(station);
      return {s:station,x:hinge(station)-r*sweep*Math.sin(a),h:(2*h-1)*r*Math.cos(a)};
    }),"nose-end",true,fin?undefined:"rail");
  }
  const seam=(ss:number[],line:(s:number)=>number,face:number,w=.004)=>
    sheet(ss,1,face,(s,t)=>{
      const x=line(s)+(t-.5)*w;
      return {s,x,h:face*(thickness(s,x)+.0012)};
    });
  for(const face of orient){
    const cuts=[seam(fixedRows,spar,face,.007),seam(fixedRows,noseEnd,face,.005)];
    // Access panels over the actuator bay. Keep panel joints on the skin.
    const panels=fin||face===1?4:8;
    for(let i=1;i<panels;i++){
      const s=lerp(first,tip,i/panels);
      cuts.push(sheet([s-.0035,s+.0035],12,face,(q,t)=>{
        const x=lerp(spar(q),lip(q),t);
        return {s:q,x,h:face*(thickness(q,x)+.0012)};
      }));
    }
    const jointLine=attach(mergeGeometries(cuts)!,"shroud-seams",false,fin?"seal":"rail");
    jointLine.userData.cover=face;
  }
  tailHardware({fin,first,tip,at,hinge,edge,spar,radius,joint,attach});
  return geometries;
}

export function a320Tail(def:AircraftDefinition) {
  return {horizontal:[...panel(def,1),...panel(def,-1)],vertical:panel(def,0)};
}
