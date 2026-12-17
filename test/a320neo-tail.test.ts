import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Octree } from "three/examples/jsm/math/Octree.js";
import { A320NEO } from "../src/aircraft/a320.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyTailMotion,neutralTail,tailDegrees,type TailMount,type TailAngles } from "../web/scene/a320TailMotion.ts";
import { fuselageHalfWidthAt,fuselageSection } from "../web/scene/shapes.ts";

const model=buildAircraft(A320NEO);
const meshes=["htail","vtail"].flatMap(id=>model.parts.get(id)!.group.children)
  .filter((child):child is THREE.Mesh=>child instanceof THREE.Mesh);
const panel=(side:number)=>meshes.filter(o=>o.userData.side===side);
const mount=(m:THREE.Mesh)=>m.geometry.userData.tailMount as TailMount;
const v=()=>new THREE.Vector3();
const close=(a:number,b:number,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+" vs "+b);
function pose(angles:TailAngles) {
  for(const m of meshes) {applyTailMotion(m,angles);m.updateMatrix();}
}

test("A320neo: AC contours, hinge lines, fittings and static wicks",()=>{
  pose(neutralTail);
  for(const side of [0,1,-1]) {
    const group=panel(side),match=(suffix:string)=>group.filter(m=>m.geometry.name.endsWith("-"+suffix));
    assert.equal(match("servo").length,side?2:3);
    assert.equal(match("forks")[0].geometry.userData.hingeCount,side?6:7);
    assert.equal(match("static-wick").reduce((n,m)=>n+m.geometry.userData.wickCount,0),5);
    const {pivot,axis}=mount(match("hinge-eyes")[0]).joint;
    const through=side?new THREE.Vector3(36.33,.70+Math.tan(Math.PI/30)*6.2379,side*6.2379)
      :new THREE.Vector3(36.1353,7.9064,0);
    close(through.sub(pivot).cross(axis).length(),0);
    const box=new THREE.Box3();
    for(const m of group) {
      const g=m.geometry;
      assert.ok(g.getAttribute("uv") && g.getAttribute("normal"));
      if(/static-/.test(g.name)) continue;
      g.computeBoundingBox();
      box.union(g.boundingBox!);
    }
    close(side ? (side>0?box.max.z:-box.min.z) :box.max.y,side?6.2254:7.9064,.003);
    close(box.max.x,side?36.7326:36.7361,.003);
  }
  close(tailDegrees("elevator",.5),6.5);
  close(tailDegrees("trim",.5),4.75);
  close(tailDegrees("rudder",.5),0);
});

test("A320neo: swept axes, THS incidence, rod ends and rigid piston travel are reversible",()=>{
  for(const side of [0,1,-1]){
    const group=panel(side);
    const fixed=group.find(m=>m.geometry.name.endsWith("-box"))!;
    const control=group.find(m=>m.geometry.name.endsWith("-hinge-eyes"))!;
    const {pivot,axis}=mount(control).joint;
    const cylinders=group.filter(m=>m.geometry.name.endsWith("-servo"));
    const rods=group.filter(m=>m.geometry.name.endsWith("-piston"));
    for(let i=0;i<=200;i++){
      const t=1-Math.abs(100-i)/100;
      const angles={rudder:tailDegrees("rudder",t),trim:tailDegrees("trim",1-t),elevator:tailDegrees("elevator",t)};
      pose(angles);
      for(const pin of [pivot,pivot.clone().addScaledVector(axis,3)])
        close(pin.clone().applyMatrix4(fixed.matrix).distanceTo(pin.clone().applyMatrix4(control.matrix)),0);
      close(THREE.MathUtils.radToDeg(fixed.quaternion.angleTo(control.quaternion)),Math.abs(side?angles.elevator:angles.rudder),.00001);
      cylinders.forEach((c,j)=>{
        const {base,eye}=mount(c).drive!,rod=rods[j];
        const from=base.clone().applyMatrix4(fixed.matrix),to=eye.clone().applyMatrix4(control.matrix);
        close(base.clone().applyMatrix4(c.matrix).distanceTo(from),0);
        close(eye.clone().applyMatrix4(rod.matrix).distanceTo(to),0);
        const dir=to.clone().sub(from).normalize();
        const tip=base.clone().lerp(eye,.42).applyMatrix4(rod.matrix).sub(from);
        const gland=base.clone().lerp(eye,.705).applyMatrix4(c.matrix).sub(from);
        assert.ok(tip.dot(dir)>.01 && tip.dot(dir)<gland.dot(dir)-.01);
        close(tip.cross(dir).length()+gland.cross(dir).length(),0);
      });
    }
  }
  pose(neutralTail);
  for(const m of meshes) close(m.position.length()+m.quaternion.angleTo(new THREE.Quaternion()),0);
});

test("A320neo: elevator roots and rudder clear the tail cone with combined trim and deflection",()=>{
  const p=v(),f=A320NEO.fuselage;
  for(const trim of [-4,0,4.75,13.5]) for(const elevator of [-17,0,6.5,30]) for(const rudder of [-30,0,30]){
    pose({trim,elevator,rudder});
    for(const m of meshes) {
      if(!m.geometry.name.endsWith("-control-end") && !m.geometry.name.endsWith("-nose-end")) continue;
      const attr=m.geometry.getAttribute("position");
      for(let i=0;i<attr.count;i++){
        p.fromBufferAttribute(attr,i).applyMatrix4(m.matrix);
        if(p.y>2.2 || Math.abs(p.z)>2) continue;
        const {cy,hh}=fuselageSection(f,p.x);
        assert.ok(p.y>cy+hh+.01 || Math.abs(p.z)>fuselageHalfWidthAt(f,p.x,p.y)+.015,
          m.geometry.name+" at "+p.toArray());
      }
    }
  }
});

// Check moving mesh edges against the actual triangle surfaces on both
// faces. Trim does not change this relative transform. The two halves of
// the horizontal tail share the same construction, mirrored about z=0.
for (const side of [1,0]) test("A320neo: "+(side?"elevator":"rudder")+" and actuators clear the closed shrouds",()=>{
  const group=panel(side),tree=new Octree(),ray=new THREE.Ray(),hit=v(),dir=v();
  for(const m of group.filter(m=>/-(shroud|seal)$/.test(m.geometry.name))) {
    const g=m.geometry,attr=g.getAttribute("position"),index=g.index!;
    const point=(i:number)=>v().fromBufferAttribute(attr,index.getX(i));
    for(let i=0;i<index.count;i+=3) tree.addTriangle(new THREE.Triangle(point(i),point(i+1),point(i+2)));
  }
  tree.build();
  for(const m of group){
    if(!mount(m).moving && !mount(m).drive) continue;
    const attr=m.geometry.getAttribute("position"),idx=m.geometry.index!;
    const pts=Array.from({length:attr.count},v);
    for(const a of side?[-17,-10,0,10,20,25,30]:[-30,-20,-10,0,10,20,30]){
      applyTailMotion(m,{trim:0,elevator:a,rudder:a});m.updateMatrix();
      pts.forEach((p,i)=>p.fromBufferAttribute(attr,i).applyMatrix4(m.matrix));
      for(let i=0;i<idx.count;i++){
        const p=pts[idx.getX(i)],q=pts[idx.getX(i%3===2?i-2:i+1)];
        const length=dir.subVectors(q,p).length();
        if(length<1e-7) continue;
        ray.set(p,dir.divideScalar(length));
        const faces:THREE.Triangle[]=[];
        tree.getRayTriangles(ray,faces);
        for(const tri of faces) if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit)) {
          const d=hit.distanceTo(p);
          assert.ok(d<1e-6||d>length-1e-6,m.geometry.name+" at "+a+"°");
        }
      }
    }
  }
  pose(neutralTail);
});
