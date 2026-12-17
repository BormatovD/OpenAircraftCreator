import * as THREE from "three";
import {v,type Door} from "./a320DoorProfiles.ts";
export interface Carrier {
  base:THREE.Vector3; end:THREE.Vector3; sweep:number;
}
export interface DoorPanel {
  door:Door; action:"leaf"|"fixed"|"arm"|"hold"; finish:string;
  carrier?:Carrier;
}
const xAxis=v(1),yAxis=v(0,1),offset=v(0);
const ramp=THREE.MathUtils.smoothstep;
export function applyDoorMotion(mesh:THREE.Mesh,progress:number){
  const info=mesh.geometry.userData.airframeDoor as DoorPanel|undefined;
  if(!info||info.action==="fixed"||info.action==="hold")return;
  const {door,carrier}=info,{side,kind,pivot}=door;
  const p=mesh.position,q=mesh.quaternion;
  const t=THREE.MathUtils.clamp(progress,0,1);
  p.set(0,0,0);q.identity();
  if(!t) return;
  if(carrier){
    // The carrier swings about a vertical post. The guide keeps the
    // door parallel to the side and a short vertical slide takes the lift.
    q.setFromAxisAngle(yAxis,-side*t*carrier.sweep);
    if(info.action==="arm"){
      p.copy(carrier.base).applyQuaternion(q).negate().add(carrier.base);
    }else{
      offset.subVectors(carrier.end,carrier.base);
      p.copy(offset).applyQuaternion(q).sub(offset);
      p.y=.036*ramp(t,0,.125);
      q.identity();
    }
  }else if(door.exit){
    // A removable panel, shown as far as separation into the cabin.
    // The top comes in first. There is no permanent hinge on the wing.
    q.setFromAxisAngle(xAxis,-side*THREE.MathUtils.degToRad(42)*ramp(t,0,.90));
    p.copy(pivot).applyQuaternion(q).negate().add(pivot);
    p.z-=side*(.35*t+.55*ramp(t,0,.93));
    p.y+=.078*ramp(t,.08,.56)-.094*ramp(t,.56,1);
  }else{
    const angle=kind==="bulk"?-51:151;
    q.setFromAxisAngle(xAxis,t*THREE.MathUtils.degToRad(angle));
    p.copy(pivot).applyQuaternion(q).negate().add(pivot);
  }
}
