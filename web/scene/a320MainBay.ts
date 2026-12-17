import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MainStations } from "./a320MainMotion.ts";

type G = THREE.BufferGeometry;
type V = THREE.Vector3;
const v = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);
const yAxis = v(0,1,0);
function bar(a:V,b:V,r:number,segments=12) {
  const d=b.clone().sub(a), m=a.clone().lerp(b,.5);
  return new THREE.CylinderGeometry(r,r,d.length(),segments)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(yAxis,d.normalize()))
    .translate(m.x,m.y,m.z);
}
function pad(p:V,x:number,y:number,z:number) {
  return new THREE.BoxGeometry(x,y,z).translate(p.x,p.y,p.z);
}

// Sample the installed chamber. The stepped aft wall follows the flap cove,
// and the upper trunnion seats pick up the roof even after a wing edit.
export function a320MainBay(liner:G,pivot:V,side:1|-1,rest:MainStations) {
  const {nx,nz}=liner.userData.roofGrid;
  const pos=liner.getAttribute("position");
  const vertex=(i:number)=>new THREE.Vector3().fromBufferAttribute(pos,i).sub(pivot);
  const surface=new THREE.Mesh(liner,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  const ray=new THREE.Raycaster(v(0,0,0),v(0,-1,0));
  const structure:G[]=[],metal:G[]=[],hoses:G[]=[],clamps:G[]=[];
  for(const [foot,r] of [
    [v(-.842,.075,0),.084],[v(.278,.067,0),.076],
    [rest.spar.clone().add(v(0,.086,0)),.076],[rest.jackTop.clone().add(v(0,.056,0)),.052],
  ] as const) {
    ray.ray.origin.copy(foot).add(pivot);
    ray.ray.origin.y+=1;
    const hit=ray.intersectObject(surface)[0];
    if(!hit) continue;
    const crown=hit.point.sub(pivot);
    const length=crown.y-foot.y;
    if(length<.012) continue;
    const center=crown.clone().lerp(foot,.5);
    const support=pad(center,r*1.1,length+.005,r*1.63);
    const flange=pad(crown.clone().add(v(0,-.013,0)),r*2.35,.028,r*2.5);
    function ceiling(x:number,z:number) {
      ray.ray.origin.set(pivot.x+x,pivot.y+1,pivot.z+z);
      return (ray.intersectObject(surface)[0]?.point.y ?? (pivot.y+crown.y))-pivot.y;
    }
    for (const piece of [support,flange]) {
      const points=piece.getAttribute("position");
      for(let i=0;i<points.count;i++) {
        const h=ceiling(points.getX(i),points.getZ(i));
        if(piece===flange) points.setY(i,h+points.getY(i)-crown.y);
        else if(points.getY(i)>center.y) points.setY(i,h-.012);
      }
      piece.computeVertexNormals();
      structure.push(piece);
    }
    for (const k of [-1,1]) {
      const pin=crown.clone().add(v(k*r*.855,-.025,0));
      pin.y=ceiling(pin.x,pin.z)-.024;
      metal.push(bar(pin,pin.clone().add(v(0,-.014,0)),.013,6));
    }
  }
  surface.material.dispose();

  // The channels, pipe runs and attachment spacing are representative.
  // Leave the entire volume swept by the tyres and sidestay unobstructed.
  const rear=(j:number,t:number,offset:number)=>{
    const i=6*(nx*nz+nz+j);
    return vertex(i).lerp(vertex(i+5),t).add(v(-offset,0,0));
  };
  for (const j of [1,5,10,15,20,23]) {
    const top=rear(j,.98,.0161), bottom=rear(j,.06,.0161);
    const mid=top.clone().lerp(bottom,.5), height=top.y-bottom.y;
    structure.push(pad(mid,.032,height,.052),pad(mid.clone().add(v(-.017,0,0)),.010,height,.070));
    for (const t of [.18,.52,.9]) metal.push(bar(rear(j,t,.033),rear(j,t,.045),.009,6));
  }
  for(const t of [.76,.81,.86]) {
    const line=Array.from({length:23},(_,j)=>rear(j+1,t,.062));
    metal.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line),40,.010,9,false));
    for (const j of [1,5,10,15,20,23]) {
      const a=rear(j,t,.062);
      clamps.push(bar(a.clone().add(v(0,0,-.012)),a.clone().add(v(0,0,.012)),.014));
      structure.push(bar(a,rear(j,t,.031),.008));
    }
  }
  for(const j of [2,14]) {
    const base=rear(j,.37,.0396);
    structure.push(pad(base,.079,.218,.193));
    for(const k of [-1,1]) {
      const a=base.clone().add(v(-.043,.056,k*.051));
      const b=rear(j,.755,.062).add(v(0,0,k*.051));
      const port=a.clone().add(v(-.05,0,0));
      metal.push(bar(a,port,.022,6));
      hoses.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        port,port.clone().add(v(-.033,.067,0)),b.clone().add(v(-.04,-.085,0)),b,
      ]),16,.013,8,false));
    }
  }
  const parts = {paint:structure,steel:metal,hose:hoses,seal:clamps};
  return Object.entries(parts).map(([finish,items])=>{
    const mesh=mergeGeometries(items)!;
    for(const item of items) item.dispose();
    mesh.name="main-bay-"+finish;
    mesh.userData={side,basePos:pivot,mainBay:true,noseFinish:finish,
      tone:finish==="steel"?"detailSteel":finish==="paint"?"detailPanel":"detailDark"};
    return mesh;
  });
}
