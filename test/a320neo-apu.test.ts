import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Octree } from "three/examples/jsm/math/Octree.js";
import { A320NEO } from "../src/aircraft/a320.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyApuMotion } from "../web/scene/a320ApuMotion.ts";
import { apuFrames,socketEnd,type Link,v } from "../web/scene/a320ApuKit.ts";

const model=buildAircraft(A320NEO);
const meshes=model.parts.get("apu")!.group.children.filter((m):m is THREE.Mesh=>m instanceof THREE.Mesh);
const data=(m:THREE.Mesh)=>m.geometry.userData;
function part(role:string){
  const found=meshes.find(m=>data(m).apuRole===role);
  assert.ok(found,role);
  return found;
}
const origin=v(model.lengthM-apuFrames.front,apuFrames.axisY);
const samples=[0,.01,.05,.1,.2,.3,.4,.5,.6,.7,.8,.9,1];
const pose=(m:THREE.Mesh,inlet:number,doors:number,angle=0)=>{
  applyApuMotion(m,inlet,doors,angle);
  m.updateMatrix();
  return m.matrix;
};

test("A320neo 131-9A suspension, independent door axes and starboard coupling",()=>{
  const mounts=meshes.filter(m=>data(m).apuRole==="mount");
  assert.deepEqual([0,1,2].map(n=>mounts.filter(m=>data(m).apuMount===n).length),[3,2,2]);
  const right=part("access-316AR"),left=part("access-315AL"),duct=part("diffuser-elbow");
  const connection=socketEnd.clone().add(origin);
  assert.ok(data(right).apuHatch.pivot.z<0 && data(left).apuHatch.pivot.z>0);
  assert.equal(data(right).apuHatch,data(duct).apuHatch);
  for(const t of samples) {
    for(const door of [left,right]){
      const {pivot,axis}=data(door).apuHatch;
      const matrix=pose(door,1-t,t);
      for(const p of [pivot,pivot.clone().add(axis)]) assert.ok(p.clone().applyMatrix4(matrix).distanceTo(p)<1e-8);
      const inner=door.geometry.getAttribute("position");
      const edge=v(0).fromBufferAttribute(inner,door===right?32:0);
      if(t>0) assert.ok(edge.clone().applyMatrix4(matrix).y<edge.y);
    }
    const matrix=pose(duct,0,t);
    assert.ok(right.matrix.equals(matrix));
    const gap=connection.distanceTo(connection.clone().applyMatrix4(matrix));
    if(t===0) assert.equal(gap,0);
    else assert.ok(gap>.5*t);
    assert.ok(pose(part("intake-duct"),t,t).equals(new THREE.Matrix4()));
  }
  const rotor=meshes.filter(m=>data(m).apuRotor);
  assert.ok(rotor.length>4);
  for(const m of rotor){
    const matrix=pose(m,.5,.5,1.3);
    assert.ok(origin.clone().applyMatrix4(matrix).distanceTo(origin)<1e-8);
    assert.ok(matrix.equals(rotor[0].matrix));
    assert.ok(!matrix.equals(new THREE.Matrix4()));
  }
});

test("Inlet actuator stays seated at both pins and the piston stays inside the barrel",()=>{
  const door=part("intake-door"),barrel=part("flap-actuator"),piston=part("flap-piston");
  const {base,tip}=data(piston).apuLink as Link;
  for(const t of [...samples,.3,0]){
    const eye=tip.clone().applyMatrix4(pose(door,t,1-t));
    const fixed=pose(barrel,t,1-t),sliding=pose(piston,t,1-t);
    assert.ok(base.clone().applyMatrix4(fixed).distanceTo(base)<1e-8);
    assert.ok(tip.clone().applyMatrix4(sliding).distanceTo(eye)<1e-8);
    const line=new THREE.Line3(base,eye);
    const start=base.clone().lerp(tip,.23).applyMatrix4(sliding);
    const end=base.clone().lerp(tip,.84).applyMatrix4(fixed);
    for(const p of [start,end]) assert.ok(line.closestPointToPoint(p,true,v(0)).distanceTo(p)<1e-8);
    assert.ok(base.distanceTo(start)<base.distanceTo(end));
  }
});

test("The plenum socket opens into the common chamber and the exhaust bore is clear",()=>{
  const ray=new THREE.Raycaster();
  function unobstructed(start:THREE.Vector3,end:THREE.Vector3,parts:THREE.Mesh[]){
    ray.set(start,end.clone().sub(start).normalize());
    ray.far=start.distanceTo(end);
    const surfaces=parts.map(p=>new THREE.Mesh(p.geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide})));
    assert.equal(ray.intersectObjects(surfaces,false).length,0);
  }
  const coupling=[part("inlet-plenum"),part("inlet-socket")];
  const radial=socketEnd.clone().setX(0).normalize();
  for(const x of [-.055,0,.055]) {
    const center=origin.clone().add(v(socketEnd.x+x));
    unobstructed(center.clone().addScaledVector(radial,.37),center.clone().addScaledVector(radial,.06),coupling);
  }
  const outlet=meshes.filter(m=>["outlet","silencer"].includes(data(m).apuZone));
  for(const z of [-.14,0,.14]) unobstructed(origin.clone().add(v(1.51,0,z)),origin.clone().add(v(2.84,.2495,z)),outlet);
});

// Test moving edges against the indexed, clipped airframe and the actual
// installed equipment. At zero travel the two socket faces intentionally meet.
test("Door skins and detachable duct clear the cut hull and fixed equipment during opening",()=>{
  const tree=new Octree();
  const hull=model.parts.get("fuselage")!.group.children[0] as THREE.Mesh;
  const fixed=meshes.filter(m=>["gear","compressors","case","accessory","line","generator","bay"].includes(data(m).apuZone)
    && !["access-frames","inlet-socket"].includes(data(m).apuRole));
  fixed.push(hull,part("intake-duct"),part("intake-throat"));
  function insert(m:THREE.Mesh) {
    const pos=m.geometry.getAttribute("position"),idx=m.geometry.index;
    const at=(i:number)=>v(0).fromBufferAttribute(pos,idx?idx.getX(i):i);
    for(let i=0;i<(idx?.count??pos.count);i+=3){
      const a=at(i);
      if(m===hull && (a.x<origin.x-1.05||a.y>1.46)) continue;
      tree.addTriangle(new THREE.Triangle(a,at(i+1),at(i+2)));
    }
  }
  fixed.forEach(insert);
  tree.build();
  const dir=v(0),hit=v(0),ray=new THREE.Ray();
  const moving=meshes.filter(m=>data(m).apuHatch||data(m).apuDoor||data(m).apuLink);
  for(const m of moving){
    const pos=m.geometry.getAttribute("position"),idx=m.geometry.index!;
    const vertices=Array.from({length:pos.count},()=>v(0));
    for(const t of samples){
      const matrix=pose(m,t,t);
      vertices.forEach((p,i)=>p.fromBufferAttribute(pos,i).applyMatrix4(matrix));
      for(let i=0;i<idx.count;i++){
        const a=vertices[idx.getX(i)],b=vertices[idx.getX(i%3===2?i-2:i+1)];
        const len=dir.subVectors(b,a).length();
        if(len<1e-6) continue;
        ray.set(a,dir.divideScalar(len));
        const faces:THREE.Triangle[]=[];
        tree.getRayTriangles(ray,faces);
        for(const tri of faces) if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit)){
          const d=hit.distanceTo(a);
          if(d>1e-6 && d<len-1e-6) assert.fail(m.geometry.name+" at "+t+": "+hit.toArray());
        }
      }
    }
  }
});
