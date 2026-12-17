import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { A320NEO } from "../src/aircraft/a320.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyGearBayPose, gearLegTravel } from "../web/scene/gearBay.ts";
import type { MainLink, MainRig } from "../web/scene/a320MainMotion.ts";

const model = buildAircraft(A320NEO);
const meshes = model.parts.get("gear.main")!.group.children.filter((m): m is THREE.Mesh => m instanceof THREE.Mesh);
const leg = (side: number) => meshes.filter(m => m.userData.side === side);
const find = (side: number, name: string) => leg(side).find(m => m.geometry.name === name)!;
const rig = (side: number):MainRig => find(side,"tyre").geometry.userData.mainRig;
const v = () => new THREE.Vector3();
const near = (a:number,b:number,tol=1e-6) => assert.ok(Math.abs(a-b)<tol, a+" vs "+b);
function pose(up:number, free=0) {
  for (const m of meshes) {
    m.position.copy(m.userData.basePos ?? v());
    const r=m.userData.retract;
    if (r) m.rotation.x=r.angle*gearLegTravel("a320",up);
    applyGearBayPose(m,up,free);
    m.updateMatrixWorld(true);
  }
}
function centre(m:THREE.Mesh) {
  m.geometry.computeBoundingBox();
  return m.geometry.boundingBox!.getCenter(v()).applyMatrix4(m.matrixWorld);
}

test("A320neo installed main gear has the twin-wheel footprint, unloads before rotation and stows inboard",()=>{
  pose(0);
  const axles=[-1,1].map(side=>centre(find(side,"axle")));
  near(axles[1].z-axles[0].z,7.590);
  for(const side of [-1,1]) {
    const pair=leg(side).filter(m=>m.geometry.name==="tyre");
    assert.equal(pair.length,2);
    near(centre(pair[0]).distanceTo(centre(pair[1])),.9271);
    for(const m of pair) near(new THREE.Box3().setFromObject(m,true).min.y,model.groundY);
  }
  pose(0,1);
  const free=centre(find(1,"axle"));
  pose(.17);
  near(centre(find(1,"axle")).distanceTo(free),0);
  near(find(1,"axle").rotation.x,0);
  near(rig(1).points.axle.length(),2.8687);
  assert.ok(free.y<axles[1].y);
  pose(1);
  for (const side of [-1,1]) {
    near(THREE.MathUtils.radToDeg(find(side,"axle").rotation.x),side*80.5);
    assert.ok(centre(find(side,"axle")).z*side<1);
    for (const m of leg(side).filter(m=>m.geometry.name==="tyre")) {
      const bounds=new THREE.Box3().setFromObject(m,true);
      assert.ok(Math.min(bounds.min.z*side,bounds.max.z*side)>.25);
    }
    near(find(side,"main-body-door").quaternion.angleTo(new THREE.Quaternion()),0);
  }
});

test("A320neo main links, jacks and door eye stay aligned on the entire out-and-back cycle",()=>{
  pose(0);
  const original=meshes.map(m=>m.matrixWorld.clone());
  const links=meshes.filter(m=>m.geometry.userData.mainLink);
  const jacks=["main-door-jack","main-unlock","main-retraction"];
  for(let i=0;i<=200;i++) {
    const up=1-Math.abs(100-i)/100;
    pose(up);
    for(const m of links) {
      const d=m.geometry.userData;
      const {a,b,flexible}=d.mainLink as MainLink;
      const {rest,points}=d.mainRig as MainRig;
      const start=points[a].clone().add(m.userData.basePos);
      const end=points[b].clone().add(m.userData.basePos);
      const length=rest[a].distanceTo(rest[b]);
      if(flexible) {
        near(v().applyMatrix4(m.matrixWorld).distanceTo(start),0);
        near(v().setY(length).applyMatrix4(m.matrixWorld).distanceTo(end),0);
      } else {
        const first=rest[a].clone().applyMatrix4(m.matrixWorld);
        const second=rest[b].clone().applyMatrix4(m.matrixWorld);
        near(first.distanceTo(start),0);
        if(jacks.some(j=>m.geometry.name.startsWith(j+"-"))) {
          near(second.sub(first).normalize().distanceTo(end.sub(start).normalize()),0);
        } else near(second.distanceTo(end),0);
      }
    }
    for (const side of [-1,1]) {
      const {fit,points}=rig(side);
      const pivot=find(side,"main-strut").userData.basePos;
      const door=find(side,"main-body-door");
      near(fit.doorPin.clone().applyMatrix4(door.matrixWorld).distanceTo(points.doorEye.clone().add(pivot)),0);
      if (up>=.17 && up<=.83) assert.ok(Math.abs(door.rotation.x)>1.2);
      for(const id of jacks) {
        const barrel=find(side,id+"-body"),rod=find(side,id+"-rod");
        const {a,b}=barrel.geometry.userData.mainLink as MainLink;
        const axis=points[b].clone().sub(points[a]).normalize();
        const projection=(mesh:THREE.Mesh)=>{
          const pos=mesh.geometry.getAttribute("position");
          let lo=Infinity,hi=-Infinity;
          const p=v();
          for(let j=0;j<pos.count;j++) {
            const t=p.fromBufferAttribute(pos,j).applyMatrix4(mesh.matrixWorld).sub(pivot).sub(points[a]).dot(axis);
            lo=Math.min(lo,t);hi=Math.max(hi,t);
          }
          return {lo,hi};
        };
        const body=projection(barrel),piston=projection(rod);
        assert.ok(piston.lo>body.lo && piston.lo<body.hi-.01 && piston.hi>body.hi,id+" at "+i);
      }
    }
    const a=rig(-1).points,b=rig(1).points;
    for(const key of Object.keys(a) as (keyof typeof a)[]) {
      near(a[key].x,b[key].x);near(a[key].y,b[key].y);near(a[key].z,-b[key].z);
    }
  }
  meshes.forEach((mesh,i)=>mesh.matrixWorld.elements.forEach((n,j)=>near(n,original[i].elements[j])));
});

test("A320neo main well fittings and retracted tyres stay beneath the roof",()=>{
  pose(1);
  const ray = new THREE.Raycaster(v(),new THREE.Vector3(0,-1,0));
  const mat = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  for(const side of [-1,1]) {
    const liner=new THREE.Mesh(find(side,"main-wheel-well").geometry,mat);
    for(const m of leg(side).filter(m=>m.geometry.userData.mainBay || m.geometry.name==="tyre")) {
      const pos=m.geometry.getAttribute("position"), p=v();
      for(let j=0;j<pos.count;j+=5) {
        p.fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld);
        ray.ray.origin.set(p.x,1,p.z);
        const hit=ray.intersectObject(liner)[0];
        assert.ok(hit && hit.point.y-p.y > (m.geometry.name==="tyre" ? .012 : -.004),m.geometry.name+" at "+p.toArray());
      }
    }
  }
  mat.dispose();
});
