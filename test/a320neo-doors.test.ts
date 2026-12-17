import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Octree } from "three/examples/jsm/math/Octree.js";
import { A320NEO } from "../src/aircraft/a320.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyDoorMotion, type DoorPanel } from "../web/scene/a320DoorMotion.ts";
import { fuselageHalfWidthAt, sectionV } from "../web/scene/shapes.ts";

const model=buildAircraft(A320NEO);
const meshes=(id:string)=>model.parts.get(id)!.group.children.filter((m):m is THREE.Mesh=>m instanceof THREE.Mesh);
const body=meshes("fuselage"),cabin=meshes("furnishings");
const data=(m:THREE.Mesh)=>m.geometry.userData.airframeDoor as DoorPanel;
const doors=body.filter(m=>data(m));
const skins=doors.filter(m=>data(m).finish==="skin");
const one=(id:string)=>doors.filter(m=>data(m).door.id===id);
const v=()=>new THREE.Vector3();
const close=(a:number,b:number,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+" vs "+b);
function position(m:THREE.Mesh,t:number){
  applyDoorMotion(m,t);
  m.updateMatrixWorld(true);
  return m.matrixWorld;
}

test("A320neo ATA 52: eleven independent doors, open apertures and glazed observation ports",()=>{
  assert.deepEqual(skins.map(m=>data(m).door.id),
    ["1L","FWD-L","AFT-L","4L","1R","FWD-R","AFT-R","4R","FWD","AFT","BULK"]);
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const liner=cabin.filter(m=>["liner","ceiling","panes","cabinTrim"].includes(m.geometry.userData.cabinRole));
  for(const m of [...body,...liner])m.material=material;
  for(const skin of skins){
    position(skin,0);
    const {id,side,cx,cy,sill,kind,cargo,exit}=data(skin).door;
    const ray=new THREE.Raycaster(new THREE.Vector3(cx,cy-.185,4*side),new THREE.Vector3(0,0,-side),0,3.8);
    assert.ok(ray.intersectObject(skin).length,id);
    assert.equal(ray.intersectObject(body[0]).length,0,id);
    if(cargo){
      assert.equal(side,-1);
      close(cx,kind==="forward"?8.16:kind==="aft"?22.69:26.29);
      const roles=one(id).flatMap(m=>m.geometry.userData.doorRoles);
      assert.equal(roles.includes("hold-cls-rollers-and-balls"),kind!=="bulk");
      assert.equal(roles.includes("bulk-tie-down-sockets"),kind==="bulk");
    }else{
      assert.equal(ray.intersectObjects(liner).length,0,id);
      const glass=one(id).find(m=>data(m).finish==="glass")!;
      ray.ray.origin.set(cx-(exit?0:.115),exit?cy+.181:sill+1.4,4*side);
      assert.ok(ray.intersectObject(glass).length,id);
      assert.equal(ray.intersectObject(skin).length,0,id);
      assert.equal(ray.intersectObject(body[0]).length,0,id);
    }
  }
  material.dispose();
});

test("Closed skins use the fuselage contour and continuous livery coordinates on both sides",()=>{
  const f=A320NEO.fuselage;
  for(const m of skins){
    const {side}=data(m).door;
    const pos=m.geometry.getAttribute("position"),uv=m.geometry.getAttribute("uv");
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i);
      close(pos.getZ(i)*side,fuselageHalfWidthAt(f,x,y)+.0008,.001);
      close(uv.getX(i),x/f.lengthM);
      const delta=sectionV(f,y,side,x)-uv.getY(i);
      close(delta,Math.round(delta),.0002);
    }
    const idx=m.geometry.index!;
    for(let i=0;i<idx.count;i+=3){
      const t=[0,1,2].map(j=>uv.getY(idx.getX(i+j)));
      assert.ok(Math.max(...t)-Math.min(...t)<.05);
    }
  }
});

test("The translating carrier stays pinned, the removable hatch tips inward, cargo hinges stay fixed",()=>{
  const identity=new THREE.Matrix4();
  for(const m of skins){
    const {door,carrier}=data(m),{id,side,pivot,exit,kind}=door;
    const list=one(id);
    for(const t of [.5,1,.25,0]){
      const transform=position(m,t);
      for(const o of list){
        const {action}=data(o);
        const matrix=position(o,t);
        if(action!=="arm")assert.ok(matrix.equals(action==="leaf"?transform:identity),o.geometry.name);
        if(!t)assert.ok(matrix.equals(identity),o.geometry.name);
      }
      if(!t)continue;
      if(carrier){
        const arm=list.find(o=>data(o).action==="arm")!;
        const {base,end}=carrier;
        const moved=end.clone().applyMatrix4(arm.matrixWorld), pin=end.clone().applyMatrix4(transform);
        close(base.distanceTo(base.clone().applyMatrix4(arm.matrixWorld)),0);
        close(moved.x,pin.x);close(moved.z,pin.z);close(pin.y-moved.y,.036);
        assert.ok(m.position.x<0 && side*m.position.z>0 && m.quaternion.w===1);
        if(t===1)assert.ok(-m.position.x>.90);
      }else if(exit){
        const dz=(offset:number)=>{
          const p=pivot.clone();p.y+=offset;
          return side*(p.clone().applyMatrix4(transform).z-p.z);
        };
        assert.ok(dz(.4)<dz(-.4) && dz(-.4)<0,id);
      }else{
        close(pivot.distanceTo(pivot.clone().applyMatrix4(transform)),0);
        close(m.rotation.x,THREE.MathUtils.degToRad((kind==="bulk"?-51:151)*t));
      }
    }
  }
});

test("Moving skins and support arms clear the shell, fillet, lining, seats and local hold throughout a sampled sweep",()=>{
  const ray=new THREE.Ray(),hit=v(),dir=v();
  const fixedCabin=cabin.filter(m=>["liner","cabinTrim","ceiling","overheadBins","floor","seats"].includes(m.geometry.userData.cabinRole));
  for(const m of [...skins, ...doors.filter(o=>data(o).action==="arm")]){
    const {cx,side,id,cargo,exit}=data(m).door;
    const tree=new Octree();
    // The arm is mounted on the fixed post. Its pin and bushing share an axis.
    const fixed=[body[0]];
    if(data(m).action!=="arm")fixed.push(...one(id).filter(o=>["fixed","hold"].includes(data(o).action)));
    if(!cargo)fixed.push(...fixedCabin);
    if(exit)fixed.push(...body.filter(o=>o.geometry.name==="wing-root-fairing"&&o.userData.side===side));
    for(const o of fixed){
      const p=o.geometry.getAttribute("position"),idx=o.geometry.index;
      const at=(i:number)=>v().fromBufferAttribute(p,idx?idx.getX(i):i);
      for(let i=0;i<(idx?.count??p.count);i+=3){
        const k=idx?idx.getX(i):i;
        if(Math.abs(p.getX(k)-cx)>2.1 || p.getZ(k)*side<.15)continue;
        tree.addTriangle(new THREE.Triangle(at(i),at(i+1),at(i+2)));
      }
    }
    tree.build();
    const p=m.geometry.getAttribute("position"),idx=m.geometry.index!;
    const points=Array.from({length:p.count},v);
    for(const t of [0,.03,.12,.25,.5,.75,.9,1]){
      const matrix=position(m,t);
      points.forEach((point,i)=>point.fromBufferAttribute(p,i).applyMatrix4(matrix));
      for(let i=0;i<idx.count;i++){
        const a=points[idx.getX(i)],b=points[idx.getX(i%3===2?i-2:i+1)];
        const length=dir.subVectors(b,a).length();
        if(length<1e-6)continue;
        ray.set(a,dir.divideScalar(length));
        const faces:THREE.Triangle[]=[];
        tree.getRayTriangles(ray,faces);
        for(const tri of faces)if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit)){
          const d=hit.distanceTo(a);
          assert.ok(d<1e-6||d>length-1e-6,id+" at "+t+" "+hit.toArray());
        }
      }
    }
    position(m,0);
  }
});
