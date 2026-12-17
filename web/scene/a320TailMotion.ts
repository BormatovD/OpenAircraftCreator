import * as THREE from "three";

type V = THREE.Vector3;
export type TailControl = "elevator" | "rudder" | "trim";
export type TailAngles = Record<TailControl, number>;
export const neutralTail: TailAngles = { elevator:0, rudder:0, trim:0 };
// Degrees. Nose-up trim raises the trailing edge of the THS. Rudder travel
// is the low-speed neo display range, with no speed or flight-law model.
export const tailRanges = {
  elevator: ["Руль высоты", -17,30,"вниз","вверх"],
  rudder: ["Руль направления", -30,30,"влево","вправо"],
  trim: ["Стабилизатор", -4,13.5,"на пикирование","на кабрирование"],
} as const;
export function tailDegrees(control:TailControl, travel:number) {
  const [,low,high]=tailRanges[control];
  return THREE.MathUtils.lerp(low,high,THREE.MathUtils.clamp(travel,0,1));
}
export function tailReading(control:TailControl, degrees:number) {
  const angle=Math.round(Math.abs(degrees)*100)/100;
  return angle ? String(angle).replace(".",",")+"° "+tailRanges[control][degrees>0 ? 4 : 3] : "0°";
}

export interface TailJoint {
  control:"rudder"|"elevator";
  pivot:V;
  axis:V;
  trim?:V;
}
export interface TailDrive { base:V; eye:V; rod:boolean }
export interface TailMount { joint:TailJoint; moving:boolean; drive?:TailDrive }

const zAxis=new THREE.Vector3(0,0,1);
const deflect=new THREE.Quaternion(), pitch=new THREE.Quaternion();
const start=new THREE.Vector3(), end=new THREE.Vector3(), vector=new THREE.Vector3();

// Geometry is authored in aircraft coordinates. Apply the local rotation
// before THS incidence, then let the editor add its exploded-view offset.
export function applyTailMotion(mesh:THREE.Mesh, angles:TailAngles) {
  const {joint:{control,pivot,axis,trim},moving,drive}=mesh.geometry.userData.tailMount as TailMount;
  const q=mesh.quaternion, p=mesh.position;
  q.identity();
  p.set(0,0,0);
  if (moving || drive) {
    deflect.setFromAxisAngle(axis,THREE.MathUtils.degToRad(angles[control]));
    if (drive) {
      // Rigid cylinder and piston remain attached to their own eyes.
      const {base,eye,rod}=drive;
      const at=end.copy(eye).sub(pivot).applyQuaternion(deflect).add(pivot);
      q.setFromUnitVectors(start.subVectors(eye,base).normalize(),vector.subVectors(at,base).normalize());
      p.copy(rod?eye:base).applyQuaternion(q).negate().add(rod?at:base);
    } else {
      q.copy(deflect);
      p.copy(pivot).applyQuaternion(q).negate().add(pivot);
    }
  }
  if(trim && angles.trim) {
    pitch.setFromAxisAngle(zAxis,THREE.MathUtils.degToRad(angles.trim));
    q.premultiply(pitch);
    p.sub(trim).applyQuaternion(pitch).add(trim);
  }
}
