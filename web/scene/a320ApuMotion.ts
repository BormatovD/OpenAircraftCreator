import * as THREE from "three";
import type { Hinge,Link } from "./a320ApuKit.ts";

const turn=new THREE.Quaternion(),a=new THREE.Vector3(),b=new THREE.Vector3(),eye=new THREE.Vector3();
// Mesh vertices are in aircraft coordinates. Restore the neutral transform
// first so that changing direction or seeking a slider does not accumulate drift.
export function applyApuMotion(mesh:THREE.Mesh,inlet:number,access:number,spin=0){
  const data=mesh.geometry.userData;
  const joint=(data.apuDoor??data.apuHatch) as Hinge|undefined;
  const link=data.apuLink as Link|undefined;
  const p=mesh.position,q=mesh.quaternion;
  p.set(0,0,0);q.identity();
  if(joint){
    q.setFromAxisAngle(joint.axis,joint.angle*(data.apuDoor?inlet:access));
    p.copy(joint.pivot).applyQuaternion(q).negate().add(joint.pivot);
  } else if(link) {
    const {hinge,base,tip,rod}=link;
    turn.setFromAxisAngle(hinge.axis,hinge.angle*inlet);
    eye.copy(tip).sub(hinge.pivot).applyQuaternion(turn).add(hinge.pivot);
    q.setFromUnitVectors(a.subVectors(tip,base).normalize(),b.subVectors(eye,base).normalize());
    p.copy(rod?tip:base).applyQuaternion(q).negate().add(rod?eye:base);
  } else if(data.apuRotor && spin) {
    q.setFromAxisAngle(a.set(1,0,0),spin);
    p.copy(data.apuOrigin).applyQuaternion(q).negate().add(data.apuOrigin);
  }
}
