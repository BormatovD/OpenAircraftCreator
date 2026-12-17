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
  const {door,carrier}=info,{side,travel,pivot}=door;
  const p=mesh.position,q=mesh.quaternion;
  const t=THREE.MathUtils.clamp(progress,0,1);
  p.set(0,0,0);q.identity();
  if(!t) return;
  if(carrier){
    // The carrier swings about a vertical post. The guide keeps the
    // door parallel to the side and a short vertical slide takes the lift.
    const swing=travel==="lift-swing"?ramp(t,.17,1):t;
    q.setFromAxisAngle(yAxis,-side*swing*carrier.sweep);
    if(info.action==="arm"){
      p.copy(carrier.base).applyQuaternion(q).negate().add(carrier.base);
    }else{
      offset.subVectors(carrier.end,carrier.base);
      p.copy(offset).applyQuaternion(q).sub(offset);
      p.y=(travel==="lift-swing"?.078:.036)*ramp(t,0,.125);
      if(travel==="lift-swing") p.z-=side*.042*ramp(t,0,.082)*(1-ramp(t,.11,.3));
      q.identity();
    }
  }else if(travel==="remove-in"){
    // A removable panel, shown as far as separation into the cabin.
    // The top comes in first. There is no permanent hinge on the wing.
    q.setFromAxisAngle(xAxis,-side*THREE.MathUtils.degToRad(42)*ramp(t,0,.90));
    p.copy(pivot).applyQuaternion(q).negate().add(pivot);
    p.z-=side*(.35*t+.55*ramp(t,0,.93));
    p.y+=.078*ramp(t,.08,.56)-.094*ramp(t,.56,1);
  }else if(travel==="plug-swing"){
    // The linkage releases a plug inward before the panel swings outside.
    // The hinge line is modelled about the near jamb, with the linkage
    // carrying the leaf clear of the frame through the transition.
    const opening=ramp(t,.12,1),release=ramp(t,0,.12)*(1-ramp(t,.12,.32));
    const aftSwing=door.pivot.x>door.cx;
    q.setFromAxisAngle(yAxis,side*(aftSwing?1:-1)*THREE.MathUtils.degToRad(156)*opening);
    p.copy(pivot).applyQuaternion(q).negate().add(pivot);
    p.z+=side*(.21*ramp(t,.14,.56)-.045*release);
    p.y+=.045*ramp(t,0,.23);
  }else if(travel==="hinge-down"){
    // The 737 mid-cabin plug clears its stops before rotating down.
    const release=ramp(t,0,.20),opening=ramp(t,.20,1);
    q.setFromAxisAngle(xAxis,side*THREE.MathUtils.degToRad(149)*opening);
    p.copy(pivot).applyQuaternion(q).negate().add(pivot);
    p.y+=.074*release;
    p.z+=side*(.097*opening-.045*release*(1-opening));
  }else if(travel==="remove-out"){
    // The hatch first tips around its lower frame, then separates.
    q.setFromAxisAngle(xAxis,side*THREE.MathUtils.degToRad(82)*ramp(t,0,.86));
    p.copy(pivot).applyQuaternion(q).negate().add(pivot);
    p.z+=side*.44*ramp(t,.40,1);
    p.y-=.40*ramp(t,.62,1);
  }else{
    const angle=travel==="bulk-in"?side*51:travel==="hinge-in"?side*84:-side*(door.cargo?151:153);
    q.setFromAxisAngle(xAxis,t*THREE.MathUtils.degToRad(angle));
    p.copy(pivot).applyQuaternion(q).negate().add(pivot);
  }
}
