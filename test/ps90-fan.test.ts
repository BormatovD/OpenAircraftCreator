import { test } from "node:test";
import assert from "node:assert/strict";
import { ps90Fan } from "../web/scene/ps90Fan.ts";
import { coreRadiusFor } from "../web/scene/shapes.ts";

for (const k of [.8, 1, 1.2]) test("PS-90A fan and guide rows at scale "+k, () => {
  const R=.95*k;
  const parts=ps90Fan(R,4.964/1.1*k,33,coreRadiusFor(R,4.4));
  const get=(name:string)=>parts.find(p=>p.label==="PS-90A-"+name)!;
  const range=(name:string)=>{
    const g=get(name).geometry;
    g.computeBoundingBox();
    const p=g.getAttribute("position");
    let min=Infinity, max=0;
    for(let i=0;i<p.count;i++){
      const radius=Math.hypot(p.getY(i),p.getZ(i));
      min=Math.min(min,radius);
      max=Math.max(max,radius);
    }
    return {min,max,x:g.boundingBox!};
  };
  try {
    for(const [name,count] of [["fan-rotor",33],["fan-snubber",33],["spinner-fasteners",11]] as const){
      assert.equal(get(name).geometry.userData.componentCount,count);
      assert.equal(get(name).spin,"lp");
    }
    const rotor=range("fan-rotor"), pad=range("fan-snubber"), guide=range("fan-guide");
    assert.equal(get("fan-guide").spin,null);
    assert.ok(guide.x.min.x>rotor.x.max.x);
    assert.ok(range("fan-front-flange").min>rotor.max);
    assert.ok(range("fan-disk").max>=rotor.min);
    assert.ok(Math.abs((pad.min+pad.max)/2-(rotor.min+.66*(rotor.max-rotor.min)))<1e-6);
    const p=get("fan-snubber").geometry.getAttribute("position");
    const radii=Array.from({length:p.count},(_,i)=>Math.hypot(p.getY(i),p.getZ(i)));
    assert.ok(Math.abs(2*(Math.min(...radii.filter(r=>r>(pad.min+pad.max)/2))-(pad.min+pad.max)/2)-.0095*k)<1e-6);
    assert.ok(parts.every(p=>p.geometry.userData.ps90Fan && p.geometry.userData.apuFinish));
  } finally {for(const p of parts)p.geometry.dispose();}
});
