import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { coreRadiusFor, engineCutaway, nacelleFanFace, nacelleSegments } from "../web/scene/shapes.ts";
import { exhaustDetails } from "../web/scene/fleetExhaustDetails.ts";

const models = [
  ["cfm3b2","b737-300",4],
  ["cfm5b","a320ceo",4.44],
  ["leap1a","a320neo",5.10],
  ["leap1b","b737-8",4.42],
  ["rb211","b757-200-rb",5.50],
  ["pw2037","b757-200-pw",6.05],
] as const;

for(const [style,id,nozzleTrailingEdge] of models) test(`${style}: exhaust joints preserve the existing nozzle and an open flow path`,()=>{
  const e=AIRCRAFT[id].engine;
  const length=e.fanDiameterM*(1.7+(0.09*Math.max(0,e.bypassRatio-5.7))/5.3);
  const rc=coreRadiusFor(e.fanDiameterM/2,e.bypassRatio);
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  for(const [lengthK,radiusK] of [[1,1],[.89,1.08],[1.12,.96]]){
    const mount={lengthK,radiusK,spinnerX:style==="rb211"?(5.50-5.0359)*lengthK:
      nacelleFanFace(style,lengthK)-(style==="pw2037"?.10:.14)*length};
    const pieces=engineCutaway({fanDiameterM:e.fanDiameterM,fanStyle:style,
      bypassRatio:e.bypassRatio,lengthM:length,...e.architecture,gearbox:e.cycle.gearbox},mount);
    const old=pieces.map(p=>p.geometry),extra=exhaustDetails(style,pieces,length,rc,mount);
    assert.deepEqual(pieces.map(p=>p.geometry),old);
    assert.ok(extra.length>=5);
    assert.ok(old.some(g=>g.userData.engineUnit==="nozzle"));
    assert.equal(extra.some(p=>p.geometry.userData.engineUnit==="mixer"),style==="rb211");
    assert.equal(old.some(g=>g.userData.engineUnit==="mixer"),style==="rb211");
    assert.ok(extra.every(p=>p.spin===null));
    const nacelle=nacelleSegments(style,lengthK,radiusK);
    const largest=new THREE.Box3();
    for(const segment of nacelle.filter(seg=>seg.id==="nozzle"||seg.id==="coreCowl")){
      segment.geometry.computeBoundingBox();
      largest.union(segment.geometry.boundingBox!);
    }
    const edge=nozzleTrailingEdge*lengthK-mount.spinnerX;
    for(const {geometry:g} of extra){
      const p=g.getAttribute("position");
      assert.ok(p.count>100&&p.array.every(Number.isFinite),g.name);
      assert.ok(["iron","hot","steel","alloy"].includes(g.userData.apuFinish),g.name);
      g.computeBoundingBox();
      assert.ok(g.boundingBox!.max.x<edge+.001,g.name);
      if(g.name==="rb211-collector-support"){
        // The upstream support sits inside the bypass liner, ahead of the common nozzle.
        for(let i=0;i<p.count;i++){
          const x=(p.getX(i)+mount.spinnerX)/lengthK;
          const wall=x<4.04 ? .989+(4.04-x)*.057/.39 : .989-(x-4.04)*.084/.46;
          assert.ok(Math.hypot(p.getY(i),p.getZ(i))/radiusK<=wall+1e-6,g.name);
        }
      }else assert.ok(g.boundingBox!.max.y<largest.max.y+.06,g.name);
    }
    const shell=extra.filter(p=>/formed-nozzle-return|spigot-collar/.test(p.geometry.name))
      .map(p=>new THREE.Mesh(p.geometry,material));
    const ray=new THREE.Raycaster(new THREE.Vector3(edge+.1,0,0),new THREE.Vector3(-1,0,0));
    assert.equal(ray.intersectObjects(shell).length,0,"nozzle lip or sleeve blocks the axis");
    for(const g of [...old,...extra.map(p=>p.geometry),...nacelle.map(p=>p.geometry)])g.dispose();
  }
  material.dispose();
});
