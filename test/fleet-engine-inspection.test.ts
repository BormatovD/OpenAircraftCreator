import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";

for(const [id,definition] of Object.entries(AIRCRAFT)) test(id+": engine inspection has geometry on both sides",()=>{
  const model=buildAircraft(definition);
  try{
    for(const side of [-1,1]){
      const seen=new Set<string>();
      model.root.traverse(m=>{
        if(!(m instanceof THREE.Mesh)||m.userData.side!==side)return;
        const d=m.geometry.userData;
        const unit=d.engineUnit??d.ps90Stage;
        if(!unit&&!d.ps90Fan&&!d.ps90Chamber&&!d.ps90Exhaust&&!d.reverserOrigin)return;
        const p=m.geometry.getAttribute("position");
        assert.ok(p.count>0&&p.array.every(Number.isFinite),m.geometry.name);
        if(unit)seen.add(unit);
        if(d.ps90Fan)seen.add("fan");
        if(d.ps90Chamber)seen.add("chamber");
        if(d.ps90Exhaust)seen.add(d.ps90Exhaust==="mixer"?"mixer":"nozzle");
        if(d.reverserOrigin)seen.add("reverse");
      });
      const rb=id==="b757-200-rb";
      for(const unit of ["fan","hpc","chamber","hpt","lpt","nozzle","reverse",
        ...(rb?["ipc","ipt"]:["lpc"]),...(rb||id.startsWith("tu214")?["mixer"]:[])])
        assert.ok(seen.has(unit),id+" side "+side+" missing "+unit);
    }
  }finally{
    model.root.traverse(m=>{if(m instanceof THREE.Mesh)m.geometry.dispose();});
  }
});
