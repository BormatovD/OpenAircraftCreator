import { test } from "node:test";
import assert from "node:assert/strict";
import { Mesh } from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyHighLiftHinge } from "../web/scene/highLiftHinge.ts";
import { applySpoilerDrive } from "../web/scene/a320SpoilerDrive.ts";

for(const [id,def] of Object.entries(AIRCRAFT)){
  test(id+" · spoiler panel, socket and rod motion, flap carriage and tail servos",()=>{
    const model=buildAircraft(def);
    const group=(id:string)=>model.parts.get(id)!.group.children as Mesh[];
    const count=id.startsWith("a")?5:id.startsWith("tu")?7:id==="b737-300"?4:6;
    for(const side of [1,-1]){
      const devices=group("wing.highLift").filter(m=>m.userData.side===side);
      const panels=devices.filter(m=>m.geometry.userData.spoilerNumber);
      const rods=devices.filter(m=>m.geometry.userData.spoilerDrive);
      const wells=group("wing.box").filter(m=>m.userData.side===side&&m.geometry.userData.spoilerRecess);
      assert.equal(panels.length,count);
      assert.equal(wells.length,count);
      assert.equal(rods.length,count+(id.startsWith("tu")?1:0));
      for(const rod of rods){
        const {hinge,eye}=rod.geometry.userData.spoilerDrive;
        const panel=panels.find(m=>m.userData.hinge===hinge)!;
        assert.ok(panel && rod.geometry.userData.spoilerHardware===panel.geometry.userData.spoilerNumber);
        for(const t of [0,.5,1,0]){
          panel.position.setScalar(0);
          rod.position.setScalar(0);
          applyHighLiftHinge(panel,hinge,t);
          applySpoilerDrive(rod,t);
          panel.updateMatrix();
          rod.updateMatrix();
          assert.ok(eye.clone().applyMatrix4(panel.matrix).distanceTo(eye.clone().applyMatrix4(rod.matrix))<1e-6);
        }
      }
      const carriage=devices.find(m=>m.geometry.name.includes("flap-track-2-carriage"))!;
      assert.ok(carriage);
      for(const t of [0,.5,1]){
        carriage.position.setScalar(0);
        applyHighLiftHinge(carriage,carriage.userData.hinge,t);
        assert.ok(carriage.position.length()>0 || t===0);
        assert.ok(carriage.position.length()<=carriage.userData.hinge.slide.length()+1e-6);
      }
    }
    for(const tail of ["htail","vtail"])assert.ok(group(tail).some(m=>m.geometry.userData.tailDrive===1));
    model.root.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose();});
  });
}
