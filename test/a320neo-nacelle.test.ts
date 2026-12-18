import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { A320NEO } from "../src/aircraft/a320.ts";
import { leap1a } from "../web/scene/fleetLeap.ts";
import { applyReverserMotion } from "../web/scene/reverser757.ts";

const near = (a:number,b:number) => assert.ok(Math.abs(a-b)<.00001,`${a} vs ${b}`);

test("LEAP-1A has a continuous open inlet and 41 stationary OGVs plus three structural OGVs", () => {
  for (const [kx,kr] of [[1,1],[1.16,.83]]) {
    const parts = leap1a.nacelle(kx,kr);
    const geometry = (name:string) => parts.find(part=>part.geometry.name === "leap1a-"+name)!.geometry;
    const ring = (name:string,x:number,r:number) => {
      const p=geometry(name).getAttribute("position");
      let hits=0;
      for(let i=0;i<p.count;i++) {
        if(Math.abs(p.getX(i)-x*kx)>.00001) continue;
        near(Math.hypot(p.getY(i),p.getZ(i)),r*kr);
        hits++;
      }
      assert.ok(hits>=96, name+" full ring");
    };
    for (const part of ["inlet","lip"]) ring(part,.205,1.237);
    for (const part of ["lip","inlet-acoustic"]) ring(part,.185,.99);
    for (const part of ["inlet-acoustic","inlet-abradable"]) ring(part,.60,1.01);
    for (const part of ["inlet-abradable","fan-case"]) ring(part,1.21,1.01);
    // Each guide is a separate connected component in its indexed mesh.
    for(const [name,count] of [["ogv",41],["ogv-struts",3]] as const) {
      const g=geometry(name);
      const ix=g.getIndex()!;
      const parent=Array.from({length:g.getAttribute("position").count},(_,i)=>i);
      const root=(i:number):number=>parent[i]===i ? i : (parent[i]=root(parent[i]));
      for(let i=0;i<ix.count;i+=3) {
        const a=root(ix.getX(i));
        parent[root(ix.getX(i+1))]=a;
        parent[root(ix.getX(i+2))]=a;
      }
      assert.equal(new Set(parent.map(root)).size,count);
      assert.equal(g.userData.reverserMotion,undefined);
    }
    parts.forEach(p=>p.geometry.dispose());
  }
});

test("LEAP-1A cowl paint stays on both installed sleeves and the strakes remain fixed", () => {
  const model=buildAircraft(A320NEO);
  const {lengthK:kx,radiusK:kr}=model.engineFlow.layout;
  for(const side of [1,-1]) {
    const meshes=model.parts.get("nacelles")!.group.children.filter((o):o is THREE.Mesh =>
      o instanceof THREE.Mesh && o.userData.side === side);
    const movingParts=meshes.filter(o=>o.geometry.userData.reverserMotion?.role==="sleeve");
    const movable=movingParts.filter(o=>!o.geometry.userData.reverserDetail);
    const fittings=movingParts.filter(o=>o.geometry.userData.reverserDetail);
    const doors=meshes.filter(o=>o.geometry.userData.installationRole==="cowlDoor");
    const strakes=meshes.filter(o=>o.geometry.name.startsWith("leap1a-strake-"));
    assert.deepEqual([movable.length,doors.length,strakes.length],[2,2,2]);
    for (const m of strakes) {
      assert.equal(m.geometry.userData.reverserMotion,undefined);
      assert.ok(m.userData.offset.equals(doors[0].userData.offset));
    }
    const origin=movable[0].geometry.userData.reverserOrigin;
    for(const sleeve of movable) {
      const attached=fittings.filter(o=>o.geometry.userData.reverserDetailParent===sleeve.geometry.name);
      assert.equal(attached.length,2);
      for(const fitting of attached) {
        assert.equal(fitting.geometry.userData.leapFinish,undefined);
        for(const f of [0,.5,1,0]) {
          applyReverserMotion(fitting,f,origin);
          near(fitting.position.x,.62*kx*f);
        }
      }
    }
    for(const o of [...movable,...doors]) {
      const g=o.geometry, coord=g.getAttribute("leapCoord"), p=g.getAttribute("position");
      assert.equal(g.userData.leapFinish,side>0?"port":"starboard");
      assert.equal(coord.count,p.count);
      for(const f of [0,.5,1,0]) {
        applyReverserMotion(o,f,origin);
        const shift=movable.includes(o) ? .62*kx*f : 0;
        near(o.position.x,shift);
        let join=0;
        for(let i=0;i<p.count;i++) {
          near(coord.getX(i)*kx+shift,p.getX(i)+o.position.x-origin.x);
          near(coord.getY(i)*kr,p.getY(i)-origin.y);
          near(coord.getZ(i)*kr,p.getZ(i)-origin.z);
          if(Math.abs(coord.getX(i)-2.32)<.00001) join++;
        }
        assert.ok(join>0);
      }
    }
  }
  model.root.traverse(o=>{ if(o instanceof THREE.Mesh) o.geometry.dispose(); });
});
