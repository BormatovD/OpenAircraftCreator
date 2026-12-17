import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { applyApuMotion } from "../web/scene/a320ApuMotion.ts";
import { fleetApu } from "../web/scene/fleetApu.ts";
import { TU214_APU_ENVELOPE, tu214Apu } from "../web/scene/tu214Apu.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { fuselageHalfWidthAt } from "../web/scene/shapes.ts";

const catalog = [
  ["b737-300", ["combustor-manifold", "igniter"]],
  ["b737-800", ["generator-fins", "eductor-line"]],
  ["b737-8", ["generator-fins", "eductor-line", "aft-mount-fire-guard"]],
  ["b757-200-rb", ["generator-band-rings", "oil-cooler-fins", "cooling-fan-duct", "drain-tank"]],
  ["b757-200-pw", ["generator-band-rings", "oil-cooler-fins", "cooling-fan-duct", "drain-tank"]],
  ["tu214-ps90a", ["starter", "generator-fins", "fuel-manifold", "oil-scavenge-line"]],
] as const;

for (const [id, distinguished] of catalog) test(`${id}: installation fittings, inlet mechanism and travel clearance`, () => {
  const def=AIRCRAFT[id], f=def.fuselage, tu=id.startsWith("tu214");
  useShapes(def);
  const pkg=tu?tu214Apu(f):fleetApu(def)!;
  const roles=pkg.internal.map(g=>g.userData.apuRole);
  for (const role of [...distinguished,"generator","generator-end-bells","generator-terminal-block","generator-terminal-leads",
    "mount-clevis","mount-isolator","bleed-duct"]) assert.ok(roles.includes(role),role);
  assert.equal(roles.includes("aft-mount-fire-guard"),id==="b737-8");
  const ngOrMax=id==="b737-800"||id==="b737-8";
  assert.equal(roles.includes("starter"),!ngOrMax);
  if(tu||ngOrMax){
    const bounds=new THREE.Box3();
    const installationParts=/^(mount|aft-mount|intake|exhaust|bleed|cooling-inlet)/;
    for(const g of pkg.internal.filter(g=>!installationParts.test(g.userData.apuRole)
      || !tu&&g.userData.apuRole==="exhaust-transition")){
      g.computeBoundingBox();
      bounds.union(g.boundingBox!);
    }
    const size=bounds.getSize(new THREE.Vector3());
    const limit=tu?TU214_APU_ENVELOPE:{lengthM:1.442,widthM:.872,heightM:.751};
    assert.ok(size.x>limit.lengthM-.045 && size.x<=limit.lengthM+.01);
    assert.ok(size.z<limit.widthM+.005 && size.y<limit.heightM+.005);
  }
  const generator=pkg.internal.find(g=>g.userData.apuRole==="generator")!;
  generator.computeBoundingBox();
  const size=generator.boundingBox!.getSize(new THREE.Vector3());
  assert.ok(size.x>.20&&size.y>.17);
  for(const g of pkg.internal){
    const p=g.getAttribute("position");
    let clearance=Infinity;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      clearance=Math.min(clearance,fuselageHalfWidthAt(f,x,y)-Math.abs(z));
    }
    assert.ok(clearance>=-.001,g.name+" crosses the fuselage");
  }

  const leaves=pkg.external.filter(g=>/^intake-door(?:-[-1]+)?$/.test(g.userData.apuRole));
  assert.equal(leaves.length,tu?2:1);
  const gear=pkg.external.filter(g=>g.userData.apuRole==="intake-actuator");
  assert.equal(gear.length,tu?4:2);
  for (const door of leaves) {
    const {pivot,axis,angle}=door.userData.apuDoor;
    const leaf=new THREE.Mesh(door);
    const leafPositions=door.getAttribute("position");
    const near=Array.from({length:leafPositions.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(leafPositions,i))
      .filter(p=>p.x<pivot.x-.11);
    for(const t of [.25,.5,.75,1,0]){
      applyApuMotion(leaf,t,0);
      leaf.updateMatrix();
      assert.ok(pivot.clone().applyMatrix4(leaf.matrix).distanceTo(pivot)<1e-10);
      if(t===0) continue;
      for(const point of near){
        const p=point.clone().applyMatrix4(leaf.matrix);
        assert.ok(Math.abs(p.z)>fuselageHalfWidthAt(f,p.x,p.y)-.016,`${door.name} at ${t}`);
      }
    }
    const pair=gear.filter(g=>g.userData.apuLink.hinge===door.userData.apuDoor);
    assert.equal(pair.length,2);
    for(const part of pair){
      const {tip,base,rod}=part.userData.apuLink;
      const mover=new THREE.Mesh(part);
      for(const t of [0,.5,1]){
        const moved=tip.clone().sub(pivot).applyAxisAngle(axis,angle*t).add(pivot);
        applyApuMotion(mover,t,0);
        mover.updateMatrix();
        const joint=rod?tip:base,actual=joint.clone().applyMatrix4(mover.matrix);
        assert.ok(actual.distanceTo(rod?moved:base)<1e-8,part.name);
      }
    }
  }
  for(const g of [...pkg.internal,...pkg.external]) g.dispose();
});

test("visible sensor looms run outside the actual compressor and hot-section profiles", () => {
  const shells = ["compressor-case", "load-compressor", "diffuser-case", "combustor-case", "turbine-case"];
  for (const [id] of catalog) {
    const def=AIRCRAFT[id], tu=id.startsWith("tu214");
    useShapes(def);
    const pkg=tu?tu214Apu(def.fuselage):fleetApu(def)!;
    const cases=pkg.internal.filter(g=>shells.includes(g.userData.apuRole));
    const profiles=cases.map(g=>{
      g.computeBoundingBox();
      const p=g.getAttribute("position"),y=g.boundingBox!.getCenter(new THREE.Vector3()).y;
      const stations=new Map<number,number>();
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),r=Math.hypot(p.getY(i)-y,p.getZ(i));
        stations.set(x,Math.max(stations.get(x)??0,r));
      }
      return {y,radii:[...stations].sort(([a],[b])=>a-b)};
    });
    const harness=pkg.internal.filter(g=>g.userData.apuRole==="routed-sensor-lead");
    assert.ok(harness.length>=3,id);
    for(const g of harness){
      assert.equal(g.userData.apuFinish,"dark");
      const p=g.getAttribute("position");
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i);
        for(const {y,radii} of profiles){
          const right=radii.findIndex(([station])=>station>x);
          if(right<1)continue;
          const [a,ra]=radii[right-1],[b,rb]=radii[right];
          const limit=THREE.MathUtils.lerp(ra,rb,(x-a)/(b-a));
          assert.ok(Math.hypot(p.getY(i)-y,z)>limit-.004,`${g.name} penetrates ${x}`);
        }
      }
    }
    for(const g of [...pkg.internal,...pkg.external])g.dispose();
  }
});
