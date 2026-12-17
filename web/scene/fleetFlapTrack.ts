import { BoxGeometry, BufferGeometry, CylinderGeometry, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { HighLiftHinge } from "./highLiftHinge.ts";
import { surfacePoint, type SurfaceShape } from "./shapes.ts";

// Representative Fowler guide. Its centreline uses the same translation
// as the forward flap element, including the shorter stroke of a double slot.
// Cross-sections and bearing stations are schematic, not overhaul dimensions.
export function fleetFlapTrack(wing:SurfaceShape, u:number, flap:number, slide:Vector3,
  hinge:HighLiftHinge, track:number) {
  const side=wing.side!;
  const scale=Math.min(1,wing.planform!(u).chord/3.6);
  const pin=surfacePoint(wing,u,flap,false);
  const axis=slide.clone().normalize();
  const transverse=new Vector3(0,0,1);
  const up=transverse.clone().cross(axis).normalize();
  const at=(s:number,h=0,z=0)=>pin.clone().addScaledVector(axis,s)
    .addScaledVector(up,h*scale).addScaledVector(transverse,z*scale);
  const align=new Quaternion().setFromUnitVectors(new Vector3(1,0,0),axis);
  const beam=(a:number,b:number,h:number,z:number,depth:number,width:number)=>{
    const p=at((a+b)/2,h,z);
    return new BoxGeometry(b-a,depth*scale,width*scale).applyQuaternion(align).translate(...p.toArray());
  };
  const wheel=(s:number,h:number,z:number,w:number,r:number,n=18)=>{
    const p=at(s,h,z);
    return new CylinderGeometry(r*scale,r*scale,w*scale,n).rotateX(Math.PI/2).translate(...p.toArray());
  };
  const tag=(items:BufferGeometry[],name:string,finish:string,move?:HighLiftHinge)=>{
    const g=mergeGeometries(items)!;
    items.forEach(item=>item.dispose());
    g.name="flap-track-"+track+"-"+name;
    g.userData={side,wingFinish:finish,hinge:move};
    return g;
  };
  const rail:BufferGeometry[]=[], cage:BufferGeometry[]=[], rollers:BufferGeometry[]=[];
  const from=-.18*scale, to=slide.length()+.085*scale;
  for(const sign of [-1,1]){
    rail.push(beam(from,to,-.125,sign*.038,.072,.009),
      beam(from,to,-.085,sign*.038,.009,.040),beam(from,to,-.165,sign*.038,.009,.040),
      beam(from,-.10*scale,-.054,sign*.038,.116,.020));
    cage.push(beam(-.08*scale,.08*scale,-.050,.069*sign,.072,.013));
    for(const s of [-.05*scale,.05*scale]){
      rollers.push(wheel(s,-.059,sign*.039,.027,.021));
      cage.push(wheel(s,-.059,sign*.075,.019,.009,6));
    }
  }
  cage.push(wheel(0,-.013,0,.16,.017));
  for(const s of [-.05*scale,.05*scale])cage.push(wheel(s,-.059,0,.15,.008));
  rail.push(wheel(to-.014*scale,-.125,0,.122,.014));
  const carriage={...hinge,angle:0,slide};
  return [tag(rail,"beam","rail"),tag(cage,"carriage","steel",carriage),
    tag(rollers,"rollers","seal",carriage)];
}
