import { test } from "node:test";
import assert from "node:assert/strict";
import { Mesh, MeshBasicMaterial, Vector3 } from "three";
import { ps90a } from "../web/scene/fleetPs90.ts";
import { applyReverserMotion } from "../web/scene/reverser757.ts";

for (const k of [.85,1,1.15]) {
  test("PS-90A mixer lip, cone and nozzle clearance at scale "+k, () => {
    const length=4.964/1.1*k;
    const parts=ps90a.exhaust(length,.52*k,{lengthK:k,radiusK:k,spinnerX:1.15*k-.14*length});
    try {
      const get=(name:string)=>parts.find(p=>p.label==="PS-90A-"+name)!.geometry;
      const pos=get("mixer").getAttribute("position");
      // The trailing edge is scalloped. Take the last ring of each
      // surface rather than clipping its neighbouring section with a plane.
      const radii:number[]=[];
      const ring=pos.count/(2*17);
      for(let i=0;i<pos.count;i++){
        const r=Math.hypot(pos.getY(i),pos.getZ(i))/k;
        assert.ok(r>.27 && r<.54);
        if(i%(pos.count/2)>=pos.count/2-ring)radii.push(r);
      }
      const outer=radii.slice(0,radii.length/2);
      assert.equal(outer.filter((r,i)=>r>.5 && outer[(i+1)%outer.length]<=.5).length,18);
      assert.ok(outer.every((r,i)=>Math.abs(r-radii[i+outer.length]-.0035)<1e-6));
      const probes=get("thermocouples").getAttribute("position");
      const sectors=new Set<number>();
      for(let i=0;i<probes.count;i++)sectors.add(Math.floor(Math.atan2(probes.getZ(i),probes.getY(i))*6/Math.PI));
      assert.equal(sectors.size,12);
      get("common-nozzle").computeBoundingBox();
      assert.ok(Math.abs(get("common-nozzle").boundingBox!.max.x-4.964*k)<1e-6);
    } finally { parts.forEach(p=>p.geometry.dispose()); }
  });

  test("PS-90A blocker sweep stays inboard of guides and hydraulic barrels at scale "+k,()=>{
    const parts=ps90a.nacelle(k,1);
    const v=new Vector3(), origin=new Vector3();
    try {
      for(const {geometry:g} of parts){
        if(g.userData.reverserMotion?.role!=="blocker")continue;
        const m=new Mesh(g,new MeshBasicMaterial());
        for(let step=0;step<=20;step++){
          applyReverserMotion(m,step/20,origin);
          m.updateMatrix();
          const p=g.getAttribute("position");
          for(let i=0;i<p.count;i++){
            v.fromBufferAttribute(p,i).applyMatrix4(m.matrix);
            assert.ok(Math.hypot(v.y,v.z)<.777);
          }
        }
        m.material.dispose();
      }
    } finally { parts.forEach(p=>p.geometry.dispose()); }
  });
}
